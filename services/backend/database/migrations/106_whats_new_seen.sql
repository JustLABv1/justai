-- The "What's new" entries a user has already seen. The entries themselves ship
-- with the frontend; only which of them a user has read is stored here, so the
-- state follows the user across devices.
ALTER TABLE users ADD COLUMN IF NOT EXISTS whats_new_seen TEXT[] NOT NULL DEFAULT '{}';
