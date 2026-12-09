-- A personal Git connection may also make changes through the chat: create
-- and update issues, comment, create branches, commit files and open
-- pull/merge requests. It is off until the owner of the connection turns it
-- on, and every change still needs their approval in the chat. Workspace
-- connections never make changes, so the check keeps the flag off for them.
ALTER TABLE git_connections
    ADD COLUMN IF NOT EXISTS allow_writes BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE git_connections
    DROP CONSTRAINT IF EXISTS git_connections_writes_personal_check;
ALTER TABLE git_connections
    ADD CONSTRAINT git_connections_writes_personal_check
    CHECK (NOT allow_writes OR scope = 'personal');
