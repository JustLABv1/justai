-- Sessions are told apart by whether they are the transcript of an agenda item (a
-- Bundestag sitting's topic), which looks topics up by their transcript.
CREATE INDEX IF NOT EXISTS transcription_topics_transcript_idx
    ON transcription_topics(transcript_session_id) WHERE transcript_session_id IS NOT NULL;
