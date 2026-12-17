CREATE TABLE transcription_voiceprints (
    speaker_id UUID PRIMARY KEY REFERENCES transcription_speakers(id) ON DELETE CASCADE,
    model TEXT NOT NULL,
    ciphertext BYTEA NOT NULL,
    library_name TEXT NOT NULL DEFAULT ''
);
CREATE INDEX transcription_voiceprints_enrolled ON transcription_voiceprints (speaker_id)
    WHERE library_name <> '';

CREATE TABLE speaker_library_settings (
    singleton BOOLEAN PRIMARY KEY DEFAULT true CHECK (singleton),
    settings JSONB NOT NULL DEFAULT '{}'
);
INSERT INTO speaker_library_settings DEFAULT VALUES;
ALTER TABLE organizations ADD COLUMN speaker_policy JSONB NOT NULL DEFAULT '{}';
ALTER TABLE transcription_sessions ADD COLUMN voice_options JSONB NOT NULL DEFAULT '{}';
ALTER TABLE transcription_voiceprints
    ADD COLUMN scope TEXT NOT NULL DEFAULT 'personal' CHECK (scope IN ('personal','workspace','bundestag')),
    ADD COLUMN created_at TIMESTAMPTZ NOT NULL DEFAULT now();
ALTER TABLE transcription_speakers ADD COLUMN voice_match UUID REFERENCES transcription_voiceprints(speaker_id) ON DELETE SET NULL;
