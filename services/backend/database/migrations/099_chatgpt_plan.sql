-- "Sign in with ChatGPT": people can connect their own ChatGPT plan as a
-- personal model endpoint instead of an API key. The integration is opt-in and
-- stays off until a platform administrator turns it on; turning it off again
-- stops every ChatGPT endpoint without deleting it.
ALTER TABLE platform_settings
    ADD COLUMN IF NOT EXISTS chatgpt_enabled BOOLEAN NOT NULL DEFAULT FALSE,
    -- OpenAI identifies each installation that holds a sign-in by a stable
    -- host id (ext_agent_host_id). It is generated once per installation.
    ADD COLUMN IF NOT EXISTS chatgpt_host_id TEXT;

UPDATE platform_settings
SET chatgpt_host_id = 'urn:uuid:' || gen_random_uuid()::text
WHERE chatgpt_host_id IS NULL;

-- A sign-in in progress. The OAuth callback is a 127.0.0.1 loopback URL on the
-- person's own computer, so the person pastes it back; until the finished
-- sign-in is saved on an endpoint its encrypted record waits here.
CREATE TABLE IF NOT EXISTS chatgpt_auth_flows (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    state TEXT NOT NULL UNIQUE,
    code_verifier TEXT NOT NULL,
    nonce TEXT NOT NULL,
    redirect_uri TEXT NOT NULL,
    -- The client id issued for this ChatGPT account, when re-authorizing an
    -- endpoint that already has one.
    client_id TEXT,
    credential_ciphertext BYTEA,
    expires_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS chatgpt_auth_flows_user_idx ON chatgpt_auth_flows (user_id);
CREATE INDEX IF NOT EXISTS chatgpt_auth_flows_expiry_idx ON chatgpt_auth_flows (expires_at);
