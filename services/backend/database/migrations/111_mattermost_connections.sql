-- Mattermost connections let the chat post messages to Mattermost on a
-- person's behalf: to channels the account belongs to, as direct messages or
-- as replies in a thread. Each message waits for the person's approval in the
-- chat. A connection belongs to one person in one workspace; the personal
-- access token (or bot token) is stored encrypted and never returned.
CREATE TABLE IF NOT EXISTS mattermost_connections (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    -- Web address of the server, e.g. https://chat.example.com.
    base_url TEXT NOT NULL,
    label TEXT NOT NULL CHECK (length(label) BETWEEN 1 AND 80),
    account_id TEXT NOT NULL,
    account_username TEXT NOT NULL,
    account_name TEXT NOT NULL DEFAULT '',
    encrypted_token BYTEA NOT NULL,
    last_used_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS mattermost_connections_owner_idx
    ON mattermost_connections(organization_id, user_id);
