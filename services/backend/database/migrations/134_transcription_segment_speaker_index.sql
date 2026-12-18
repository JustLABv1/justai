-- Deleting a speaker clears it from its segments. Without this index every
-- deleted speaker scans the segments of all transcriptions.
CREATE INDEX IF NOT EXISTS transcription_segments_speaker_idx
    ON transcription_segments(speaker_id) WHERE speaker_id IS NOT NULL;
