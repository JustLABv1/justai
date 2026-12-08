-- What JustAI used of each person's ChatGPT plan. OpenAI does not tell apps
-- how much of the plan is left, so JustAI counts the tokens its own requests
-- used and remembers when OpenAI last refused a request because the plan's
-- usage limit was reached.
ALTER TABLE endpoint_settings
    ADD COLUMN IF NOT EXISTS chatgpt_limit_reached_at TIMESTAMPTZ;

CREATE TABLE IF NOT EXISTS chatgpt_plan_usage (
    endpoint_id UUID NOT NULL REFERENCES endpoint_settings(id) ON DELETE CASCADE,
    -- UTC day.
    day DATE NOT NULL,
    requests BIGINT NOT NULL DEFAULT 0,
    input_tokens BIGINT NOT NULL DEFAULT 0,
    output_tokens BIGINT NOT NULL DEFAULT 0,
    PRIMARY KEY (endpoint_id, day)
);
