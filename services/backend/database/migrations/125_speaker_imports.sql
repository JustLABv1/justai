-- One row per external recording a library import has looked at, so a speech
-- is analysed once and the import can report what it did.
CREATE TABLE speaker_imports (
 organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
 source text NOT NULL,
 media_id text NOT NULL,
 name text NOT NULL,
 profile_id uuid REFERENCES speaker_profiles(id) ON DELETE SET NULL,
 status text NOT NULL CHECK (status IN ('imported','skipped','failed')),
 detail text NOT NULL DEFAULT '',
 score real,
 created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY (organization_id, source, media_id)
);
