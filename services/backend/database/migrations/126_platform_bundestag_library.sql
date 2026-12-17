-- The Bundestag library belongs to the platform: every workspace reads the same
-- profiles and imported samples instead of keeping its own copy. Samples a
-- workspace adds to a Bundestag profile stay with that workspace.
ALTER TABLE speaker_profiles ALTER COLUMN organization_id DROP NOT NULL,
 ALTER COLUMN owner_id DROP NOT NULL,
 DROP CONSTRAINT speaker_profiles_owner_id_fkey,
 ADD CONSTRAINT speaker_profiles_owner_id_fkey FOREIGN KEY (owner_id) REFERENCES users(id) ON DELETE SET NULL;
-- Personal profiles still need their owner.
ALTER TABLE speaker_profiles ADD CONSTRAINT speaker_profiles_personal_owner CHECK (scope<>'personal' OR owner_id IS NOT NULL) NOT VALID;
ALTER TABLE transcription_voiceprints ALTER COLUMN organization_id DROP NOT NULL,
 ALTER COLUMN owner_id DROP NOT NULL,
 DROP CONSTRAINT transcription_voiceprints_owner_id_fkey,
 ADD CONSTRAINT transcription_voiceprints_owner_id_fkey FOREIGN KEY (owner_id) REFERENCES users(id) ON DELETE SET NULL;

-- Merge Bundestag people several workspaces created into the oldest profile.
UPDATE transcription_voiceprints v SET profile_id=d.keep FROM (SELECT id, first_value(id) OVER (PARTITION BY lower(name) ORDER BY created_at, id) AS keep FROM speaker_profiles WHERE scope='bundestag' AND NOT demo) d WHERE v.profile_id=d.id AND d.id<>d.keep;
UPDATE transcription_speakers s SET profile_id=d.keep FROM (SELECT id, first_value(id) OVER (PARTITION BY lower(name) ORDER BY created_at, id) AS keep FROM speaker_profiles WHERE scope='bundestag' AND NOT demo) d WHERE s.profile_id=d.id AND d.id<>d.keep;
UPDATE speaker_imports i SET profile_id=d.keep FROM (SELECT id, first_value(id) OVER (PARTITION BY lower(name) ORDER BY created_at, id) AS keep FROM speaker_profiles WHERE scope='bundestag' AND NOT demo) d WHERE i.profile_id=d.id AND d.id<>d.keep;
INSERT INTO speaker_profile_links SELECT d.keep, l.session_id FROM speaker_profile_links l JOIN (SELECT id, first_value(id) OVER (PARTITION BY lower(name) ORDER BY created_at, id) AS keep FROM speaker_profiles WHERE scope='bundestag' AND NOT demo) d ON d.id=l.profile_id WHERE d.id<>d.keep ON CONFLICT DO NOTHING;
DELETE FROM speaker_profiles p USING (SELECT id, first_value(id) OVER (PARTITION BY lower(name) ORDER BY created_at, id) AS keep FROM speaker_profiles WHERE scope='bundestag' AND NOT demo) d WHERE p.id=d.id AND d.id<>d.keep;

-- Demo profiles stay in their workspace's showcase and leave the Bundestag scope.
UPDATE speaker_profiles SET scope='workspace' WHERE scope='bundestag' AND demo;
UPDATE transcription_voiceprints v SET scope='workspace' FROM speaker_profiles p WHERE p.id=v.profile_id AND p.demo AND v.scope='bundestag';
UPDATE speaker_profiles SET organization_id=NULL WHERE scope='bundestag';
-- Imported samples have no source recording; they become platform data.
UPDATE transcription_voiceprints SET organization_id=NULL WHERE scope='bundestag' AND source_id IS NULL;

ALTER TABLE speaker_profiles ADD CONSTRAINT speaker_profiles_platform CHECK ((scope='bundestag') = (organization_id IS NULL));

-- A speech is analysed once for the whole platform; keep its most useful result.
DELETE FROM speaker_imports i USING (
 SELECT organization_id, source, media_id, row_number() OVER (PARTITION BY source, media_id
  ORDER BY CASE status WHEN 'imported' THEN 0 WHEN 'skipped' THEN 1 ELSE 2 END, created_at DESC, organization_id) AS n
 FROM speaker_imports
) r WHERE i.organization_id=r.organization_id AND i.source=r.source AND i.media_id=r.media_id AND r.n>1;
ALTER TABLE speaker_imports DROP CONSTRAINT speaker_imports_pkey, DROP COLUMN organization_id, ADD PRIMARY KEY (source, media_id);
