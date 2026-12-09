-- Git connections give JustAI read access to GitHub or GitLab (gitlab.com or a
-- self-hosted instance). Chat then offers the git_* tools, which query
-- repositories, issues, pull/merge requests, commits and files live through
-- the provider's API. Nothing is cloned or indexed. Access tokens are stored
-- encrypted and never returned by the API.
--
-- A personal connection belongs to one person in one workspace and may be
-- limited to some repositories. A workspace connection is managed by the
-- workspace's owners and admins and shared with every member, but only for
-- the repositories listed on it; the server enforces that list on every call,
-- so a broadly scoped token cannot expose more than an admin shared.
CREATE TABLE IF NOT EXISTS git_connections (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    scope TEXT NOT NULL CHECK (scope IN ('personal', 'workspace')),
    -- Owner of a personal connection; NULL for workspace connections.
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    created_by UUID REFERENCES users(id) ON DELETE SET NULL,
    provider TEXT NOT NULL CHECK (provider IN ('github', 'gitlab')),
    -- Web address of the host, e.g. https://github.com or https://git.example.com.
    base_url TEXT NOT NULL,
    label TEXT NOT NULL CHECK (length(label) BETWEEN 1 AND 80),
    account_login TEXT NOT NULL,
    account_name TEXT NOT NULL DEFAULT '',
    encrypted_token BYTEA NOT NULL,
    -- Lower-case owner/name or group/project paths. Empty means every
    -- repository the token can see, which only personal connections allow.
    repositories TEXT[] NOT NULL DEFAULT '{}',
    last_used_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT git_connections_owner_check CHECK (
        (scope = 'personal' AND user_id IS NOT NULL)
        OR (scope = 'workspace' AND user_id IS NULL AND cardinality(repositories) > 0)
    ),
    CONSTRAINT git_connections_repositories_check CHECK (cardinality(repositories) <= 100)
);

CREATE INDEX IF NOT EXISTS git_connections_organization_idx
    ON git_connections(organization_id, scope);
CREATE INDEX IF NOT EXISTS git_connections_user_idx
    ON git_connections(user_id) WHERE user_id IS NOT NULL;

-- Who used a shared workspace connection, for which tool and repository.
-- Kept for 90 days.
CREATE TABLE IF NOT EXISTS git_connection_usage (
    id BIGSERIAL PRIMARY KEY,
    connection_id UUID NOT NULL REFERENCES git_connections(id) ON DELETE CASCADE,
    user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    tool TEXT NOT NULL,
    repository TEXT NOT NULL DEFAULT '',
    used_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS git_connection_usage_connection_idx
    ON git_connection_usage(connection_id, used_at DESC);
