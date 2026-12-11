-- Saved prompts that people insert into the chat composer. A prompt is private
-- to its owner or shared with everyone in the workspace.
CREATE TABLE IF NOT EXISTS prompts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    visibility TEXT NOT NULL DEFAULT 'private' CHECK (visibility IN ('private', 'workspace')),
    title TEXT NOT NULL CHECK (char_length(trim(title)) BETWEEN 1 AND 120),
    description TEXT NOT NULL DEFAULT '' CHECK (char_length(description) <= 300),
    content TEXT NOT NULL CHECK (char_length(trim(content)) BETWEEN 1 AND 20000),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS prompts_owner_idx ON prompts(organization_id, user_id);
CREATE INDEX IF NOT EXISTS prompts_shared_idx ON prompts(organization_id) WHERE visibility = 'workspace';
