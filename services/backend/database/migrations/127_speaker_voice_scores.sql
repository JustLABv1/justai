-- The similarity of a speaker's voice to its best library match, kept so the
-- recognized voice can be compared with names from protocols, captions and
-- announcements. voice_match keeps pointing to the matched sample.
ALTER TABLE transcription_speakers ADD COLUMN voice_score real;
