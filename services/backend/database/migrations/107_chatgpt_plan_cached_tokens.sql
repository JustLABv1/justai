-- Input tokens OpenAI served from its prompt cache. They are part of
-- input_tokens; cached tokens count much less against a ChatGPT plan's limit.
ALTER TABLE chatgpt_plan_usage
    ADD COLUMN IF NOT EXISTS cached_input_tokens BIGINT NOT NULL DEFAULT 0;
