-- Voice devices are smart speakers and other hands-free clients that talk to
-- JustAI as the person who paired them, inside one workspace. A device signs in
-- with its own token, which can be ended without touching anything else. Only a
-- SHA-256 hash of the token is stored.
CREATE TABLE voice_devices (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    name TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 80),
    model TEXT NOT NULL DEFAULT '',
    software_version TEXT NOT NULL DEFAULT '',
    -- Empty until the paired device has collected its token.
    token_hash TEXT UNIQUE,
    -- NULL means the workspace default (chat) or the first suitable endpoint.
    chat_endpoint_id UUID REFERENCES endpoint_settings(id) ON DELETE SET NULL,
    transcription_endpoint_id UUID REFERENCES endpoint_settings(id) ON DELETE SET NULL,
    speech_endpoint_id UUID REFERENCES endpoint_settings(id) ON DELETE SET NULL,
    voice TEXT NOT NULL DEFAULT '',
    language TEXT NOT NULL DEFAULT 'auto',
    instructions TEXT NOT NULL DEFAULT '',
    -- Transcribe the wake word a second time and ignore the turn when it was
    -- not said.
    verify_wake_word BOOLEAN NOT NULL DEFAULT TRUE,
    -- Keep listening after an answer without a new wake word.
    follow_up BOOLEAN NOT NULL DEFAULT FALSE,
    conversation_id UUID REFERENCES conversations(id) ON DELETE SET NULL,
    last_seen_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX voice_devices_user_idx ON voice_devices(user_id, organization_id, created_at);

-- A device that wants to be paired shows user_code on its screen and polls with
-- its own secret device code until somebody signed in has entered the user code.
CREATE TABLE voice_device_pairings (
    device_code_hash TEXT PRIMARY KEY,
    user_code_hash TEXT NOT NULL UNIQUE,
    model TEXT NOT NULL DEFAULT '',
    software_version TEXT NOT NULL DEFAULT '',
    voice_device_id UUID REFERENCES voice_devices(id) ON DELETE CASCADE,
    expires_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX voice_device_pairings_expires_idx ON voice_device_pairings(expires_at);
