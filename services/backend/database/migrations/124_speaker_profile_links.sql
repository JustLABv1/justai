-- A transcript speaker can point at a library profile once someone confirms
-- it. Unconfirmed speakers are matched by name when a transcript is opened.
ALTER TABLE transcription_speakers ADD COLUMN profile_id uuid REFERENCES speaker_profiles(id) ON DELETE SET NULL;
CREATE INDEX transcription_speakers_profile ON transcription_speakers(profile_id) WHERE profile_id IS NOT NULL;
UPDATE transcription_speakers s SET profile_id=v.profile_id
 FROM transcription_voiceprints v WHERE v.source_id=s.id AND v.profile_id IS NOT NULL;
