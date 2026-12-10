-- With "only selected topics", speech outside the selected items is not part of the
-- transcript. It is kept here for a short time so that a call of a selected item the
-- live detection missed can still be found and its lines recovered.
CREATE TABLE IF NOT EXISTS transcription_offscope_segments (
    id BIGSERIAL PRIMARY KEY,
    session_id UUID NOT NULL REFERENCES transcription_sessions(id) ON DELETE CASCADE,
    source_id UUID REFERENCES transcription_sources(id) ON DELETE CASCADE,
    text TEXT NOT NULL,
    raw_text TEXT NOT NULL DEFAULT '',
    start_offset_ms BIGINT NOT NULL,
    end_offset_ms BIGINT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS transcription_offscope_segments_session_idx
    ON transcription_offscope_segments (session_id, source_id, start_offset_ms);

CREATE INDEX IF NOT EXISTS transcription_offscope_segments_created_idx
    ON transcription_offscope_segments (created_at);

-- A selected item found afterwards in that speech is marked "recovered".
ALTER TABLE transcription_topics
    DROP CONSTRAINT IF EXISTS transcription_topics_detected_by_check;
ALTER TABLE transcription_topics
    ADD CONSTRAINT transcription_topics_detected_by_check
    CHECK (detected_by IN ('', 'announcement', 'manual', 'sitting_closed', 'stream_ended', 'missed', 'ai', 'protocol', 'recovered'));
