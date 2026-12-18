-- The last storage scan (what is used, what nothing refers to) and the state of
-- a running scan or cleanup. heartbeat_at lets another instance take over.
CREATE TABLE storage_usage (
    id boolean PRIMARY KEY DEFAULT TRUE CHECK (id = TRUE),
    status text NOT NULL DEFAULT 'idle' CHECK (status IN ('idle', 'scanning', 'cleaning')),
    started_at timestamptz,
    heartbeat_at timestamptz,
    error text NOT NULL DEFAULT '',
    report jsonb,
    last_cleanup jsonb
);
