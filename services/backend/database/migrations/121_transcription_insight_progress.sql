-- How far a summary being written has come: the stage, the transcript window being
-- read, and the chapters found so far. Cleared once the summary is done.
ALTER TABLE transcription_insights ADD COLUMN IF NOT EXISTS progress JSONB;
