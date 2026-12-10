-- When the chair called the item up (wall clock), to show how far the sitting runs
-- behind its plan.
ALTER TABLE transcription_topics ADD COLUMN IF NOT EXISTS called_at TIMESTAMPTZ;
