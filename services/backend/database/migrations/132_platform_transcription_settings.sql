-- Transcription limits set by a platform admin. NULL uses the default. A value in
-- the server configuration (config.yaml or JUSTAI_TRANSCRIPTION_*) takes precedence.
CREATE TABLE platform_transcription_settings (
    id boolean PRIMARY KEY DEFAULT TRUE CHECK (id = TRUE),
    audio_retention_days integer CHECK (audio_retention_days BETWEEN 1 AND 3650),
    max_session_hours integer CHECK (max_session_hours BETWEEN 1 AND 72),
    video_upload_max_bytes bigint CHECK (video_upload_max_bytes BETWEEN 104857600 AND 53687091200),
    video_max_duration_hours integer CHECK (video_max_duration_hours BETWEEN 1 AND 12),
    live_stream_reconnect_seconds integer CHECK (live_stream_reconnect_seconds BETWEEN 1 AND 60),
    updated_by uuid REFERENCES users(id) ON DELETE SET NULL,
    updated_at timestamptz NOT NULL DEFAULT now(),
    storage_tested_at timestamptz,
    storage_error text NOT NULL DEFAULT ''
);
INSERT INTO platform_transcription_settings (id) VALUES (TRUE) ON CONFLICT (id) DO NOTHING;
