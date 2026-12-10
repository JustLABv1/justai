-- Where a recording begins on its session's timeline. A live stream that pauses or
-- reconnects starts a new recording, and the timeline does not simply continue at the
-- end of the previous one; this lets an agenda item's audio be cut at the right place.
ALTER TABLE transcription_recordings ADD COLUMN IF NOT EXISTS start_offset_ms BIGINT;
