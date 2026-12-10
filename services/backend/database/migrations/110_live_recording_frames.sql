-- Still images captured beside a live recording (one per relay segment of a TV
-- source). They share the recording's key, storage prefix and retention, so they
-- disappear with it. offset_ms is on the session's transcript timeline.
CREATE TABLE IF NOT EXISTS transcription_recording_frames (
    recording_id UUID NOT NULL REFERENCES transcription_recordings(id) ON DELETE CASCADE,
    session_id UUID NOT NULL REFERENCES transcription_sessions(id) ON DELETE CASCADE,
    offset_ms BIGINT NOT NULL CHECK (offset_ms >= 0),
    bytes INTEGER NOT NULL CHECK (bytes > 0),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (recording_id, offset_ms)
);
CREATE INDEX IF NOT EXISTS transcription_recording_frames_session_idx
    ON transcription_recording_frames(session_id, offset_ms);

-- Name caption analysis can read a live session's still images instead of an
-- uploaded video.
ALTER TABLE transcription_speaker_caption_runs ALTER COLUMN upload_id DROP NOT NULL;
