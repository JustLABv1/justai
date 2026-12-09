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
