# Speaker names from video captions: internals

How to start a caption analysis and review its suggestions is covered in the
in-app help (*Using JustAI → Video transcription → Names from video captions*).
This page documents the pipeline, the decision rules and the deployment.

## Pipeline

Caption analysis runs after speaker separation. The video pipeline order is
Upload → Transcription → Speaker separation → Speaker names → Grammar polish →
Finalization; disabled name recognition is skipped. The upload stores the chosen
endpoint, model, image budget and auto-apply setting, plus a durable link to its
caption job. The browser remembers these preferences per workspace; the API
validates endpoint access again for each upload.

The names step waits for its durable background job and reuses that job after a
video-worker restart. A failed names step can be retried independently without
repeating ASR or diarization. Cancelling the video also cancels and fences its
name analysis. Reprocessing an earlier stage clears the previous name-analysis
link because audio labels can change.

The backend reads printed names in sampled video frames and matches their
timestamps to existing audio speaker labels. It starts with a lower-half crop
and can retry with a sharper crop or a full frame. It does not identify faces.
Each analyzed image is sent to the selected endpoint as one vision request. No
OCR service, Python dependency or Helm workload is required: the backend uses the
existing FFmpeg binary and the S3 video storage/processing origin.

Manual scans ("Read name here") capture the current playback timestamp. The scan
must fall inside an unambiguous, unprotected speaker turn and always produces a
reviewable suggestion, even when automatic application is enabled. Evidence
previews use the same crop or full-frame view that was analyzed.

## Live TV captures

A livestream recording has no video file. When a stream relay serves still images
(`RELAY_FRAMES=true`, see `deploy/stream-relay`), the live worker fetches the image
of each five-second audio segment before that segment's audio and places it on the
session timeline at the segment's start. Images of paused stretches, late images and
images that arrive while storage is behind are dropped; the audio never waits.

Each image is sealed with its recording's key and stored under the recording's
prefix (`frame-<offset>`), indexed in `transcription_recording_frames`. Images share
the recording's retention and are deleted with it. The session snapshot reports
`liveFrames` so the interface offers the analysis.

A run without `upload_id` reads these images: it starts once speaker separation of
the recording is complete, takes the image nearest the sampled moment within three
seconds that stays inside the speaker's turn, crops the lower half (the `sharp`
view enlarges it twice, `full` keeps the whole image) and otherwise follows the same
sampling, decisions and evidence review. A moment without a nearby image counts as
no caption. "Read name here" sits under the audio player and reads the image at the
playback position.

The processing settings of a scheduled live session can turn the analysis on
(`transcription_sessions.caption_options`, same fields as for video uploads; it
requires speaker separation). Once separation is saved as complete, live processing
queues one run, owned by the session's owner, and links it in
`transcription_live_processing.caption_run_id`, so a restarted worker does not queue
it again. Processing does not wait for it: grammar polish continues while names are
read. A session without images, or whose voices are all named already, queues
nothing. Separating speakers again cancels a running analysis and clears the link,
so the next separation queues a fresh one.

### Agenda item transcripts

An agenda item's transcript is a copy of the sitting with a timeline starting at the
item. It reads the sitting's images, shifted by the item's start and limited to
`[start, end)`, so it offers the analysis and "Read name here" like the sitting.

- When an item's own voices are separated early (before the sitting's processing) and
  the sitting asked for names from the picture, the item queues its own run. Its
  results do not count as an edit: an untouched copy stays eligible for rebuilding.
- When a run of the sitting completes, untouched item transcripts are rebuilt from
  the sitting, and copies somebody worked on receive the names of voices still
  unnamed there (matched by the speaker label the copy kept). Manual names stay.
- If the sitting's processing rebuilds an item before the sitting's own run is done,
  the item briefly shows only the names known then; they return when the run ends.

## Sampling and decisions

- Sample the first appearance, later turns, and points spread through long
  speeches. Clear turns of at least two seconds are eligible. Samples are
  distributed across speakers before revisiting them.
- Reserve part of the fixed image budget for adaptive retries. Missing or
  uncertain text can trigger a sharper lower-half crop, a full frame, and
  nearby timestamps inside the same clear speaker turn. All attempts count
  against the selected 12/24/48-image budget; requests never exceed that cap.
- Frames with overlapping or unassigned audio around the sampled timestamp are
  excluded. Manually named speakers are excluded and remain protected at write
  time, including concurrent renames and merges.
- A model answer must contain the recognized name literally in its transcribed
  caption text, with confidence at least 0.8. Missing, ambiguous, or unreadable
  captions do not produce names.
- A single observation is a suggestion capped at 0.65; two are capped at 0.78.
  Automatic application is optional and requires three matching observations
  across at least two turns, no conflicting caption, and confidence >= 0.85.
  A name found on multiple audio labels is also treated as ambiguous.
- Suggestions can be accepted or dismissed in the existing speaker list.
  Review results to see image evidence and seek to its video timestamp.
  Conflicting captions expose both matching and conflicting images.

Results explain missing captions, uncertain text, conflicting names, image/model
failures, missing clear turns, changed speaker assignments, and speakers not
covered by the budget. Failed readings do not clear existing names or suggestions.
Confidence is an evidence score rather than a calibrated probability. Alternate
views of the same moment and samples less than two seconds apart do not count as
independent matching observations.

Sampling remains bounded, so a short-lived caption can still be missed. Increasing
the budget expands coverage and retries. A person speaking only once receives a suggestion rather than
automatic naming. Correct audio diarization is still required; a caption cannot
reliably repair a merged audio speaker label.

## Background execution and deployment

Analysis runs are stored durably in PostgreSQL; the normal backend migration
runner creates the tables. Deploy backend and frontend together. The worker starts with the transcription manager. Jobs continue after navigation
and resume saved observations and retry queues after a pod restart. A database advisory lock and
90-second renewable lease limit active analysis to one job across replicas;
lease tokens fence progress and final writes. An expired job is retried at most
three times before being marked failed. One active run per session is enforced
by a partial unique index. Jobs can be cancelled from the analysis dialog.

FFmpeg extracts one bounded JPEG crop at a time (at most 1440×810 and 512 KiB),
with a 20-second extraction timeout. Vision requests have a 45-second timeout,
512 output tokens, and a 16 KiB response cap. Three consecutive failures stop a
run. The whole run has a deadline sized to its maximum image budget. Original
videos are never decoded into memory in their entirety.

Only observations, timestamps, and decisions are retained in PostgreSQL. Signed
storage URLs and image bytes are not persisted. Evidence images are re-extracted
on demand through an authenticated, session-scoped endpoint, so the original
video must still be retained. Video expiry/deletion makes evidence unavailable.
Endpoint scope and session access are checked before starting and again by the
worker. Images are processed by the selected endpoint under that endpoint's data
handling policy.

## Tests

Run the normal frontend checks and the backend speaker-caption tests. The
integration test is opt-in and must point to a **dedicated test database**:

```sh
cd services/backend
JUSTAI_CAPTION_TEST_DATABASE_URL='postgres://…/dedicated_test_database' \
  go test -tags integration ./server \
  -run TestSpeakerCaptionDurablePipelineIntegration -count=1
```

It applies migrations twice, checks the per-session uniqueness constraint and
cross-worker lease, resumes a saved checkpoint, rejects an obsolete lease token,
checks the automatic upload step and independent retry without losing earlier work,
and runs synthetic media through real FFmpeg and a fake HTTP vision endpoint to
persist an automatically named speaker. No paid model calls are made.
