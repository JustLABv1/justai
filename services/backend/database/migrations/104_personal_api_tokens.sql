-- Personal API tokens let scripts, IDE plugins and automation tools use the
-- OpenAI-compatible API (/api/v1/openai) as the person who created them. Each
-- token belongs to one workspace, so that workspace's endpoints, defaults and
-- usage limits apply. Only a SHA-256 hash of the secret is stored; the secret
-- itself is shown once when the token is created.
--
-- The API is opt-in: it stays off until a platform administrator turns it on.
-- Turning it off again stops every token without deleting it.
ALTER TABLE platform_settings
    ADD COLUMN IF NOT EXISTS api_access_enabled BOOLEAN NOT NULL DEFAULT FALSE;

CREATE TABLE IF NOT EXISTS personal_api_tokens (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    name TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 80),
    -- The first characters of the secret, shown in lists so people can tell
    -- their tokens apart. Not enough to authenticate.
    token_prefix TEXT NOT NULL,
    token_hash TEXT NOT NULL UNIQUE,
    expires_at TIMESTAMPTZ,
    last_used_at TIMESTAMPTZ,
    last_used_ip TEXT,
    revoked_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS personal_api_tokens_user_idx
    ON personal_api_tokens(user_id, created_at DESC);

-- API requests have no conversation. They are still chat runs, so the monthly
-- usage limit, usage history and platform analytics count them.
ALTER TABLE chat_runs ALTER COLUMN conversation_id DROP NOT NULL;
ALTER TABLE chat_runs
    ADD COLUMN IF NOT EXISTS api_token_id UUID REFERENCES personal_api_tokens(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS chat_runs_api_token_idx
    ON chat_runs(api_token_id) WHERE api_token_id IS NOT NULL;
