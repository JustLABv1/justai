-- The nightly Bundestag import: whether it runs, with which endpoint and how
-- many speeches, and when it last started (the claim that keeps several
-- backend instances from starting it twice).
ALTER TABLE speaker_library_settings ADD COLUMN import_schedule jsonb NOT NULL DEFAULT '{}';
