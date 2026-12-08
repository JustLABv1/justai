-- Allow the "chatgpt" provider type on endpoints. Kept separate from
-- 099_chatgpt_plan.sql so installations that already applied 099 receive it.
ALTER TABLE endpoint_settings
    DROP CONSTRAINT IF EXISTS endpoint_settings_provider_type_check;

ALTER TABLE endpoint_settings
    ADD CONSTRAINT endpoint_settings_provider_type_check
    CHECK (provider_type IN (
        'mock', 'openai', 'openai-compatible', 'gemini', 'anthropic', 'ollama', 'pyannote', 'chatgpt'
    ));
