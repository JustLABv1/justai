-- The Bundestag features (past sittings, debate search, protocol matching, topic
-- subscriptions) are opt-in: most installations have no use for them, and while they
-- are off nothing is fetched from bundestag.de. Installations that already use them
-- keep them on.
ALTER TABLE platform_settings
    ADD COLUMN IF NOT EXISTS bundestag_enabled BOOLEAN NOT NULL DEFAULT FALSE;

UPDATE platform_settings SET bundestag_enabled = TRUE
WHERE EXISTS (SELECT 1 FROM transcription_protocol_imports)
   OR EXISTS (SELECT 1 FROM transcription_topic_subscriptions)
   OR EXISTS (SELECT 1 FROM transcription_stream_sources WHERE plan_key LIKE 'bundestag-%')
   OR EXISTS (SELECT 1 FROM transcription_topics);
