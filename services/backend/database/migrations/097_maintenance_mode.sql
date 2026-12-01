-- Maintenance mode replaces the whole interface with a maintenance page for
-- everyone except platform administrators. The page shows the administrator's
-- own title, message (maintenance_message) and links.
ALTER TABLE platform_settings
    ADD COLUMN IF NOT EXISTS maintenance_enabled BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS maintenance_title TEXT NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS maintenance_links JSONB NOT NULL DEFAULT '[]'::jsonb;
