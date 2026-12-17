-- Stream relays set up by a platform admin, in addition to those in the server
-- configuration (stream_relay, stream_relays, JUSTAI_STREAM_RELAY*). A configured
-- relay with the same host takes precedence.
CREATE TABLE platform_stream_relays (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    name text NOT NULL DEFAULT '',
    url text NOT NULL,
    token_ciphertext bytea NOT NULL,
    enabled boolean NOT NULL DEFAULT true,
    created_by uuid REFERENCES users(id) ON DELETE SET NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    last_tested_at timestamptz,
    last_error text NOT NULL DEFAULT ''
);
CREATE UNIQUE INDEX platform_stream_relays_url ON platform_stream_relays (lower(url));
