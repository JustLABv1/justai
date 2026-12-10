# JustAI

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="services/frontend/public/images/logos/justai-logo-horizontal-dark.svg" />
    <img src="services/frontend/public/images/logos/justai-logo-horizontal.svg" alt="JustAI" width="320" />
  </picture>
</p>

JustAI is the JustLAB workspace for routing chat, transcription, retrieval, and MCP tools through one local-first surface.

## Documentation

The user handbook is part of the app: open **Help** in the left bar (`/help`).
It is available in German and English and shows sections by role – users,
workspace owners and platform admins – including the Bundestag module. Articles
are Markdown files in
[`services/frontend/public/help-content`](services/frontend/public/help-content),
registered in
[`services/frontend/lib/help-articles.ts`](services/frontend/lib/help-articles.ts).
Installation and operations guides for administrators are in
[`docs/guide`](docs/guide/README.md), internals for developers in
[`docs/development`](docs/README.md#development--internals-and-maintenance).

## First-run setup

On a new installation, the sign-in page asks for the first administrator account.
After registration, `/setup` guides the administrator through naming the workspace,
adding optional OIDC identity providers, connecting and testing a global AI endpoint,
and reviewing the configuration. OIDC and AI can also be configured later in
Platform admin. Keep the local administrator account available for recovery.

New accounts receive a shorter introduction with their workspace, display name,
and available chat models. Progress is saved on the server and resumed after signing
in again. Existing installations and users are marked complete by migration
`061_onboarding.sql`, so upgrading does not interrupt their work.

## Local development

1. Start PostgreSQL with pgvector:

   ```bash
   docker compose -f docker-compose.dev.yml up -d justai-postgres
   ```

   To enable speaker separation for video transcription, start the optional
   local pyannote service as well. Accept the Hugging Face conditions for
   `pyannote/segmentation-3.0` and `pyannote/speaker-diarization-3.1` first:

   ```bash
   export HF_TOKEN=hf_...
   docker compose -f docker-compose.dev.yml --profile pyannote up -d --build justai-pyannote
   curl http://localhost:8001/healthz
   ```

   On macOS with Podman, allocate at least 8 GB to the Podman machine before
   processing long videos. A 2 GB machine can terminate the service with exit
   code `137` while pyannote is diarizing.

   Because the development backend runs directly on the host, configure the
   JustAI Pyannote endpoint with base URL `http://localhost:8001`. The
   container's internal name (`http://justai-pyannote:8000`) is only for a
   backend running inside the same Compose network.

   If S3/MinIO runs on the host at `http://localhost:9000`, keep that as the
   browser-facing `s3_endpoint` and set
   `s3_processing_endpoint: "http://host.containers.internal:9000"` for
   Podman. This gives pyannote a host-reachable signed URL without breaking
   browser uploads.

2. Start the backend:

   ```bash
   cd services/backend
   cp config.example.yaml config.yaml
   go run . --config ./config.yaml
   ```

   The backend also accepts the short form `go run . -c ./config.yaml`.
   YAML values are loaded first; non-empty `JUSTAI_*` environment variables override them.

3. Start the frontend in another terminal:

   ```bash
   cd services/frontend
   pnpm install
   pnpm dev
   ```

Open [http://localhost:3000](http://localhost:3000). The production UI talks to the backend for authentication, persistence, retrieval, MCP, and transcription; it does not report successful work when the backend is unavailable.

## Container deployment

The repository provides separate backend/frontend images and a combined image.
The Docker Compose installation is in [`deploy/compose`](deploy/compose) and
the Kubernetes chart is in [`charts/justai`](charts/justai). Published frontend
images use same-origin `/api/v1` requests, so route the browser through the
provided nginx/Ingress and keep the backend and frontend on one public origin.

For a Compose installation:

```bash
cd deploy/compose
cp .env.example .env
# Set the database, JWT, encryption, public-origin, and OIDC values in .env.
docker compose up -d
```

The default Compose stack is minimal (database, backend, frontend, nginx).
Pyannote diarization and the code runner are opt-in overlays; see
[`deploy/compose/README.md`](deploy/compose/README.md). For
[OpenShip](https://github.com/oblien/openship), use
[`deploy/openship`](deploy/openship).

For Kubernetes, provide a Secret containing `database-url`, `jwt-secret`, and
`encryption-key`, then install `charts/justai`. Set
`postgresql.enabled=true` only when using the bundled pgvector database.

### Scaling on Kubernetes

The frontend holds no state; raise `frontend.replicaCount` or enable
`frontend.autoscaling`. The backend runs with several replicas as well:

- Transcription media must be shared. Use
  `config.transcription.storageDriver=s3`, or local storage on an uploads volume
  with `uploads.persistence.accessModes: [ReadWriteMany]`. The chart refuses a
  multi-replica backend on an `emptyDir` or `ReadWriteOnce` volume.
- Keep cookie-based session affinity on the ingress (the chart's ingress-nginx
  defaults do this). A browser's capture stream, SSE resume tokens and backup
  uploads stay on the replica that started them.
- Background jobs claim work in PostgreSQL, each live stream source is captured
  by exactly one replica under a renewable lease, and live transcription events
  reach viewers on every replica via PostgreSQL `LISTEN/NOTIFY`. No additional
  message broker is needed.

```yaml
backend:
  autoscaling: { enabled: true, minReplicas: 2, maxReplicas: 4 }
  podDisruptionBudget: { enabled: true }
frontend:
  autoscaling: { enabled: true, minReplicas: 2, maxReplicas: 4 }
  podDisruptionBudget: { enabled: true }
config:
  transcription:
    storageDriver: s3
```

Each backend replica opens up to 12 database connections plus one listener
connection; size PostgreSQL's `max_connections` for the maximum replica count.

## Product boundaries

- Provider keys and MCP credentials are encrypted and stay in the Go backend.
- Chat, voice, and transcription stream server events over resumable SSE. Voice and transcription send sequenced controls and numbered, retry-safe audio batches through HTTP uploads protected by separate short-lived upload tokens. Current clients send `X-Audio-Batch-Sequence`; the server accepts each numbered batch once per stream and bounds queued audio for backpressure. Unnumbered uploads from older clients remain accepted during rollout.
- Live transcription accepts browser microphone/tab audio, encrypted HLS/HTTP/RTMP-style sources with FFmpeg reconnects, and scoped meeting-bot ingress tokens. Browser tab capture is the supported path for YouTube or TV livestream audio; platform-specific Zoom, Google Meet, and Teams adapters remain separately deployed because they require third-party credentials and consent. A headless browser bot for meetings that guests join in a browser (built for the Cisco Meeting Server web app) lives in `services/meeting-bot`.
- Video uploads can optionally read printed speaker name captions automatically after speaker separation with a vision endpoint, retain reviewable image evidence, and apply consistent matches to diarized labels. See [speaker video captions](docs/development/speaker-video-captions.md) for setup, limits, and deployment.
- Platform administrators can download a complete instance backup and restore it from **Platform admin → Backup**. See [backup and restore](docs/guide/backup-restore.md).
- RAG sources are scoped to an organization or user. URL ingestion blocks private and loopback targets by default.
- MCP uses outbound remote HTTP transports only. Tool names are allowlisted, tool calls require explicit approval by default, and only explicitly annotated read-only/non-destructive calls on trusted servers can run automatically. OAuth uses a backend-generated PKCE flow.
- MCP servers can be marked “Available automatically.” Chat and voice then rank the cached catalog against the current request and expose at most eight relevant tools without attaching the server to the conversation. Automatically surfaced calls always require explicit approval.
- The RAG worker stores chunks in PostgreSQL with full-text retrieval and optional provider-dimension embeddings; unavailable embeddings are reported as an explicit lexical-only state.
- **ChatGPT plan (optional, off by default).** A platform administrator turns it on under **Administration → Platform controls → Optional modules → ChatGPT plan**. People can then add a personal **ChatGPT plan** endpoint and sign in with their own ChatGPT account ([Sign in with ChatGPT](https://developers.openai.com/siwc)) instead of using an API key; usage counts toward their plan's limits. OpenAI only redirects to `http://127.0.0.1:1455/auth/callback` on the computer running the browser, so after approving, the person pastes that address back into JustAI, which finishes the sign-in on the server. A sign-in record created by another tool can be imported instead. The backend stores the record encrypted, refreshes the hourly access token itself (serialized across replicas), and always sends it to `https://api.openai.com/v1` only. These endpoints support chat, images, and tool calling (for example Home Assistant through its MCP server); transcription, speech, and embeddings need another endpoint. Turning the module off stops every ChatGPT endpoint without deleting it; each endpoint can also be disabled on its own. OpenAI does not tell apps how much of a plan is left, so each ChatGPT endpoint shows the tokens JustAI itself used (today, 7 and 30 days) and a **Limit reached** marker when OpenAI refuses a request with `subscription_sharing_usage_limit_exceeded`; the marker clears after the next request that goes through.

## Agent file outputs

Workflow nodes have an **Output format** setting: PDF, Markdown, plain text,
JSON, CSV, or HTML. The selected format creates a run artifact from the node's
final response. JSON and CSV must be valid raw data, without Markdown fences.
With a tool-capable model, native agents can also use `justai_create_file` to
create multiple files when requested in their instructions. Remote A2A file
artifacts continue to appear in the same run file list.

In run details, **Output files** offers authenticated downloads and **Save to
knowledge** with a destination-folder picker. Saving uses the existing knowledge
upload permissions and text-extraction pipeline. Personal storage is the default;
workspace folders require the existing organization upload permissions. Remote
URL references are downloadable references, not automatically fetched files.

Migration `047_knowledge_original_files.sql` retains original bytes for new
knowledge uploads, alongside the extracted text. Restart the updated backend to
apply it automatically. **Download original** in knowledge storage retrieves these
bytes; uploads created before this migration may only have extracted text.
Generated content is limited to 512 KiB per file, generated artifacts to 8 MiB,
and native tool output to 16 files / 8 MiB total per node execution.

## License

Copyright © 2026 Justin Neubert (JustLAB).

JustAI is free and open-source software licensed under the
[GNU Affero General Public License v3.0 only](LICENSE) (`AGPL-3.0-only`). If you
modify JustAI and distribute it, or make the modified software available to
users over a network, you must make the corresponding source code available
under the same license. See the `LICENSE` file for the complete terms.

Organisations that cannot use the AGPL can obtain JustAI under commercial terms,
and JustLAB offers hosting, setup and support; see
[justlab.app](https://justlab.app). Contributions are welcome; please read
[CONTRIBUTING.md](CONTRIBUTING.md) first.
