# Transcription processing

How live and uploaded audio becomes the displayed transcript, and what runs
after a live capture ends. For the audio sources and their API see
[live transcription ingress](transcription-ingress.md); for storage and
speaker-separation deployment see the
[transcription and Bundestag guide](../guide/transcription-and-bundestag.md).

## Recognition and cleanup

Browser capture forwards continuous mono PCM16 audio, including silence. The
backend retains silence for providers with their own voice activity detection;
explicit-commit transports finalize turns locally. The local energy threshold is
not a speech classifier: music and background noise can still reach the model.

Live browser and direct-stream results use the same conservative repetition
cleanup. Raw provider text is retained separately from the displayed final text.
Cleanup does not recover missing speech or establish factual accuracy. When a
chunk contains a detected repetition loop, prompt carry-over is disabled for the
remaining stream to avoid feeding the loop back into the decoder.

Rolling-window overlap is retained while flushing the final tail, and reset for
the next utterance. Streaming delta fields are appended verbatim; complete text
fields replace the partial result.

Before changing models or chunk durations, replay the same recorded speech
through the configured endpoint and compare raw responses, displayed results,
word error rate, omissions, repetitions, and finalization latency. Include quiet
speech, music, silence, interruptions, repeated words, and mixed-language speech.
The default 2.5-second window favors latency; longer windows must be evaluated
against actual audio and the deployed model rather than assumed to be better.

## Processing after live capture

Live sessions can select speaker separation (including Pyannote) and/or
polish. Selecting speaker separation enables audio recording automatically.
Before a scheduled capture starts, **Processing settings** can change these
choices. The backend rejects changes once capture has begun.

A persisted `transcription_live_processing` job waits for session completion,
stopped stream workers, and finalized recordings. Speaker separation runs
first, followed by polish; neither stage reruns ASR. Completed steps are retained
on retry. Failed steps can be retried or skipped in the transcript workspace.
Manual polish is blocked while this pipeline is active or waiting for a failed
speaker step. The job has a 35-minute lease and a 30-minute execution deadline;
expired leases are reclaimed after restarts.

Pyannote receives a signed URL to a temporary WAV assembled from the encrypted
recordings. This requires configured S3 processing storage even when recordings
normally use local storage. The temporary object and local plaintext file are
deleted after processing. A reclaimed attempt removes previous temporary objects
for the session. Other diarization providers use bounded audio windows. Sources
are labelled separately to avoid merging unrelated source-local speaker IDs.
Original transcript text and timestamps are retained.

## Deleting during processing

A transcription can be deleted in any state. `deleteSession` removes the rows
first (retrying if it deadlocks with a worker), then cancels the running video,
live and caption work on every replica, then removes recordings and the uploaded
video from storage. Files that cannot be removed are logged with their key and found again by the
storage check.

### Files nothing refers to

`storage_usage.go` lists the local directory and the S3 bucket once a day and
matches every file with `transcription_recordings` and
`transcription_video_uploads`. Only keys JustAI itself writes are recognised
(`classifyStorageKey`); add new prefixes there. A recognised file without a row
counts as orphaned 24 hours after it was written. Nothing is removed until a
platform admin starts the cleanup, which looks up each row again first. The
result is kept in `storage_usage`, which also makes sure one instance works at a
time. With local storage on several replicas, each run sees only the directory
of the replica it runs on.

## Speaker library

Migrations 122 and 123 and the updated Pyannote service enable the database-backed
controls in Platform controls → Speaker library. The platform default is off.
Workspace administration can restrict personal libraries, enable workspace
and Bundestag libraries, and delegate shared sample management. Settings
apply without a restart. Disabling a library stops matching and enrollment.
The minute-based retention job continues to delete expired samples.

Recording options default to no matching and no storage. A matching-only
job discards its centroids after comparison. Review hints reference existing
samples. Automatic assignments become transcript names visible to readers.
Storage retains encrypted centroids and up to 12 seconds of encrypted audio
per qualifying speaker. Explicit enrollment links a sample to a profile.
Profile metadata is plaintext. Confirmed samples survive source deletion,
subject to retention. Shared scopes expose named samples to workspace members,
while links and source titles are restricted to the transcript owner.
Sample uploads are decoded by FFmpeg and sent as WAV to the selected Pyannote
endpoint. This requires the updated service. Playback uses authenticated
requests. Demo profiles have no recognition vectors and are excluded from matching.
Quality checks screen for overlapping turns, clipping, low signal and elevated
noise floor. They cannot guarantee speaker purity or identity.

The default minimum is eight seconds. Matching compares cosine similarity
within the selected workspace, scope and model, restricting personal samples
to their owner. Default thresholds are 0.70 for review and 0.90 for automatic
assignment with a minimum lead of 0.08 over the next distinct name. These
are similarity scores, not probabilities. Validate using representative
recordings before enabling automatic assignments.

### Platform-wide Bundestag library

Since migration 126 the Bundestag scope is platform data: its profiles have
`organization_id NULL` (enforced by `speaker_profiles_platform`) and samples
imported from the Bundestag Mediathek have no workspace either. Every workspace
with shared libraries enabled reads the same profiles and imported samples, so
each speech is downloaded, analysed and stored once (`speaker_imports` is keyed
by source and media id). Samples a workspace enrolls from its own transcripts
keep that workspace's `organization_id` and are only matched and listed there.
Only platform admins create, edit, merge or delete Bundestag profiles and run
the import; other users link transcript speakers to existing profiles. The
import analyses at most the first ten minutes of each speech (`max_seconds` on
the Pyannote request) because feed durations are not always accurate.

Installations that cannot reach the Mediathek CDN fetch speeches through a stream
relay with media prefixes (`RELAY_MEDIA`, see `deploy/stream-relay/README.md`).
`diarizeBundestagSpeech` asks every configured relay with
`streamrelay.FetchMedia`; a relay answers `GET /v1/media?url=…&seconds=600` with
the decoded start of the MP3 as one WAV file, which goes to Pyannote as
`sample_wav` (within its 26 MB base64 limit). A 404 from every relay means none
offers the URL, and Pyannote downloads it directly with `max_seconds` as before.

Migration 129 adds `speaker_library_settings.import_schedule` for the nightly
import (`PUT /speaker-library/import/bundestag/schedule`, platform admins
only): enabled, endpoint, speeches per night, hour in Europe/Berlin, and the
admin whose account owns what it adds. Every backend instance checks every five
minutes (`voiceImportScheduleLoop`); a night is due when its slot is later than
both `lastStarted` and `armedAt`, so switching it on in the afternoon waits for
the next night and a missed night is caught up. Instances claim a night with a
conditional update of `lastStarted`, so only one starts it. A manual run in
progress delays the nightly run instead of being interrupted. Runs that cannot
start record `lastError`; finished runs store their summary in `lastRun`.

### Voice and name agreement

Migration 127 adds `transcription_speakers.voice_score`. Recognition now keeps
the best library match (`voice_match`, `voice_score`) for every speaker, also
when the name was applied automatically or comes from elsewhere. Whenever a
name or a voice arrives (voice prints, protocol link, caption analysis, AI
identification), `confirmVoiceAgreement` sets the speaker's `profile_id` if the
matched sample's profile name or alias equals the speaker name without a
trailing "(…)". Disagreements are not written: snapshots carry `voice`
(profile, name, score; personal matches only for the owner) and the UI marks
the speaker for review. Automatic renames clear a confirmed profile whose name
no longer matches, as manual renames already did. Topic transcripts copy the
match and the confirmed profile.

### Name sources, agreed samples and history

Migration 128 adds `transcription_speaker_sources`: the protocol link, caption
analysis and AI identification each upsert the name they found per speaker,
whether or not it was applied; topic transcripts copy them. Snapshots carry
them as `sources`.

`enrollAgreedSamples` runs after every agreement check: a pending sample
(`profile_id IS NULL`, quality `good`) of a speaker whose confirmed profile is
both the voice match and the protocol source's name joins that profile, at most
`speakerAgreedSampleCap` (10) per profile and workspace, longest samples first.

`GET /speaker-profiles/:profile/history` (and the `speaker_archive_search` chat
tool, offered while the speaker library is on) collect a person's
contributions: runs of consecutive lines of speakers linked to the profile or,
unlinked, named like it, in transcripts the viewer can read. Topic transcripts
and protocols linked with a readable recording are skipped so a sitting counts
once. In chat, part of a name is enough; when it fits several people the tool
returns them as `candidates` instead of a history. `speaker_library_search`
lists and filters the profiles the user may read.
`POST /transcription/sessions/:id/voices/rematch` and
`POST /speaker-library/rematch` (the user's 200 newest transcripts with stored
samples) match stored samples against the current library.
