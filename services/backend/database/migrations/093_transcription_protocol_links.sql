-- A recorded Bundestag sitting and its plenary protocol, once published. The protocol is
-- imported next to the recording and aligned with it: the official text takes the
-- recording's times, unnamed voices take the protocol's names, and the word error rate
-- says how closely the transcript follows the official record.
CREATE TABLE IF NOT EXISTS transcription_protocol_links (
    session_id UUID PRIMARY KEY REFERENCES transcription_sessions(id) ON DELETE CASCADE,
    wahlperiode INT NOT NULL,
    sitting_no INT NOT NULL,
    protocol_session_id UUID REFERENCES transcription_sessions(id) ON DELETE SET NULL,
    -- waiting: not published yet; linked: aligned; unaligned: published but the
    -- recording and the protocol could not be matched; failed: could not be read.
    status TEXT NOT NULL DEFAULT 'waiting' CHECK (status IN ('waiting', 'linked', 'unaligned', 'failed')),
    anchors INT NOT NULL DEFAULT 0,
    aligned_lines INT NOT NULL DEFAULT 0,
    total_lines INT NOT NULL DEFAULT 0,
    word_error_rate DOUBLE PRECISION,
    compared_words INT NOT NULL DEFAULT 0,
    named_speakers INT NOT NULL DEFAULT 0,
    checked_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    linked_at TIMESTAMPTZ
);
