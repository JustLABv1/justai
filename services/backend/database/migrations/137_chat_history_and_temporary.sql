-- Temporary chats stay out of the history and are deleted when they are left,
-- or by the lifecycle worker a day after their last use.
ALTER TABLE conversations ADD COLUMN temporary boolean NOT NULL DEFAULT false;
CREATE INDEX conversations_temporary_idx ON conversations(updated_at) WHERE temporary;

-- A summary stands for every message of its branch up to and including
-- message_id, so the model still knows what was said in a long chat.
CREATE TABLE conversation_summaries (
    message_id uuid PRIMARY KEY REFERENCES messages(id) ON DELETE CASCADE,
    conversation_id uuid NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
    content text NOT NULL,
    message_count integer NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX conversation_summaries_conversation_idx ON conversation_summaries(conversation_id);
