-- Sittings imported from the Bundestag's published plenary protocols (Plenarprotokolle).
-- The official record replaces a capture for sittings that are already over: it brings
-- the speakers by name and the agenda items, so past debates can be read, summarised
-- and searched like a recorded session. One import per user, organisation and sitting.
CREATE TABLE IF NOT EXISTS transcription_protocol_imports (
    session_id UUID PRIMARY KEY REFERENCES transcription_sessions(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    wahlperiode INT NOT NULL,
    sitting_no INT NOT NULL,
    source_url TEXT NOT NULL,
    imported_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS transcription_protocol_imports_sitting_idx
    ON transcription_protocol_imports(user_id, organization_id, wahlperiode, sitting_no);

-- Agenda items of an imported sitting take their bounds from the protocol.
ALTER TABLE transcription_topics
    DROP CONSTRAINT IF EXISTS transcription_topics_detected_by_check;

ALTER TABLE transcription_topics
    ADD CONSTRAINT transcription_topics_detected_by_check
    CHECK (detected_by IN ('', 'announcement', 'manual', 'sitting_closed', 'stream_ended', 'missed', 'ai', 'protocol'));
