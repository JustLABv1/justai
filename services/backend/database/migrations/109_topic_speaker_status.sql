-- Speaker separation of one agenda item's own transcript runs when the item ends, long
-- before the sitting is separated. Its progress and failure are kept on the topic, so
-- the item's transcript can show them instead of silently listing one voice.
ALTER TABLE transcription_topics
    ADD COLUMN speaker_status text NOT NULL DEFAULT 'none' CHECK (speaker_status IN ('none', 'processing', 'completed', 'failed')),
    ADD COLUMN speaker_error text NOT NULL DEFAULT '';
