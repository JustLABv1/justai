-- Protocols indexed by an older reader of the protocol format are indexed again, so
-- improvements (labels, titles) reach the whole index.
ALTER TABLE bundestag_protocol_index
    ADD COLUMN IF NOT EXISTS parser_version INT NOT NULL DEFAULT 0;
