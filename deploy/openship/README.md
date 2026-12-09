# JustAI on OpenShip

[OpenShip](https://github.com/oblien/openship) deploys Compose files as-is and
puts its own OpenResty edge (HTTPS via Let's Encrypt) in front. This directory
holds a Compose file shaped for that: the core JustAI stack (PostgreSQL,
backend, frontend) plus one public `edge` service. Pyannote and the code
runner are not included.

`openship.json` in the repository root points OpenShip at
`deploy/openship/compose.yaml`, so connecting the repository is enough to find
it.

## Setup

1. Create a project from this repository on a **self-hosted** OpenShip server.
   OpenShip Cloud does not mount Docker volumes, so the database and uploads
   would not persist there.
2. Set these environment variables in the project (mark the first three as
   secret):

   | Variable | Value |
   | --- | --- |
   | `POSTGRES_PASSWORD` | Random password |
   | `JUSTAI_JWT_SECRET` | Random string, at least 32 characters |
   | `JUSTAI_ENCRYPTION_KEY` | Random string; keep it, it encrypts stored credentials |
   | `PUBLIC_URL` | Public origin without a trailing slash, e.g. `https://ai.example.com` |
   | `JUSTAI_VERSION` | Optional image tag, default `latest` |

   ```bash
   openssl rand -base64 48   # for each secret
   ```

3. In the Services tab, make **`edge`** the only public service, with exposed
   port `80` and the domain from `PUBLIC_URL`. Keep `postgres`, `backend` and
   `frontend` internal.
4. Deploy. The backend restarts until PostgreSQL accepts connections, then
   runs its migrations.

Register `${PUBLIC_URL}/api/v1/auth/oidc/callback` with your OIDC providers and
`${PUBLIC_URL}/api/v1/mcp/oauth/callback` for MCP OAuth.

## Behind Nginx Proxy Manager or another reverse proxy

Only one proxy may terminate TLS. If Nginx Proxy Manager (NPM), Traefik,
Cloudflare or a load balancer sits in front of the OpenShip server:

1. In OpenShip, add the domain with **External ingress & TLS** enabled. OpenShip
   then issues no certificate and does not redirect to HTTPS. Without it,
   OpenShip answers NPM's plain-HTTP request with a `301` to `https://…` and
   fights NPM over the Let's Encrypt challenge, which the browser reports as an
   insecure connection.
2. In NPM, create the proxy host: scheme `http`, the OpenShip server's IP, port
   `80`, **Websockets Support** on (live transcription and streaming need it).
   In the SSL tab request a Let's Encrypt certificate and enable Force SSL.
3. For large uploads, add `client_max_body_size 50m;` under the proxy host's
   Advanced tab.

NPM forwards `Host` and `X-Forwarded-Proto: https`, so OpenShip picks the right
route and JustAI sets its secure cookies.

## Why a separate file

OpenShip reads a subset of Compose (image, build, ports, depends_on,
environment, volumes, command, restart, healthcheck). Compared with
`deploy/compose/compose.yaml`, this file therefore:

- publishes no host ports, because OpenShip's edge owns 80/443;
- avoids bind-mounted files: nginx is built from `deploy/compose/nginx`
  with the routing baked in, and the backend reads everything from
  environment variables (`command` drops `--config`);
- does not rely on `depends_on: condition: service_healthy`; restart policies
  cover start-up order instead;
- always runs in production mode with secure cookies, since OpenShip serves
  HTTPS.

## S3 storage and large uploads

For S3 transcription storage, also set `JUSTAI_TRANSCRIPTION_STORAGE_DRIVER=s3`
and the `JUSTAI_TRANSCRIPTION_S3_*` variables (see
[`deploy/compose/README.md`](../compose/README.md) for bucket CORS). The
bundled nginx accepts request bodies up to 50 MB; if uploads fail with 413,
also check the body-size limit of the OpenShip edge.
