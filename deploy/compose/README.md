# JustAI Docker Compose deployment

The core stack (`compose.yaml`) runs only what JustAI needs: pgvector
PostgreSQL, the backend, the frontend and an nginx edge. The published frontend
images use same-origin `/api/v1` requests, so nginx is the normal entry point
and keeps browser traffic on one origin. All images are pulled from GHCR;
nothing is built locally.

```bash
cp .env.example .env
# Edit .env and set POSTGRES_PASSWORD, JUSTAI_JWT_SECRET,
# JUSTAI_ENCRYPTION_KEY, and the public/OIDC URLs.
docker compose up -d
docker compose ps
# On a new installation: the setup code for the first platform admin
docker compose logs backend | grep setup_code
```

Optional services are overlay files next to `compose.yaml`. Enable them by
listing them in `COMPOSE_FILE` in `.env`, so a plain `docker compose up -d`
always starts the same set:

| File | Adds |
| --- | --- |
| `compose.yaml` | Core stack (always first) |
| `compose.pyannote.yaml` | Self-hosted speaker diarization (`pyannote-diarizer`) |
| `compose.code-runner.yaml` | Sandboxed Python for the `run_code` chat tool |

```bash
# .env
COMPOSE_FILE=compose.yaml:compose.pyannote.yaml:compose.code-runner.yaml
```

Use `;` instead of `:` as the separator on Windows. For platforms that cannot
bind-mount files or own ports 80/443 themselves (OpenShip and similar), use
[`deploy/openship`](../openship) instead.

By default the edge listens on port 80. Set `EDGE_HTTP_PORT` for a different
local port. The backend and frontend ports are also bound to loopback for
debugging, but should not be used as the public entry point with a published
same-origin frontend image.

`JUSTAI_OIDC_REDIRECT_URL` is the default for providers that do not define a
redirect URL in the platform admin UI. Register each provider's effective URL
with that identity provider. For a local
default deployment this is:

```text
http://localhost/api/v1/auth/oidc/callback
```

The backend config file contains only non-secret defaults. Runtime
`JUSTAI_*` environment variables override it. For S3 transcription storage,
set `JUSTAI_TRANSCRIPTION_STORAGE_DRIVER=s3` and the corresponding S3
variables in `.env`. Prerecorded video uploads use browser-to-S3 multipart
uploads, so configure the bucket CORS policy for the public frontend origin,
allow `PUT` and `GET`, allow the `Content-Type` request header, and expose the
`ETag` response header. The configured S3 endpoint must also be reachable by
browsers (an internal Docker hostname is not sufficient). If worker containers
need a different route to the same bucket, set
`JUSTAI_TRANSCRIPTION_S3_PROCESSING_ENDPOINT`; it is used only for signed media
URLs sent to processing services such as pyannote. The backend defaults to a
5 GiB upload limit and a four-hour duration limit; platform admins change them
under **Platform admin → Transcription**. Setting
`JUSTAI_TRANSCRIPTION_VIDEO_UPLOAD_MAX_BYTES` or
`JUSTAI_TRANSCRIPTION_VIDEO_MAX_DURATION_HOURS` pins a limit, and
`JUSTAI_TRANSCRIPTION_VIDEO_UPLOAD_PART_BYTES` sets the upload part size.

## Self-hosted pyannote diarization

Add `compose.pyannote.yaml` to `COMPOSE_FILE` and set at least these values in
`.env`:

```bash
COMPOSE_FILE=compose.yaml:compose.pyannote.yaml
HF_TOKEN=hf_...
PYANNOTE_SERVICE_TOKEN=replace-with-a-long-random-token
PYANNOTE_ALLOWED_MEDIA_ORIGINS=https://s3.example.com
# Optional CUDA image (also uncomment `gpus: all` in compose.pyannote.yaml):
# PYANNOTE_IMAGE_VARIANT=pyannote-gpu
```

Then run `docker compose up -d`.

After it starts, create a Pyannote endpoint in JustAI with:

```text
Provider: Pyannote (self-hosted)
Base URL: http://pyannote-diarizer:8000
Diarization model: pyannote/speaker-diarization-3.1
Capability: Speaker diarization
```

Enter the same mandatory `PYANNOTE_SERVICE_TOKEN` value as the endpoint
credential. The Hugging Face token remains only in the pyannote service. The
backend sends the service a short-lived S3 URL, so the exact S3 origin must be
listed in `PYANNOTE_ALLOWED_MEDIA_ORIGINS` and be reachable from the pyannote
container. If that origin is private (for example MinIO), repeat it in
`PYANNOTE_ALLOW_PRIVATE_MEDIA_ORIGINS`. Redirects stay on the same origin;
when the browser-facing and container-facing routes differ, configure both S3
endpoint variables.

For the development stack, use the root-level file and its service name:

```bash
docker compose -f docker-compose.dev.yml --profile pyannote up -d --build justai-pyannote
```

When the backend also runs in that Compose stack, use
`http://justai-pyannote:8000` as the endpoint URL. If the backend runs directly
on the host, use `http://localhost:8001` instead.

Speaker diarization loads several neural-network stages and needs more memory
than the default 2 GB Podman machine. On macOS, allocate at least 8 GB before
processing long videos:

```bash
podman machine stop
podman machine set --memory 8192
podman machine start
```

## Code execution for chats (`run_code`)

With the code runner enabled, the assistant can run Python itself: it writes a
program, runs it, reads the output (and any chart or file) and continues from the
real result. The chat shows the code, its output, charts and downloadable files.

The runner executes code that a language model wrote, so it is optional and
**off by default**. It runs as its own service from `compose.code-runner.yaml`
with no database access, no network (internal-only Compose network), a
read-only root file system, dropped capabilities and hard CPU, memory, process,
file and time limits. Read `services/code-runner/README.md` for the isolation
model and its limits before enabling it.

```sh
# In .env:
#   COMPOSE_FILE=compose.yaml:compose.code-runner.yaml
#   CODE_RUNNER_TOKEN=<random string of 16 or more characters>
docker compose up -d
```

The overlay also attaches the backend to the internal runner network and sets
`JUSTAI_CODE_RUNNER_URL` for it.

The backend only offers the `run_code` tool when `JUSTAI_CODE_RUNNER_URL` is set.
Python 3.13 with pandas, numpy and matplotlib is included; each program runs for
at most 60 seconds. Removing the overlay from `COMPOSE_FILE` turns the tool off
again.

## Metrics

- `/metrics` exposes worker health and realtime-stream counters (no usage data).
- `/metrics/usage` exposes usage analytics in Prometheus format: events by
  category and outcome, token totals, MCP tool calls by server/tool/outcome,
  active users/workspaces (1d/7d) and totals. It returns 404 until
  `JUSTAI_METRICS_TOKEN` (min. 16 characters) is set and requires
  `Authorization: Bearer <token>`. Results are cached for 30 seconds.

```yaml
scrape_configs:
  - job_name: justai-usage
    metrics_path: /metrics/usage
    authorization: { credentials: "<JUSTAI_METRICS_TOKEN>" }
    static_configs: [{ targets: ["justai.example.com"] }]
```
