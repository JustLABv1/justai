-- Corrections to transcript lines: who changed a line's text or speaker, when, and
-- what it said before, so each change can be read back and undone. One change_id
-- groups the lines of one action (a paragraph saved, a stretch given to a speaker).
CREATE TABLE IF NOT EXISTS transcription_segment_revisions (
    id BIGSERIAL PRIMARY KEY,
    change_id UUID NOT NULL,
    session_id UUID NOT NULL REFERENCES transcription_sessions(id) ON DELETE CASCADE,
    segment_id UUID NOT NULL REFERENCES transcription_segments(id) ON DELETE CASCADE,
    user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    kind TEXT NOT NULL CHECK (kind IN ('text', 'speaker')),
    -- A line's edited text; NULL is the text as transcribed.
    before_text TEXT,
    after_text TEXT,
    before_speaker_id UUID,
    after_speaker_id UUID,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    undone_at TIMESTAMPTZ,
    undone_by UUID REFERENCES users(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS transcription_segment_revisions_session_idx
    ON transcription_segment_revisions (session_id, created_at DESC);
CREATE INDEX IF NOT EXISTS transcription_segment_revisions_change_idx
    ON transcription_segment_revisions (change_id);
