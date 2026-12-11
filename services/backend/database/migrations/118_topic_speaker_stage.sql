-- An agenda item's own speaker separation shows its steps (cutting the audio,
-- separating, naming), like the processing of a whole recording. An item that cannot
-- be separated on its own is marked skipped with the reason, instead of waiting forever.
ALTER TABLE transcription_topics
    DROP CONSTRAINT IF EXISTS transcription_topics_speaker_status_check;
ALTER TABLE transcription_topics
    ADD CONSTRAINT transcription_topics_speaker_status_check
    CHECK (speaker_status IN ('none', 'processing', 'completed', 'failed', 'skipped'));
ALTER TABLE transcription_topics
    ADD COLUMN IF NOT EXISTS speaker_stage text NOT NULL DEFAULT '';
