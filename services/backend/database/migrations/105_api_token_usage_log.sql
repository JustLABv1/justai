-- Usage statistics and the usage log of personal API tokens, for their owners
-- and for platform administrators.

-- Who revoked a token: its owner, or a platform administrator.
ALTER TABLE personal_api_tokens
    ADD COLUMN IF NOT EXISTS revoked_by UUID REFERENCES users(id) ON DELETE SET NULL;

-- Every authenticated API request, including refused ones (rate or usage
-- limit, unknown model, invalid input). Token owners and platform
-- administrators read it as the token's usage log. Token counts come from the
-- linked chat run. Entries older than 180 days are removed.
CREATE TABLE IF NOT EXISTS api_token_requests (
    id BIGSERIAL PRIMARY KEY,
    token_id UUID NOT NULL REFERENCES personal_api_tokens(id) ON DELETE CASCADE,
    chat_run_id UUID REFERENCES chat_runs(id) ON DELETE SET NULL,
    method TEXT NOT NULL,
    path TEXT NOT NULL,
    status_code INTEGER NOT NULL,
    error_code TEXT,
    model TEXT,
    stream BOOLEAN NOT NULL DEFAULT FALSE,
    duration_ms INTEGER NOT NULL DEFAULT 0,
    client_ip TEXT,
    user_agent TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS api_token_requests_token_idx
    ON api_token_requests(token_id, created_at DESC);
CREATE INDEX IF NOT EXISTS api_token_requests_created_idx
    ON api_token_requests(created_at);
