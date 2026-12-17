# Installation and first-run setup

## Deployment options

JustAI consists of the backend (Go), the frontend (Next.js) and PostgreSQL with
pgvector. Speaker separation (pyannote), the code runner, the stream relay and
the meeting bot are optional.

| Option | Guide |
| --- | --- |
| Docker Compose | [`deploy/compose`](../../deploy/compose/README.md) |
| Kubernetes (Helm) | [`charts/justai`](../../charts/justai/README.md) |
| OpenShip | [`deploy/openship`](../../deploy/openship/README.md) |

Images are published on GHCR, see [container images](../development/container-images.md).

For every option:

- Frontend and backend are served from **one** public origin; the frontend calls
  `/api/v1` on the same origin. Use the bundled nginx or the ingress.
- Set your own long values for `JUSTAI_JWT_SECRET` and `JUSTAI_ENCRYPTION_KEY`.
  The encryption key protects API keys, MCP credentials and stream addresses –
  **back it up**; without it, this data cannot be read after a restore.
- Configuration: the YAML file holds defaults, and non-empty `JUSTAI_*`
  environment variables override them. An annotated template is
  [`services/backend/config.example.yaml`](../../services/backend/config.example.yaml).

### Quick start: Docker Compose

```bash
cd deploy/compose
cp .env.example .env
# Set the database, JWT secret, encryption key, public address and OIDC values
docker compose up -d
```

Enable optional services through `COMPOSE_FILE` in `.env`, for example
`compose.yaml:compose.pyannote.yaml:compose.code-runner.yaml`.

### Scaling on Kubernetes

The frontend is stateless. The backend can run several replicas when

- transcription media is stored on shared storage (`storageDriver: s3` or a
  `ReadWriteMany` volume), and
- cookie-based session affinity is enabled on the ingress.

Background jobs and livestream captures are coordinated through PostgreSQL; no
message broker is needed. Each backend replica opens up to 13 database
connections – size `max_connections` accordingly. Details are in the
[README](../../README.md#scaling-on-kubernetes).

## First-run setup

On a new instance, the sign-in page asks for the first administrator account
and a **setup code**. While no user exists, every backend prints its own code to
its log when it starts (look for `setup_code`); any of them works. Without the
code nobody can create the first account, with a password or through OIDC, so a
freshly deployed instance cannot be taken over by whoever opens it first. The
codes are deleted once the first administrator exists. Restart the backend for a
new code.

```bash
docker compose logs backend | grep setup_code                 # Docker Compose
kubectl -n justai logs -l app.kubernetes.io/instance=justai --all-containers --tail=-1 | grep setup_code  # Helm
```

`/setup` then walks through:

1. **Workspace** – name the first workspace.
2. **Sign-in** – optionally add OIDC providers.
3. **AI models** – connect and test a global AI endpoint.
4. **E-mail** – optionally set up the mail server and send a test message.
5. **Services** – optionally connect the code runner, meeting bot and stream
   relays.
6. **Review** – summary and finish.

OIDC, AI, e-mail and services can also be configured later in the platform
admin; retention, limits and the storage test are under **Platform admin →
Transcription**. Progress is
saved. Keep the local administrator account as an emergency login in case the
identity provider fails.

New users get a short introduction on their first sign-in (workspace, display
name, available chat models).

## Important configuration values

| Value | Meaning |
| --- | --- |
| `public_url` / `JUSTAI_PUBLIC_URL` | The address where people open JustAI; used for links in e-mails and push notifications. |
| `frontend_origins` | Allowed browser origins. |
| `allow_private_targets` | Allows URL fetches (knowledge, MCP) to private/loopback addresses. Default `false`. |
| `code_runner.url` / `.token` | Enables the code execution tool in the chat. Can also be set under Platform admin → Services. |
| `transcription.*` | Storage, workers and limits of transcription, see [Transcription and Bundestag](transcription-and-bundestag.md). |
| `stream_relay`, `stream_relays` | Livestream relays, see the same guide. |
| `smtp.*` | E-mail delivery; alternatively configured in the UI under **Platform admin → E-mail** (in-app help: *Sign-in and e-mail*). |
