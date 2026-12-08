-- MCP servers and tools a native agent may use wherever it runs: tasks,
-- test runs, delegation and routine steps. Kept per version so a run's
-- agent snapshot keeps the tools it was started with.
ALTER TABLE saved_assistant_versions
    ADD COLUMN IF NOT EXISTS tool_scope JSONB NOT NULL DEFAULT '{}'::jsonb;
