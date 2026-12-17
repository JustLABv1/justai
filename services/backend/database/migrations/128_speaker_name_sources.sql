-- Every name a source gave a speaker, kept side by side so the transcript can
-- show the plenary protocol, video captions and announcements together with
-- the recognized voice, even after another source or a person named it.
CREATE TABLE transcription_speaker_sources (
 speaker_id uuid NOT NULL REFERENCES transcription_speakers(id) ON DELETE CASCADE,
 source text NOT NULL CHECK (source IN ('protocol','caption','announcement')),
 name text NOT NULL CHECK (btrim(name)<>''),
 confidence real,
 evidence text NOT NULL DEFAULT '',
 updated_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY (speaker_id, source)
);
-- Names the protocol already gave keep their evidence.
INSERT INTO transcription_speaker_sources(speaker_id,source,name,evidence)
 SELECT id,'protocol',display_name,suggestion_evidence FROM transcription_speakers
 WHERE name_source='ai' AND display_name<>'' AND suggestion_evidence LIKE 'Plenarprotokoll %'
ON CONFLICT DO NOTHING;
