-- One-time codes that allow creating the first platform admin. Every backend
-- that starts while no user exists prints its own code to its log and stores
-- only the hash here. Creating the first account removes all codes.
CREATE TABLE installation_setup_codes (
    code_hash BYTEA PRIMARY KEY,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
