-- Connections to JustAI's own helper services, set by a platform admin. The server
-- configuration (config.yaml or JUSTAI_CODE_RUNNER_* / JUSTAI_MEETING_BOT_*) takes
-- precedence, so a deployment can still pin them.
CREATE TABLE platform_service_settings (
    service text PRIMARY KEY CHECK (service IN ('code_runner', 'meeting_bot')),
    enabled boolean NOT NULL DEFAULT false,
    url text NOT NULL DEFAULT '',
    token_ciphertext bytea,
    updated_by uuid REFERENCES users(id) ON DELETE SET NULL,
    updated_at timestamptz NOT NULL DEFAULT now(),
    last_tested_at timestamptz,
    last_error text NOT NULL DEFAULT ''
);
INSERT INTO platform_service_settings (service) VALUES ('code_runner'), ('meeting_bot') ON CONFLICT (service) DO NOTHING;
