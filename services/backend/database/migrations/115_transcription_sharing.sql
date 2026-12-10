-- Transcriptions are shared with their workspace unless the owner opts out, and the
-- owner can invite anyone by email, inside or outside the workspace. Existing
-- transcriptions stay private; new ones are created shared.

ALTER TABLE transcription_sessions
    ADD COLUMN IF NOT EXISTS workspace_access TEXT NOT NULL DEFAULT 'none'
        CHECK (workspace_access IN ('none', 'view', 'edit'));
-- Existing rows got 'none' above; from now on a new transcription is shared.
ALTER TABLE transcription_sessions ALTER COLUMN workspace_access SET DEFAULT 'view';

-- People invited to one transcription. An invitation is by email: it applies to the
-- account with that address, also one created later or one in another workspace.
CREATE TABLE IF NOT EXISTS transcription_members (
    session_id UUID NOT NULL REFERENCES transcription_sessions(id) ON DELETE CASCADE,
    email TEXT NOT NULL CHECK (email = lower(email) AND email <> ''),
    role TEXT NOT NULL DEFAULT 'view' CHECK (role IN ('view', 'edit')),
    invited_by UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (session_id, email)
);
CREATE INDEX IF NOT EXISTS transcription_members_email_idx ON transcription_members(email);

-- Readers become members who can view.
INSERT INTO transcription_members (session_id, email, role)
SELECT r.session_id, lower(u.email), 'view'
FROM transcription_readers r JOIN users u ON u.id = r.user_id
ON CONFLICT DO NOTHING;

DROP TABLE IF EXISTS transcription_readers;

-- transcription_access is a person's role for a transcription: 'owner', 'edit', 'view'
-- or NULL. A topic's own transcript and a sitting's official protocol follow the
-- sitting they were made from.
CREATE OR REPLACE FUNCTION transcription_access(p_session UUID, p_user UUID) RETURNS TEXT
LANGUAGE sql STABLE AS $$
    WITH governing AS (
        SELECT COALESCE(
            (SELECT t.session_id FROM transcription_topics t WHERE t.transcript_session_id = p_session LIMIT 1),
            (SELECT l.session_id FROM transcription_protocol_links l WHERE l.protocol_session_id = p_session LIMIT 1),
            p_session) AS id
    ), roles AS (
        SELECT m.role
        FROM transcription_members m, governing g
        WHERE m.session_id = g.id
          AND m.email = (SELECT lower(u.email) FROM users u WHERE u.id = p_user AND u.status = 'active')
        UNION ALL
        SELECT s.workspace_access
        FROM transcription_sessions s, governing g
        WHERE s.id = g.id AND s.workspace_access IN ('view', 'edit')
          AND EXISTS (SELECT 1 FROM organization_members om WHERE om.organization_id = s.organization_id AND om.user_id = p_user)
    )
    SELECT CASE
        WHEN EXISTS (SELECT 1 FROM transcription_sessions s WHERE s.id = p_session AND s.user_id = p_user) THEN 'owner'
        WHEN EXISTS (SELECT 1 FROM transcription_sessions s, governing g WHERE s.id = g.id AND s.user_id = p_user) THEN 'owner'
        WHEN EXISTS (SELECT 1 FROM roles WHERE role = 'edit') THEN 'edit'
        WHEN EXISTS (SELECT 1 FROM roles) THEN 'view'
    END
$$;

-- transcription_listed are the transcriptions a person sees while working in a
-- workspace: those of the workspace they may read, and those someone from another
-- workspace invited them to (with the topic transcripts and protocols made from them).
CREATE OR REPLACE FUNCTION transcription_listed(p_user UUID, p_org UUID) RETURNS TABLE (id UUID)
LANGUAGE sql STABLE AS $$
    WITH invited AS (
        SELECT m.session_id AS id
        FROM transcription_members m
        JOIN users u ON lower(u.email) = m.email AND u.id = p_user AND u.status = 'active'
        JOIN transcription_sessions s ON s.id = m.session_id
        WHERE NOT EXISTS (SELECT 1 FROM organization_members om WHERE om.user_id = p_user AND om.organization_id = s.organization_id)
    )
    SELECT s.id FROM transcription_sessions s WHERE s.organization_id = p_org AND transcription_access(s.id, p_user) IS NOT NULL
    UNION SELECT id FROM invited
    UNION SELECT t.transcript_session_id FROM transcription_topics t JOIN invited i ON i.id = t.session_id WHERE t.transcript_session_id IS NOT NULL
    UNION SELECT l.protocol_session_id FROM transcription_protocol_links l JOIN invited i ON i.id = l.session_id WHERE l.protocol_session_id IS NOT NULL
$$;
