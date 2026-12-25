-- Reminders are also spoken by the owner's voice devices, until somebody
-- confirms them there or reads the notification.
ALTER TABLE reminders ADD COLUMN acknowledged_at timestamptz;
CREATE INDEX reminders_unconfirmed_idx ON reminders (user_id, due_at) WHERE acknowledged_at IS NULL AND cancelled_at IS NULL;
ALTER TABLE voice_devices ADD COLUMN speak_reminders BOOLEAN NOT NULL DEFAULT TRUE;

-- The voices a household's devices know, learnt when somebody asks for it. A
-- voiceprint is 256 numbers, from which no speech can be made. It is personal
-- data all the same and stored encrypted; recordings are never kept.
CREATE TABLE voice_profiles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    name TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 60),
    voiceprint_encrypted BYTEA NOT NULL,
    -- How much speech it was learnt from; it is used from a few seconds on.
    speech_ms INTEGER NOT NULL CHECK (speech_ms >= 0),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX voice_profiles_name_idx ON voice_profiles (user_id, organization_id, lower(name));

-- Whose voice the device's current chat belongs to, so another person's
-- question starts a new one.
ALTER TABLE voice_devices ADD COLUMN speaker_id UUID REFERENCES voice_profiles(id) ON DELETE SET NULL;
