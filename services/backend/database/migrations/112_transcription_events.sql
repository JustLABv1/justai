-- The log of a transcription: when it was created and started, when the capture
-- connected, dropped, paused or ended, when agenda items were called up, finished or
-- missed, when the published plan moved them, and what the AI or the user changed.
-- Rows are only added; `data` holds what the event names (topic labels, times).
CREATE TABLE IF NOT EXISTS transcription_events (
    id BIGSERIAL PRIMARY KEY,
    session_id UUID NOT NULL REFERENCES transcription_sessions(id) ON DELETE CASCADE,
    kind TEXT NOT NULL,
    data JSONB NOT NULL DEFAULT '{}'::jsonb,
    -- The user who did it; NULL for JustAI itself (detection, plan, schedule).
    actor_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS transcription_events_session_idx
    ON transcription_events(session_id, id);
