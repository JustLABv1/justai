CREATE TABLE speaker_profiles (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
 owner_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 scope text NOT NULL CHECK(scope IN ('personal','workspace','bundestag')),
 name text NOT NULL CHECK(btrim(name)<>''),
 details jsonb NOT NULL DEFAULT '{}',
 demo boolean NOT NULL DEFAULT false,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX speaker_profile_name ON speaker_profiles
 (organization_id,scope,(CASE WHEN scope='personal' THEN owner_id END),lower(name)) NULLS NOT DISTINCT;
CREATE TABLE speaker_profile_links (
 profile_id uuid REFERENCES speaker_profiles(id) ON DELETE CASCADE,
 session_id uuid REFERENCES transcription_sessions(id) ON DELETE CASCADE,
 PRIMARY KEY(profile_id,session_id)
);

-- Keep the existing sample keys for review hints, but decouple them from the transcript.
ALTER TABLE transcription_voiceprints DROP CONSTRAINT transcription_voiceprints_speaker_id_fkey,
 ADD COLUMN source_id uuid REFERENCES transcription_speakers(id) ON DELETE SET NULL,
 ADD COLUMN owner_id uuid REFERENCES users(id) ON DELETE CASCADE,
 ADD COLUMN organization_id uuid REFERENCES organizations(id) ON DELETE CASCADE,
 ADD COLUMN profile_id uuid REFERENCES speaker_profiles(id) ON DELETE CASCADE,
 ADD COLUMN audio bytea,
 ADD COLUMN seconds real NOT NULL DEFAULT 0,
 ADD COLUMN quality text NOT NULL DEFAULT '',
 ALTER COLUMN speaker_id SET DEFAULT gen_random_uuid(),
 ALTER COLUMN ciphertext DROP NOT NULL;
UPDATE transcription_voiceprints v SET source_id=s.id, owner_id=t.user_id,organization_id=t.organization_id
 FROM transcription_speakers s JOIN transcription_sessions t ON t.id=s.session_id WHERE s.id=v.speaker_id;
ALTER TABLE transcription_voiceprints ALTER COLUMN owner_id SET NOT NULL,ALTER COLUMN organization_id SET NOT NULL;
CREATE INDEX voice_source ON transcription_voiceprints(source_id);
CREATE INDEX voice_profile ON transcription_voiceprints(profile_id);
INSERT INTO speaker_profiles(organization_id,owner_id,scope,name)
 SELECT organization_id,owner_id,scope,library_name FROM transcription_voiceprints WHERE library_name<>'' ON CONFLICT DO NOTHING;
UPDATE transcription_voiceprints v SET profile_id=p.id FROM speaker_profiles p
 WHERE p.organization_id=v.organization_id AND p.scope=v.scope AND lower(p.name)=lower(v.library_name)
 AND (p.scope<>'personal' OR p.owner_id=v.owner_id);
INSERT INTO speaker_profile_links SELECT DISTINCT v.profile_id,s.session_id FROM transcription_voiceprints v JOIN transcription_speakers s ON s.id=v.source_id WHERE v.profile_id IS NOT NULL;
