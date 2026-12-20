CREATE TABLE chat_canvases (
    conversation_id uuid NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
    user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    document_id text NOT NULL,
    revision bigint NOT NULL,
    history jsonb NOT NULL,
    PRIMARY KEY (conversation_id, user_id, document_id)
);
