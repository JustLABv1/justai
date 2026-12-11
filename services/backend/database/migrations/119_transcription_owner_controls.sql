-- Controls for owners to put a transcription right by hand.
-- An item's speaker separation can be told how many people spoke, when a run found
-- too few or too many voices; later runs of the item keep the hint.
ALTER TABLE transcription_topics
    ADD COLUMN IF NOT EXISTS speaker_min integer CHECK (speaker_min BETWEEN 1 AND 64),
    ADD COLUMN IF NOT EXISTS speaker_max integer CHECK (speaker_max BETWEEN 1 AND 64);
ALTER TABLE transcription_topics
    DROP CONSTRAINT IF EXISTS transcription_topics_speaker_range_check;
ALTER TABLE transcription_topics
    ADD CONSTRAINT transcription_topics_speaker_range_check
    CHECK (speaker_min IS NULL OR speaker_max IS NULL OR speaker_min <= speaker_max);

-- How a live sitting follows its agenda: auto switches items on recognised calls,
-- confirm only proposes (the owner accepts each switch), off leaves it to the owner.
ALTER TABLE transcription_sessions
    ADD COLUMN IF NOT EXISTS topic_detection text NOT NULL DEFAULT 'auto'
    CHECK (topic_detection IN ('auto', 'confirm', 'off'));

-- Support access: a workspace owner or admin may work on a member's transcription for
-- a limited time to put it right, after giving a reason. Every grant shows in the
-- transcription's log, so its owner sees who worked on it and why.
CREATE TABLE IF NOT EXISTS transcription_support_access (
    session_id UUID NOT NULL REFERENCES transcription_sessions(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    reason TEXT NOT NULL CHECK (reason <> ''),
    granted_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    expires_at TIMESTAMPTZ NOT NULL,
    PRIMARY KEY (session_id, user_id)
);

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
        UNION ALL
        -- Support access holds only while the person still runs the workspace.
        SELECT 'edit'
        FROM transcription_support_access a, governing g, transcription_sessions s
        WHERE a.session_id = g.id AND a.user_id = p_user AND a.expires_at > now() AND s.id = g.id
          AND EXISTS (SELECT 1 FROM organization_members om WHERE om.organization_id = s.organization_id AND om.user_id = p_user AND om.role IN ('owner', 'admin'))
    )
    SELECT CASE
        WHEN EXISTS (SELECT 1 FROM transcription_sessions s WHERE s.id = p_session AND s.user_id = p_user) THEN 'owner'
        WHEN EXISTS (SELECT 1 FROM transcription_sessions s, governing g WHERE s.id = g.id AND s.user_id = p_user) THEN 'owner'
        WHEN EXISTS (SELECT 1 FROM roles WHERE role = 'edit') THEN 'edit'
        WHEN EXISTS (SELECT 1 FROM roles) THEN 'view'
    END
$$;

-- Lines an owner hid as repeats of the line before (doubled audio) are kept, so the
-- cleanup can be undone; hidden_reason tells them from other non-canonical lines.
ALTER TABLE transcription_segments
    ADD COLUMN IF NOT EXISTS hidden_reason text NOT NULL DEFAULT '';
