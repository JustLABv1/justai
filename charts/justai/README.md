# JustAI Helm chart

The chart supports two modes:

- `microservices` (default): separate backend and frontend images.
- `monolith`: the combined image built by the root `Dockerfile`.

The default ingress annotations enable cookie affinity for resumable SSE voice
and transcription sessions. Keep equivalent session affinity when using a
non-nginx ingress controller or more than one backend replica; the SSE request
and its HTTP audio/control uploads must reach the same backend instance.

The default chart expects an existing Kubernetes Secret. It must contain these
keys (or configure `secrets.refs` to use different names/keys):

```text
database-url
jwt-secret
encryption-key
```

When `postgresql.enabled=true`, it also needs `postgresql-password`. For a
quick private test deployment, `secrets.create=true` can create the Secret
from `secrets.data.*` values. Do not commit those values.

Example using an existing Secret:

```bash
helm upgrade --install justai ./charts/justai \
  --set secrets.existingSecret=justai-secrets \
  --set ingress.hosts[0].host=justai.example.com \
  --set ingress.tls[0].hosts[0]=justai.example.com \
  --set ingress.tls[0].secretName=justai-tls \
  --set uploads.persistence.enabled=true
```

On a new installation, the sign-in page asks for a setup code before it
creates the first platform admin. Every backend pod prints one to its log while
no user exists; any of them works:

```bash
kubectl -n justai logs -l app.kubernetes.io/instance=justai --all-containers --tail=-1 | grep setup_code
```

The Secret's `database-url` should point to a pgvector-capable PostgreSQL
database. To run the bundled pgvector instance instead, set
`postgresql.enabled=true` and provide the password through the configured
Secret key.

The default frontend images are built for same-origin `/api/v1` requests. Keep
Ingress enabled unless you build the frontend image with an explicit
`NEXT_PUBLIC_API_URL` using `services/frontend/Dockerfile`.

The chart defaults to Kubernetes Pod Security Standards `restricted`: app and
PostgreSQL containers disable privilege escalation, drop all Linux capabilities,
use the runtime-default seccomp profile, and run without a privileged data
directory init container. PostgreSQL volume ownership is handled with `fsGroup`
(`999`) instead.

The default OIDC callback (used when a provider has no override) is the first Ingress host:

```text
https://justai.example.com/api/v1/auth/oidc/callback
```

Override `config.oidc.redirectUrl` for the deployment-wide fallback, or set a
different redirect URL on each provider in the platform admin UI.

## Backend egress proxy

Configure the backend independently of `pyannote.proxy`. These settings also
apply to the backend process in monolith mode:

```yaml
backend:
  proxy:
    http: http://proxy.example:8080
    https: http://proxy.example:8080
    noProxy:
      - localhost
      - .svc
      - .cluster.local
      - s3.example.internal
```

They set `HTTP_PROXY`, `HTTPS_PROXY`, and `NO_PROXY` for backend HTTP clients,
including the livestream resolver, provider APIs, MCP/OAuth, and S3. Livestream
and video FFmpeg jobs select the proxy for the source URL's scheme and map it
to FFmpeg's `http_proxy`. Media capture requires an `http://` proxy URL, also
for HTTPS sources (which use CONNECT). RTMP sources are not HTTP-proxied.

For authenticated proxies, reference an existing Secret instead of putting
credentials in values:

```yaml
secrets:
  refs:
    backendHttpProxy:
      name: egress-proxy
      key: http-proxy
    backendHttpsProxy:
      name: egress-proxy
      key: https-proxy
    backendNoProxy:
      name: egress-proxy
      key: no-proxy
```

The same Secret used by Pyannote can be referenced here. Inline
`backend.proxy.*` values take precedence over these references. Managed Secrets
and Vault support `secrets.data.backendHttpProxy`, `backendHttpsProxy`, and
`backendNoProxy`. Standard environment variables can also be supplied through
`backend.env`/`envFrom` or `monolith.env`/`envFrom`, or set directly outside Helm.
Restart the backend after changing its environment.

With a proxy selected, guarded HTTP clients let the proxy resolve destination
hostnames; the backend does not need external DNS access. URL, redirect, private
IP literal, and recognizable local-hostname checks remain active. The proxy
must enforce resolved-address access rules, including blocking public names
that resolve to private addresses. An operator-configured proxy may itself be
private. Direct requests, including `NO_PROXY` matches and RTMP sources, retain
local DNS and connection-time address checks. Internal provider endpoints still
require the existing private-target permission. Configure Pyannote's proxy
separately, and include internal services in `NO_PROXY` as appropriate.

The chart sets uppercase proxy environment variables, which the backend reads.
Tools such as `wget` may require lowercase variables. To check HTTPS access
without writing into the container's read-only application directory:

```sh
https_proxy="$HTTPS_PROXY" http_proxy="$HTTP_PROXY" no_proxy="$NO_PROXY" \
  wget -O /dev/null https://www.bundestag.de/mediathek/live
```

## External livestream relay

Configure the relay connection for the backend, including monolith mode:

```yaml
backend:
  streamRelay:
    url: https://relay.example.org
secrets:
  refs:
    streamRelayToken:
      name: justai-stream-relay
      key: stream-relay-token
```

Create the referenced Secret in the application's namespace from a protected copy
of the same token file used on the relay (at least 32 characters):

```sh
kubectl -n justai create secret generic justai-stream-relay \
  --from-file=stream-relay-token=/secure/path/relay_token
```

The chart injects `JUSTAI_STREAM_RELAY_URL` and
`JUSTAI_STREAM_RELAY_TOKEN_FILE` and mounts only the selected Secret key, read-only,
at `/var/run/justai/stream-relay/token`. It mounts the directory without `subPath`
so Kubernetes Secret updates can propagate. No relay token is sent to the frontend
workload. In monolith mode the frontend and backend share a container; its filesystem
is shared. Leave the URL empty to omit the relay environment variables and mount.

### Several relays

Use `backend.streamRelays` for additional relays, each with its own token Secret
(up to eight together with `backend.streamRelay`):

```yaml
backend:
  streamRelays:
    - name: Berlin
      url: https://relay-berlin.example.org
      tokenSecret: {name: justai-relay-berlin, key: stream-relay-token}
    - name: Bonn
      url: https://relay-bonn.example.org
      tokenSecret: {name: justai-relay-bonn}   # key defaults to stream-relay-token
```

The chart sets `JUSTAI_STREAM_RELAYS` (`name=url|token-file`, comma-separated) and
mounts each Secret key read-only at `/var/run/justai/stream-relays/<index>/token`.
These entries are added to the single `streamRelay` relay and any `stream_relays` in
`config.yaml`. Token Secrets must already exist; they are not created by the chart.

The Secret name falls back to `secrets.existingSecret` or the generated/Vault
Secret, consistent with other `secrets.refs`. Vault must supply the selected key.
For private test values, `secrets.create=true` supports
`secrets.data.streamRelayToken`; keep real tokens out of committed values and Helm
command arguments. Restart the backend after rotating tokens to reconnect captures.

The URL must be an **HTTPS origin**, without a path, query, fragment or credentials.
This stays HTTPS when the relay uses `--http` behind your TLS-terminating ingress:
the backend connects to the public ingress, not directly to the HTTP listener.
Use `trustedCA` below for a private issuing CA. Existing `backend.proxy` settings
apply to this connection; set `noProxy` appropriately for internal routing.

Enter `https://relay.example.org/v1/sources/bundestag` in the livestream URL field.
The relay must already have that source configured. This chart configures the
**application's connection to an external relay**; it does not deploy a relay into
the firewall-restricted application cluster. See the
[relay deployment guide](../../deploy/stream-relay/README.md) for OpenShip/Compose
and ingress TLS termination.

## Custom CA for backend connections

When S3, a proxy, or another backend dependency presents a certificate signed
by an internal CA, mount the PEM certificate through `trustedCA`. This shared
setting is used by the backend and, when enabled, Pyannote. The chart mounts
the certificate and sets `SSL_CERT_FILE` for the backend, which is honored by
FFmpeg/FFprobe and the backend's TLS clients.

```bash
kubectl -n justai-dev create secret generic justai-s3-ca \
  --from-file=ca.crt=internal-root-ca.pem
```

```yaml
trustedCA:
  existingSecret: justai-s3-ca
```

Use `existingConfigMap` instead for a ConfigMap. The mounted object must
expose its PEM certificate under the key `ca.crt` (or set `trustedCA.key`).
Redeploy the release after rotating the certificate.

## Optional pyannote diarization

The Helm chart includes the self-hosted pyannote service, disabled by default
because it downloads a gated model and needs substantially more memory than
the core JustAI services. Enable it after accepting the Hugging Face terms for
`pyannote/segmentation-3.0` and `pyannote/speaker-diarization-3.1`:

The chart uses Kubernetes-native `env`/`envFrom` entries for workload
configuration. Secret-backed values are resolved through `secrets.refs`, the
same mechanism used by the backend. The preferred production setup is to put
the model token, optional service token, and proxy credentials in an existing
Secret:

```bash
kubectl create secret generic justai-pyannote-secrets \
  --from-literal=hf-token=hf_... \
  --from-literal=service-token="$(openssl rand -hex 32)" \
  --from-literal=https-proxy=http://proxy.example:8080

helm upgrade --install justai ./charts/justai \
  --set pyannote.enabled=true \
  --set secrets.existingSecret=justai-secrets \
  --set secrets.refs.pyannoteHfToken.name=justai-pyannote-secrets \
  --set secrets.refs.pyannoteServiceToken.name=justai-pyannote-secrets \
  --set secrets.refs.pyannoteHttpsProxy.name=justai-pyannote-secrets \
  --set-string 'pyannote.allowedMediaOrigins={https://s3.example.com}'
```

The Secret keys default to `hf-token`, `service-token`, `http-proxy`,
`https-proxy`, and `no-proxy`; override them under `secrets.refs` when your
Secret uses different names. The Hugging Face and service tokens are both
required; the service refuses to start without the latter, and it must be used
as the credential on the JustAI Pyannote endpoint. `pyannote.allowedMediaOrigins`
must list the exact S3/media scheme, host, and port. Add an origin to
`pyannote.allowPrivateMediaOrigins` only when that exact origin is intentionally
private (for example an in-cluster MinIO service).

For NVIDIA GPU inference, install the NVIDIA drivers and device plugin on the
cluster, then enable the chart's GPU mode:

```bash
helm upgrade --install justai ./charts/justai \
  --set pyannote.enabled=true \
  --set pyannote.gpu.enabled=true \
  --set secrets.existingSecret=justai-secrets \
  --set-string 'pyannote.allowedMediaOrigins={https://s3.example.com}'
```

GPU mode selects the release's `pyannote-gpu-<version>` CUDA image, sets
`PYANNOTE_DEVICE=cuda`, and adds a `nvidia.com/gpu: 1` container limit. For
clusters exposing a different extended resource, set `pyannote.gpu.resourceName`;
set `pyannote.gpu.count` to request more than one device. The CPU image and
behavior remain the default. `pyannote.gpu.imageTag` can select a custom GPU
image tag without changing the CPU image setting.

### Long recordings and memory

GPU mode still needs host RAM for the audio waveform and pipeline intermediates.
The default 8 GiB memory limit is not a guarantee for multi-hour recordings.
For a node with sufficient available memory, a starting override to measure is:

```yaml
pyannote:
  resources:
    requests:
      memory: 8Gi
    limits:
      memory: 16Gi
  segmentationBatchSize: 1
  embeddingBatchSize: 1
  memoryLogIntervalSeconds: 30
```

Measure actual peak usage before choosing a production limit. `OOMKilled`
indicates host/container memory pressure; a CUDA out-of-memory exception needs
separate VRAM investigation. The worker logs RAM/cgroup/CUDA usage at phase
boundaries and periodically during each job. Set `memoryLogIntervalSeconds: 0`
to disable periodic sampling (phase logs remain). Batch sizes accept 1–128;
the interval accepts integer seconds from 0–3600. Increasing batches can improve
throughput but raises per-batch memory requirements.

The worker loads normalized audio in bounded blocks but still holds the final
waveform and runs global speaker clustering for the entire recording. The
backend's `config.transcription.diarizationWindowSeconds` setting does not split
the pyannote video request. Keep temporary storage disk-backed with enough room
for extracted audio and queued downloads; do not change `/tmp` to a RAM-backed
`emptyDir` for long recordings. New settings and decoder improvements require
an updated pyannote image as well as the chart configuration.

For a private test deployment only, `secrets.create=true` can create the
Secret from `secrets.data.pyannoteHfToken`, `secrets.data.pyannoteServiceToken`,
and the proxy data fields. Do not commit those values.

To send model downloads through a proxy without putting credentials in a
values file, use the Secret refs above. For non-sensitive proxy URLs, the
short form is:

```yaml
pyannote:
  proxy:
    http: http://proxy.example:8080
    https: http://proxy.example:8080
    noProxy:
      - localhost
      - .svc
```

These values become the standard `HTTP_PROXY`, `HTTPS_PROXY`, and `NO_PROXY`
environment variables, which are honored by Hugging Face Hub and the
Pyannote runtime. Additional Kubernetes-native entries can be supplied with
`pyannote.env` and `pyannote.envFrom`:

```yaml
pyannote:
  env:
    - name: HF_HUB_DISABLE_TELEMETRY
      value: "1"
  envFrom:
    - secretRef:
        name: pyannote-runtime-env
```

If an HTTPS-inspecting proxy presents certificates signed by an internal CA,
mount that CA from a ConfigMap or Secret. The chart combines it with the
image's system trust bundle, preserving the public CA roots:

```bash
kubectl -n justai-dev create configmap corporate-proxy-ca \
  --from-file=ca.crt=corporate-proxy-root-ca.pem
```

```yaml
trustedCA:
  existingConfigMap: corporate-proxy-ca
  key: ca.crt
```

For a Secret-managed CA, use `existingSecret` instead (not both sources):

```yaml
trustedCA:
  existingSecret: corporate-proxy-ca
  key: ca.crt
```

Do not disable TLS verification or set `SSL_CERT_FILE` manually when using
this option; the chart sets it to the generated combined bundle.

### Offline pyannote models from S3

When cluster egress to Hugging Face is blocked, mirror the accepted model
repositories into S3 and enable `pyannote.modelStore`. The init container
downloads them into an `emptyDir` before the diarizer starts; the diarizer then
runs with `HF_HUB_OFFLINE=1` and receives no Hugging Face token.

The object layout must preserve the three directories produced by
`snapshot_download`:

```text
s3://<bucket>/pyannote/pyannote--speaker-diarization-3.1/...
s3://<bucket>/pyannote/pyannote--segmentation-3.0/...
s3://<bucket>/pyannote/pyannote--wespeaker-voxceleb-resnet34-LM/...
```

Use the existing S3 secret references. The credentials only go to the init
container, not to the running pyannote service:

```yaml
pyannote:
  enabled: true
  modelStore:
    enabled: true
    endpoint: https://s3.example.com
    region: eu-central-1
    bucket: justai-models
    prefix: pyannote
    # Required by many MinIO and other S3-compatible installations.
    forcePathStyle: true

secrets:
  refs:
    s3AccessKey:
      name: justai-s3-credentials
      key: s3-access-key
    s3SecretKey:
      name: justai-s3-credentials
      key: s3-secret-key
```

When `endpoint`, `region`, or `bucket` are omitted, the chart falls back to
the respective `config.transcription.s3ProcessingEndpoint` (then
`s3Endpoint`), `s3Region`, and `s3Bucket` values. The S3 identity must be able
to list the configured prefix and read its objects.

The generated Kubernetes Service is reachable inside the namespace at:

```text
http://<release-name>-justai-pyannote:8000
```

Create a JustAI endpoint using that URL, provider `Pyannote`, model
`pyannote/speaker-diarization-3.1`, and capability `Speaker diarization`.
Override `pyannote.image.repository` and `pyannote.image.tag` when using a
private image registry. The release workflow publishes the default image as a
`pyannote-*` tag alongside the backend and frontend images.

Prerecorded video transcription uses S3-compatible multipart uploads streamed
through the JustAI backend. Set `config.transcription.storageDriver: s3`,
configure the backend-reachable `s3Endpoint`, `s3Region`, and `s3Bucket`, and
put the S3 access and secret keys in the shared Secret reference fields:

```yaml
config:
  transcription:
    storageDriver: s3
    s3Endpoint: https://s3.example.com
    s3ProcessingEndpoint: http://minio.storage.svc.cluster.local:9000
    s3Region: us-east-1
    s3Bucket: justai-transcription

secrets:
  existingSecret: justai-secrets
  refs:
    s3AccessKey:
      name: justai-s3-credentials
      key: s3-access-key
    s3SecretKey:
      name: justai-s3-credentials
      key: s3-secret-key
```

`s3ProcessingEndpoint` is optional and is used for worker-side playback and
processing URLs when workers need a different endpoint from the backend. The
access and secret key values can instead be supplied in a private
values file under `secrets.data.s3AccessKey` and `secrets.data.s3SecretKey`
with `secrets.create=true`. The chart injects them as
`JUSTAI_TRANSCRIPTION_S3_ACCESS_KEY` and
`JUSTAI_TRANSCRIPTION_S3_SECRET_KEY` into the backend (and monolith) only when
S3 storage is enabled.

Video parts are uploaded to the same-origin JustAI backend, which streams each
part into the S3 multipart upload. The bucket therefore does not need browser
CORS rules and `s3Endpoint` only needs to be reachable by the backend. Use
`s3ProcessingEndpoint` when media workers need a different in-cluster address.
Ingresses and reverse proxies must allow request bodies at least as large as
`videoUploadPartBytes` (16 MiB by default) and should permit slow request-body
streaming for clients on constrained connections. Configure their request
timeout to at least ten minutes so it matches the browser's per-part timeout.

## Optional code runner (`run_code` chat tool)

With the code runner enabled the assistant can write and run Python itself,
read the output and continue from the real result (calculations, data analysis,
charts). The program runs in a separate service, never inside the backend, which
holds the database, JWT and encryption secrets. It is disabled by default.

```sh
kubectl create secret generic justai-code-runner \
  --from-literal=code-runner-token="$(openssl rand -hex 32)"

helm upgrade --install justai ./charts/justai \
  --set codeRunner.enabled=true \
  --set secrets.refs.codeRunnerToken.name=justai-code-runner
```

The backend finds the runner automatically (`JUSTAI_CODE_RUNNER_URL` and the
shared token are set in both deployment modes), and the chat offers the tool as
soon as the pods are ready. Python 3.13 with pandas, numpy and matplotlib is
included; a program may run for up to 60 seconds.

What isolates untrusted code, and what the chart enforces:

- **Own Deployment, no Kubernetes credentials.** The pod does not mount a
  service account token and receives no service environment variables.
- **No network at all.** A `NetworkPolicy` lets only the JustAI backend connect
  and defines no egress rules. This needs a CNI that enforces NetworkPolicy
  (Calico, Cilium and similar); on a cluster that does not, the runner is not
  network-isolated, so do not enable it there.
- **Read-only root file system, size-limited scratch volume, fixed CPU and
  memory limits.** Every run also gets its own unprivileged user, a private
  directory and hard process, file and memory limits, and is cleaned up
  afterwards.
- **Optional extra sandbox.** Set `codeRunner.runtimeClassName` (for example
  `gvisor`) when the cluster provides a RuntimeClass. This is strongly
  recommended on shared clusters.

The runner starts as root so it can give each run its own user, with all
capabilities dropped except `CHOWN`, `DAC_OVERRIDE`, `FOWNER`, `SETUID`,
`SETGID` and `KILL`. The Pod Security `baseline` standard allows this, the
`restricted` standard does not, so deploy it in a namespace that enforces
`baseline` (the other JustAI workloads keep their restricted defaults).
`services/code-runner/README.md` describes the isolation model and its limits.
Scale with `codeRunner.replicaCount`, `codeRunner.maxConcurrent` and the
resource limits; a replica rejects work with "busy" when all slots are in use.

## Optional meeting bot

The meeting bot joins browser meetings (built for the Cisco Meeting Server web
app) as a visible guest and forwards what the other participants say to a live
transcription. With it enabled, a meeting-bot source created with **Join the meeting
automatically** makes the bot join; stopping the source or the session makes it
leave. It is disabled by default. Only use it in meetings whose organizer agrees.

```sh
kubectl create secret generic justai-meeting-bot \
  --from-literal=meeting-bot-token="$(openssl rand -hex 32)"

helm upgrade --install justai ./charts/justai \
  --set meetingBot.enabled=true \
  --set secrets.refs.meetingBotToken.name=justai-meeting-bot
```

The backend finds the service automatically (`JUSTAI_MEETING_BOT_URL` and the shared
token are set in both deployment modes), and the bot reaches the backend over its
cluster service. What the chart enforces:

- **One replica, replaced on upgrade.** Running bots live in the service's memory,
  so it never runs twice; an upgrade ends running bots (they leave and finalise the
  transcript first). Capacity comes from `meetingBot.maxBots` and the resource
  limits: each bot is a headless Chromium needing roughly 0.5-1 CPU and 500-800 MiB.
- **No Kubernetes credentials, non-root, read-only root file system,** with a
  size-limited `/tmp` for the browser profile.
- **Network.** A `NetworkPolicy` lets only the JustAI backend connect. The bot may
  reach DNS, the backend and the internet (meetings need HTTPS and WebRTC media over
  UDP), but no private range (`meetingBot.networkPolicy.blockedCidrs`), so a meeting
  link cannot be used to reach cluster or internal services. Allow an on-premise
  meeting server or a proxy with `meetingBot.networkPolicy.extraEgress`. This needs a
  CNI that enforces NetworkPolicy.

`services/meeting-bot/README.md` describes how the bot joins, captures and leaves,
and how to pin the join steps with a selectors file when a meeting's web app needs
it.

## Chart configuration checks

Run `helm lint charts/justai` and each test in `charts/justai/tests` from the
repository root, for example
`ruby charts/justai/tests/stream_relay_test.rb`. The relay checks render both
deployment modes and verify credential mounts, frontend isolation, Secret/Vault
selection, and rejection of invalid configuration. `code_runner_test.rb` verifies
that the runner pod is locked down, that only the backend can reach it and that
it cannot connect anywhere.

## Usage metrics (Prometheus)

`/metrics` (worker health, realtime-stream counters) is served by the backend
and is not routed by the default Ingress. `/metrics/usage` additionally exposes
usage analytics: events by category/outcome, token totals, MCP tool calls by
server/tool/outcome, active users/workspaces, and per-workspace events and
tokens (busiest 100 workspaces; labels `workspace_id` and `workspace`).

It is off by default. Store a token of at least 16 characters in the Secret key
`metrics-token` (`secrets.refs.metricsToken` to change name/key, or
`secrets.data.metricsToken` with `secrets.create=true`) and enable it:

```yaml
metrics:
  usage:
    enabled: true
  serviceMonitor:       # optional, requires the Prometheus Operator CRDs
    enabled: true
    labels:
      release: kube-prometheus-stack
```

Without the Operator, scrape `<release>-backend:<port>/metrics/usage` (or the
monolith service's backend port) with `authorization.credentials` set to the
token. Responses are cached for 30 seconds.
