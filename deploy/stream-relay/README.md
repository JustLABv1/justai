# Firewall-compatible livestream relay

The relay runs on infrastructure that can reach the public MP3 source. JustAI
behind the firewall makes only outbound HTTPS requests to it. Every audio response
is a completed WAV segment with an explicit `Content-Length` (five seconds by default:
160,044 bytes including the WAV header; 16 kHz mono signed PCM16 little endian). It does not require a streaming response
through the corporate proxy. Expect roughly one segment length plus a second of extra latency (5–6 s by default) plus
proxy inspection, transport and transcription time.

The relay supports two kinds of operator-configured HTTPS sources:

- **Direct MP3 streams** answering with `audio/mpeg`, such as the parliamentary radio
  (plenary sessions only) in `sources.example.json`.
- **HLS playlists** (`application/vnd.apple.mpegurl`), master or media playlist, with
  packed AAC/MP3 or MPEG-TS segments, such as the Bundestag TV channels. The relay
  fetches playlists and segments itself, starts three segments behind the live edge
  and feeds only segment bytes to FFmpeg. Every playlist and segment URL must be
  HTTPS on port 443 without credentials, and connections to non-public addresses are
  refused. Encrypted HLS, fMP4 (`EXT-X-MAP`) and byte-range playlists are rejected.

It deliberately rejects redirects, webpages, DASH, RTMP and arbitrary user-supplied
upstream URLs. The existing direct capture mode remains available for those.

Bundestag TV channel *N* has its audio at
`https://bttv-live-z.r53.cdn.tv1.eu/13014bundestag-hkN/live_or_128/playlist_dvr.m3u8`.
The parliamentary radio carries only plenary sessions; committee hearings run on the
other channels (the schedule at bundestag.de/mediathek/live names the channel). The
plenary runs on channel 1; JustAI prefers a source `bundestag-hk1` over `bundestag`.

The same channels also come with video, as `live_or_500` (480×270), `live_or_1000`
(640×360) and `live_or_3000` (1280×720) instead of `live_or_128`. See
[Speaker names from the picture](#speaker-names-from-the-picture).

## Quick start (official image, environment variables only)

Images are published with every release as `ghcr.io/justlabv1/justai:relay-<version>`
(`relay-latest` for the newest stable, `relay-beta` for betas). On the relay host you
need only `compose.env.yaml` from this directory:

```sh
cat > .env <<EOT
RELAY_SOURCES=bundestag=https://c13014-l.i.core.cdn.streamfarm.net/13014bundestag/live/3777parlamentsradio/live_de_128.mp3,bundestag-hk7=Bundestag Kanal 7|https://bttv-live-z.r53.cdn.tv1.eu/13014bundestag-hk7/live_or_128/playlist_dvr.m3u8
RELAY_TOKEN=$(openssl rand -hex 32)
RELAY_IMAGE=ghcr.io/justlabv1/justai:relay-latest   # pin a version in production
EOT
chmod 600 .env
docker compose -f compose.env.yaml up -d
```

Point your TLS ingress at `127.0.0.1:8080`, and give JustAI the same `RELAY_TOKEN`
(see [Connect JustAI](#connect-justai)). Settings available as environment variables
(flags override them):

| Variable | Default | Meaning |
| --- | --- | --- |
| `RELAY_SOURCES` | – | `id=https://url,id2=Display name\|https://url2` (instead of `sources.json`; the optional `Name\|` prefix is shown in JustAI's source picker) |
| `RELAY_TOKEN` | – | Bearer token; several comma-separated for rotation (instead of the token file) |
| `RELAY_SOURCES_FILE`, `RELAY_TOKEN_FILE` | `/etc/stream-relay/sources.json`, `/run/secrets/relay_token` | File-based alternatives |
| `RELAY_HTTP` | `false` | `true` = plain HTTP behind your TLS ingress |
| `RELAY_LISTEN` | `:8443` / `:8080` | Listen address |
| `RELAY_TLS_CERT`, `RELAY_TLS_KEY` | `/etc/stream-relay/tls.crt`, `/run/secrets/tls_key` | Direct HTTPS |
| `RELAY_MAX_CONNS`, `RELAY_MAX_CONNS_PER_IP` | `128`, `16` (`0` with HTTP) | Connection limits |
| `RELAY_SEGMENT_SECONDS` | `5` | Audio per segment (1–10). `2` or `3` lowers latency by a few seconds but means more polling requests through your proxy. Also `"segmentSeconds"` in `sources.json`. |
| `RELAY_ON_DEMAND`, `RELAY_IDLE_SECONDS` | `false`, `120` | Capture a source only while JustAI requests it (listing sources does not count) and stop after this many idle seconds (10–3600). Saves bandwidth; the first request waits one segment plus start-up. Also `"onDemand"` / `"idleSeconds"` in `sources.json`. |

| `RELAY_FRAMES` | `false` | Also serve one still image per segment from video sources (MPEG-TS HLS), so JustAI can read speaker names from the picture. Also `"frames": true` in `sources.json`. |

Environment variables are easier to leak than files (`docker inspect`, crash
reports). For tokens, prefer the file-based setup below when others can inspect
containers on the host. If both are set, `RELAY_TOKEN` and `RELAY_SOURCES` win.

With `RELAY_ON_DEMAND`, an idle source reports status `idle` in the source list and
starts capturing on its first manifest or segment request. A fresh epoch starts after
each idle stop, so a reader never gets stale audio. Metrics:
`relay_upstream_sessions_total{reason="idle_stop"}`, and `relay_upstream_wanted` (0 while
a source is idle), which the Grafana dashboard uses to show idle sources as *Idle*
instead of *Down*.

### Speaker names from the picture

Parliament TV keeps the speaker's name on the lectern in view for the whole close-up.
With `RELAY_FRAMES=true`, the relay decodes the picture of video sources in a second
FFmpeg process and serves one JPEG per segment (the moment the segment starts) at
`/v1/sources/<id>/frames/<seq>?epoch=…`; the manifest says `"frames": true` once a
source has images. JustAI stores them with the recording and its name caption
analysis reads them after speaker separation, as it does for uploaded videos.

```sh
RELAY_SOURCES=bundestag-hk1=Plenum|https://bttv-live-z.r53.cdn.tv1.eu/13014bundestag-hk1/live_or_1000/playlist_dvr.m3u8,…
RELAY_FRAMES=true
```

- 640×360 (`live_or_1000`) is enough to read the lectern name and costs about
  1.2 Mbit/s per channel instead of 0.13 Mbit/s for audio only.
- Decoding takes about an eighth of a CPU core per captured video source.
- Images are about 20 KB, one every five seconds: roughly 150 MB for a ten-hour
  sitting in JustAI's recording storage, kept and deleted with the audio.
- The audio never waits for the picture: when the image decoder falls behind, it
  skips segments; a source without video simply has no images.
- Metric: `relay_upstream_frames_total{source}`.

### Bundestag speeches for the speaker library

The speaker library's Bundestag import analyses the single speeches of the
Bundestag Mediathek. They are MP3 files on `https://cldf-od.r53.cdn.tv1.eu/`. If
Pyannote cannot download them there, let the relay fetch them:

```sh
RELAY_MEDIA=mediathek=https://cldf-od.r53.cdn.tv1.eu/
```

(or `"media": {"mediathek": "https://cldf-od.r53.cdn.tv1.eu/"}` in `sources.json`).
For `GET /v1/media?url=<MP3 URL>&seconds=600` the relay downloads the MP3, decodes
its first `seconds` (1–900, default 600) and answers with one finished WAV file
(16 kHz mono, about 19 MB for ten minutes) with an explicit `Content-Length`. JustAI
tries every configured relay and sends the WAV to Pyannote itself, so Pyannote
needs no access to the CDN and `pyannote.allowedMediaOrigins` stays as it is. A URL
outside every prefix answers 404, and JustAI then lets Pyannote download it directly.

- Only URLs below a configured prefix are fetched: HTTPS on port 443, no
  credentials, query, fragment or `..` segments, and no redirects. Prefixes must
  end in `/`; at most four.
- Two media at a time; a third request gets `503` with `Retry-After: 30`. The
  import retries such a speech on its next run.
- A media response may take a few minutes (download, decoding, ten minutes of
  audio through your proxy); the relay extends its write timeout for it.
- The speech list itself (`webtv.bundestag.de`) is still read by the backend.
- Media alone is enough: with `RELAY_MEDIA` and no sources file, the relay serves
  no live sources.
- Metric: `relay_media_failures_total`; requests count as endpoint `media`.

### Build the image yourself

Only needed for unreleased changes or air-gapped hosts. From the repository root:

```sh
docker build -f services/backend/Dockerfile --target stream-relay -t justai-stream-relay services/backend
RELAY_IMAGE=justai-stream-relay docker compose up -d
```

## Install the relay with direct HTTPS

From this directory on the relay host:

1. Copy `sources.example.json` to `sources.json` and configure the approved sources
   (1–8 IDs, each consisting of 1–64 letters, digits, underscores or hyphens).
2. Provision a TLS certificate for the relay DNS name at `tls.crt` and its private
   key at `secrets/tls_key`. Include intermediate certificates. The backend must
   trust the issuing CA; certificate verification cannot be disabled by this feature.
3. Generate a random token locally, for example:

   ```sh
   mkdir -p secrets
   chmod 700 secrets
   openssl rand -hex 32 > secrets/relay_token
   ```

   Make secrets readable by container UID 1001 (on Linux, for example, set the
   secret files to owner `1001:1001` and mode `0400`), restrict host access, and keep the
   directory accessible only to the operator. With Docker Compose file-backed
   secrets the host file's permissions matter; Compose does not reliably remap
   their UID or mode. Never commit tokens, source configuration or private keys.
4. Set `RELAY_BIND_ADDRESS` to the intended host interface in `.env`. Restrict
   incoming TCP 8443 at the host/network firewall to the application's egress IP
   (or corporate proxy egress IP). Docker publishing rules must also enforce this
   restriction; a host firewall rule that Docker bypasses is insufficient.
5. Run `docker compose up -d` (pulls the official image; see the quick start for
   pinning a version or building locally).

Update by pulling a newer image (`docker compose pull && docker compose up -d`) to
pick up security fixes.

The container runs without root, Linux capabilities or a writable root filesystem,
with memory, CPU, process and file-descriptor limits. The public endpoint must use
TLS and bearer authentication is mandatory in both listener modes. For a wider exposed network, additionally use your ingress's request
rate and connection limits; this small service is not a volumetric DDoS defense.

## Use your own ingress / load balancer for TLS

The relay supports explicit `--http` mode for this topology:

```text
JustAI backend --HTTPS--> ingress / load balancer --HTTP--> relay:8080
```

In this mode no certificate or private key is mounted into the relay. The ingress
owns certificate issuance and renewal. Bearer authentication and all source/address
restrictions remain enabled. HTTPS remains the default listener mode; missing or
invalid certificates never cause an automatic fallback to HTTP.

For an ingress running directly on the same host, configure `sources.json` and
`secrets/relay_token` as above, then use this **alternative standalone Compose file**:

```sh
docker compose -f compose.ingress.yaml up -d
```

It binds HTTP to `127.0.0.1:8080` only (override the host port with
`RELAY_HTTP_PORT` if necessary). Do not combine it with `compose.yaml` using `-f`:
that file is a separate direct-HTTPS deployment and would retain TLS mounts/ports.
Stop any existing direct-HTTPS deployment before switching modes.

Configure your ingress to proxy `https://relay.example.org` to
`http://127.0.0.1:8080`, preserve the request path/query and `Authorization` header,
and disable caching. Restrict the public endpoint to the application/corporate
proxy's egress addresses where possible. Reject or redirect public HTTP to HTTPS
at the ingress; the relay does not enforce the external scheme using forwarded
headers. Apply request rate and connection limits at your ingress.

For a containerized ingress or OpenShip deployment, set the relay's container
command to `--http --listen :8080`, connect ingress and relay through a private
container network, and route to the relay's internal HTTP port 8080. Omit host port
publication entirely. Mount only the source configuration and token; neither
`tls.crt` nor `tls_key` is needed. Keep a single relay replica because audio segment
buffers are local to the process. OpenShip-specific routing and mounts must be
configured in your deployment; this repository does not install them automatically.

The HTTP hop carries the bearer token and audio in plaintext. Keep it on a trusted,
isolated host/container network with access limited to the ingress. For hops across
untrusted networks, retain HTTPS on the relay and use ingress re-encryption instead.

The JustAI backend still uses `JUSTAI_STREAM_RELAY_URL=https://relay.example.org`
and source URLs such as `https://relay.example.org/v1/sources/bundestag`.
The backend client continues to require HTTPS and certificate validation.

Listener options:

| Option | Behavior |
| --- | --- |
| Default | HTTPS on `:8443`, certificate and key required |
| `--http` | HTTP on `:8080`, certificates not loaded |
| `--listen <address>` | Override the bind address/port for the selected mode |

## Connect JustAI

Set on the **backend**, then restart it:

```text
JUSTAI_STREAM_RELAY_URL=https://relay.example.org:8443
JUSTAI_STREAM_RELAY_TOKEN_FILE=/run/secrets/stream_relay_token
```

For Helm deployments, set `backend.streamRelay.url` and
`secrets.refs.streamRelayToken.name` / `key`; the chart mounts the token and sets
both environment variables in backend and monolith mode. See the
[Helm relay configuration](../../charts/justai/README.md#external-livestream-relay).

The origin must use HTTPS, with no path, credentials or query. Mount a protected
copy of the same token file into the backend container. `backend.compose.yaml`
provides an optional Compose override; from `deploy/compose`, for example:

```sh
docker compose -f compose.yaml -f ../stream-relay/backend.compose.yaml up -d backend
```

Set `JUSTAI_STREAM_RELAY_URL` and the absolute `JUSTAI_STREAM_RELAY_TOKEN_PATH` in
that deployment's environment. Existing `HTTPS_PROXY` / `NO_PROXY` settings apply
to relay requests. Allowlist the relay host and port in the corporate proxy. The
backend is allowed to reach this **exact configured origin**, including when it
is on a private network; no global private-target permission is necessary.

With a relay configured, JustAI's livestream dialogs show a **Stream relay sources**
picker listing every source the relay offers (from the authenticated `GET /v1/sources`,
which returns only IDs, display names and a `live`/`idle`/`offline` status, never upstream
URLs). The picker marks each source with that status. Choosing one fills in
the link, so users do not need to know it. In `sources.json`, add display names with
`"names": {"bundestag": "Bundestag plenary audio"}`. You can also enter the link manually:

```text
https://relay.example.org:8443/v1/sources/bundestag
```

The application validates the authenticated manifest, stores this URL encrypted
like other stream URLs, and polls completed audio files. The token stays on the
backend and is never sent to the browser or stored in the source URL. Relay errors
use generic messages to avoid exposing credentials. Missing token configuration,
invalid certificates and redirects fail closed.

### Several relays

The backend can use up to eight relays, each with its own token, for separate trust groups.
In `config.yaml`:

```yaml
stream_relays:
  - {name: "Berlin", url: "https://relay-berlin.example.org", token_file: "/run/secrets/relay_berlin_token"}
  - {name: "Bonn",   url: "https://relay-bonn.example.org",   token_file: "/run/secrets/relay_bonn_token"}
```

Containers can use the environment instead (entries are added to the YAML ones; tokens are
always read from files):

```text
JUSTAI_STREAM_RELAYS=Berlin=https://relay-berlin.example.org|/run/secrets/relay_berlin_token,Bonn=https://relay-bonn.example.org|/run/secrets/relay_bonn_token
```

For Helm use `backend.streamRelays` (see the chart README). `stream_relay` (single entry,
overridable by `JUSTAI_STREAM_RELAY_*`) still works and is listed first. The picker lists every relay's sources (prefixed with the relay name when
there are several) and notes any relay it could not reach.

Platform admins can also add relays in the frontend under **Platform admin → Services**
with their address and token; the token is stored encrypted with the backend's
encryption key. Those come after the configured relays and count towards the same
limit of eight. A relay whose host is already in the configuration is ignored, so the
configuration always wins. Changes apply at once on the replica that saved them and
within a minute on the others.

## Operation and security boundaries

- Sources are shared across authorized backend users of this deployment. A token
  permits reading **all configured sources**; use separate relay instances/tokens
  for different trust groups. Ordinary session permissions still apply in JustAI.
- All configured sources are captured continuously while the relay runs, even if
  no transcription is active. The in-memory ring keeps only the most recent
  twelve segments (60 seconds, about 1.9 MB per source); nothing is written to disk.
- Outbound connections resolve and validate all DNS answers and dial a checked IP,
  rejecting loopback, private, link-local, metadata and special-purpose addresses.
  Only HTTPS port 443 is supported upstream. Redirects and outbound environment
  proxies are disabled. Add outbound network ACLs as a second layer.
- FFmpeg receives MP3 bytes through stdin with only the `pipe` protocol enabled.
  It cannot follow media URLs, playlists or file references. Audio decode still
  processes untrusted media; keep FFmpeg current and retain container isolation.
- Tokens grant read-only access: there is no API for adding sources, arbitrary
  forwarding, CONNECT tunneling, command execution or file access.
- The client rejects malformed/truncated/oversized audio, redirects, expired ring
  positions and relay epoch changes. On gaps/restarts the existing live worker
  reconnects at the newest segment; this is live capture, not durable replay.
  A reconnect can skip or repeat audio near its boundary. For gap-free archival
  requirements use a durable recording pipeline instead.
- Upstream failures are retried every three seconds. A manifest can exist before
  audio arrives; if no new audio arrives for 30 seconds the backend reconnects.
  Source and scheduled session status continue to use the existing application UI.
- Rotate the token by replacing both protected copies and restarting the relay
  and backend. Existing sessions must reconnect. No overlap-key rotation is provided.
- Certificate issuance/renewal, token distribution and network firewall rules are
  deployment responsibilities. Direct HTTPS mode refuses to start without usable TLS
  key/certificate files; both modes require a token of at least 32 characters.

## Verify

With the deployment's CA trusted, use a diagnostic client that reads the bearer
token from a protected file/header configuration (avoid tokens in command arguments
or shell history). The authenticated manifest at `/v1/sources/bundestag` returns an
epoch and oldest/latest sequence; `latest` should increase about every five seconds.
`/v1/sources/bundestag/segments/<sequence>?epoch=<epoch>` must return HTTP 200 with
`Content-Length: 160044`. Requests without authentication must return HTTP 401.
Finally run a transcription through the corporate proxy and check that recording,
pause/resume, stop and reconnect behave correctly under the actual proxy policy.

## Metrics and logs

**Logs** are JSON lines on stdout (`docker compose logs relay`). Each request logs
`request_id`, `remote`, `source`, `endpoint`, `status`, `bytes` and `duration`;
upstream drops log `upstream session ended` with a `reason`
(`eof`, `rejected`, `idle_timeout`, `error`), duration and segment count. Tokens,
query strings (epoch) and upstream URLs/error text are never logged. `remote` is the
TCP peer, so behind an ingress it is the ingress address. The JustAI backend sends an
`X-Request-ID` header that the relay echoes and logs, to correlate both sides.

**Health check:** `GET /healthz` (also `HEAD`) needs no token and returns `200 ok`
whenever the process is serving. It reveals nothing else (no sources, versions or
upstream state) and does not count toward the failed-auth throttle. Successful probes
are logged at debug level only, so frequent monitoring does not flood the logs.
Use it for Uptime Kuma ("HTTP(s)" monitor, expected status `200`), Docker or load
balancer health checks. It proves the relay is reachable, not that audio is flowing;
for that, add a keyword monitor on the authenticated `/metrics` endpoint that looks for
`relay_upstream_up{source="<id>"} 1`.

**Metrics** are exposed at `GET /metrics` in Prometheus text format, on the same
listener and **protected by the same bearer token**. Example scrape config:

```yaml
scrape_configs:
  - job_name: justai-stream-relay
    scheme: https
    authorization: {credentials_file: /etc/prometheus/relay_token}
    static_configs: [{targets: ["relay.example.org:8443"]}]
```

| Metric | Meaning |
| --- | --- |
| `relay_http_requests_total{source,endpoint,code}` | Requests; `source="none"` for auth failures and unknown sources |
| `relay_http_request_duration_seconds{endpoint}` | Latency histogram |
| `relay_http_inflight_requests` | In-flight requests (503 `busy` above 32) |
| `relay_upstream_up{source}` | 1 while audio is flowing (exported for every source from startup) |
| `relay_upstream_wanted{source}` | 1 while the relay should capture: always without on-demand, otherwise while JustAI requests the source |
| `relay_upstream_segments_total{source}` | Segments produced |
| `relay_upstream_sessions_total{source,reason}` | Upstream sessions ended, by reason: `eof`, `rejected`, `stale` / `restarted` (HLS), `idle_timeout`, `idle_stop`, `decoder_crash` (FFmpeg died; update the image), `error` |
| `relay_upstream_last_segment_timestamp_seconds{source}` | Alert on `time() - x > 30` |
| `relay_upstream_latest_sequence{source}` | Latest segment number |
| `relay_segment_seconds` | Length of one segment; segments per second times this is the audio speed (1 is right) |

**Alerts:** [`prometheus/justai-relay.rules.yaml`](prometheus/justai-relay.rules.yaml)
has ready-made rules. Copy it next to your Prometheus configuration, add it to
`rule_files`, and reload Prometheus.

| Alert | Fires when |
| --- | --- |
| `RelayDecoderCrash` | FFmpeg crashed; update the relay image |
| `RelaySourceInterrupted` | A source broke off at least three times in ten minutes |
| `RelayAudioSpeed` | Audio arrives too fast (repeated) or too slowly (missing) |
| `RelayUpstreamStale` | A needed source has had no new audio for more than 30 seconds |
| `RelaySourceDown` | A needed source is offline |

Idle on-demand sources do not trigger them. Also worth an alert of your own: a rising
`code="401"` rate, `code="503"` (busy) and `reason="rejected"` sessions. After changing
the rules, run `promtool test rules justai-relay.rules.test.yaml` in that directory.

### State in JustAI

Platform admins see the state of every source under **Platform admin → Services →
Stream relays**: *Ready*, *Starting*, *On air*, *Unstable* or *No audio*, with the last
audio and the interruptions of the past ten minutes. A source is unstable after three
interruptions in ten minutes, or when its audio runs clearly too fast or too slowly.
A running live transcription then also says that its transcript can have gaps or
repetitions. Relays older than this feature keep working without a state.

### Backend metrics

The JustAI backend's own `/metrics` endpoint adds, per configured relay (label `relay`):
`justai_stream_relay_manifest_errors_total`, `_segment_errors_total`,
`_segments_received_total`, `_reconnects_total`, `_list_errors_total` and
`justai_stream_relay_last_success_timestamp_seconds`. Alert on a rising error or
reconnect rate, or `time() - …last_success_timestamp_seconds > 60` while sessions run.

## Abuse protection

- **Failed-auth throttle:** after 20 failed attempts per minute from one address,
  further failures get `429` for a minute and stop being logged individually
  (counted in `relay_http_requests_total{code="429"}`; one warning marks the start).
  A **valid token is never throttled**, so a bot behind the same ingress address
  cannot lock out the real backend.
- **Connection limits:** the relay closes connections beyond `--max-conns`
  (default 128, keep it below the 256 file-descriptor limit) and beyond
  `--max-conns-per-ip` (default 16 for direct HTTPS; off with `--http`, where every
  peer is your ingress). Shed connections show up as
  `relay_connections_rejected_total{reason="total|per_ip"}`.
- **Log rotation:** both compose files cap container logs at 3 × 10 MB.
- **Token rotation without downtime:** `secrets/relay_token` may contain up to four
  tokens, one per line. Add the new token as a second line and restart the relay,
  switch the backend to the new token, then remove the old line and restart again.

These limits reduce, but do not replace, restricting TCP 8443 to the application's
egress IP at the firewall.

## Grafana dashboard

`grafana/justai-relay.dashboard.json` is a ready-made dashboard for the metrics above
(tested with Grafana 13.3 and Prometheus; it works with Alloy remote-writing the relay
metrics to Prometheus). Import it via **Dashboards → New → Import**, or provision it
from a folder. It uses a datasource variable, so no UID needs editing.

- **Overview:** sources streaming, uptime, requests/s, 5xx ratio, failed auth/s,
  shed connections and an in-flight gauge (max 32).
- **Upstream sources:** state timeline, time since last segment (bar gauge),
  segment-freshness status history, segments per minute, audio speed (1.0 is right),
  interruptions in the last ten minutes, session endings by reason and a per-source
  table.
- **Traffic:** requests by status code and by source/endpoint, a request-duration
  heatmap plus p50/p95/p99, egress bandwidth and in-flight requests.
- **Abuse and limits:** failed authentication (401/429) and shed connections.
- **Variables and annotations:** `job`, `instance` and `source` (multi, All);
  annotations mark relay restarts and sources going down. The shared crosshair is on.

The file uses the classic dashboard JSON (schema 41), which every current Grafana
imports. It is not the new v2 schema (`v2beta1`), which is still in preview and cannot
be rolled back once a dashboard is saved in it; Grafana can convert this dashboard
itself if you enable Dynamic Dashboards.
