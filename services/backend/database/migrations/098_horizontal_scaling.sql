-- Horizontal scaling of the backend.
--
-- A live stream source is captured by exactly one backend replica. The replica
-- that runs the capture holds a renewable lease; other replicas skip the source
-- until the lease is released or has expired (for example after a crash).
ALTER TABLE transcription_stream_sources
    ADD COLUMN IF NOT EXISTS lease_owner TEXT,
    ADD COLUMN IF NOT EXISTS lease_until TIMESTAMPTZ;

-- Realtime transcription events are fanned out to the other replicas with
-- LISTEN/NOTIFY. Payloads above the NOTIFY size limit are parked here for a
-- short time and the notification carries only their id.
CREATE TABLE IF NOT EXISTS live_fanout_events (
    id BIGSERIAL PRIMARY KEY,
    payload BYTEA NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS live_fanout_events_created_idx
    ON live_fanout_events(created_at);
