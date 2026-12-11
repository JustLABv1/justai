{{/* Expand the chart name. */}}
{{- define "justai.name" -}}
{{- default .Chart.Name .Values.nameOverride | trunc 63 | trimSuffix "-" }}
{{- end }}

{{/* Create a fully qualified app name. */}}
{{- define "justai.fullname" -}}
{{- if .Values.fullnameOverride }}
{{- .Values.fullnameOverride | trunc 63 | trimSuffix "-" }}
{{- else }}
{{- $name := default .Chart.Name .Values.nameOverride }}
{{- if contains $name .Release.Name }}
{{- .Release.Name | trunc 63 | trimSuffix "-" }}
{{- else }}
{{- printf "%s-%s" .Release.Name $name | trunc 63 | trimSuffix "-" }}
{{- end }}
{{- end }}
{{- end }}

{{/* Chart labels. */}}
{{- define "justai.chart" -}}
{{- printf "%s-%s" .Chart.Name .Chart.Version | replace "+" "_" | trunc 63 | trimSuffix "-" }}
{{- end }}

{{- define "justai.labels" -}}
helm.sh/chart: {{ include "justai.chart" . }}
{{ include "justai.selectorLabels" . }}
{{- if .Chart.AppVersion }}
app.kubernetes.io/version: {{ .Chart.AppVersion | quote }}
{{- end }}
app.kubernetes.io/managed-by: {{ .Release.Service }}
{{- end }}

{{- define "justai.selectorLabels" -}}
app.kubernetes.io/name: {{ include "justai.name" . }}
app.kubernetes.io/instance: {{ .Release.Name }}
{{- end }}

{{- define "justai.serviceAccountName" -}}
{{- if .Values.serviceAccount.create }}
{{- default (include "justai.fullname" .) .Values.serviceAccount.name }}
{{- else }}
{{- default "default" .Values.serviceAccount.name }}
{{- end }}
{{- end }}

{{/* Public origin used for same-origin API calls and callback defaults. */}}
{{- define "justai.publicOrigin" -}}
{{- $scheme := "http" -}}
{{- if .Values.ingress.tls }}{{- $scheme = "https" -}}{{- end -}}
{{- $host := "localhost" -}}
{{- if .Values.ingress.hosts }}
{{- $firstHost := index .Values.ingress.hosts 0 -}}
{{- if $firstHost.host }}{{- $host = $firstHost.host -}}{{- end -}}
{{- end -}}
{{- printf "%s://%s" $scheme $host -}}
{{- end }}

{{/*
Every credential the chart can read, with the key it uses in the Secret unless
secrets.refs.<name>.key overrides it.
*/}}
{{- define "justai.secretRefDefaults" -}}
databaseURL: database-url
postgresqlPassword: postgresql-password
jwtSecret: jwt-secret
encryptionKey: encryption-key
pyannoteHfToken: hf-token
pyannoteServiceToken: service-token
streamRelayToken: stream-relay-token
codeRunnerToken: code-runner-token
meetingBotToken: meeting-bot-token
metricsToken: metrics-token
backendHttpProxy: backend-http-proxy
backendHttpsProxy: backend-https-proxy
backendNoProxy: backend-no-proxy
pyannoteHttpProxy: http-proxy
pyannoteHttpsProxy: https-proxy
pyannoteNoProxy: no-proxy
s3AccessKey: s3-access-key
s3SecretKey: s3-secret-key
{{- end }}

{{/* The user's secrets.refs.<name> entry, or an empty dict when it is not set. */}}
{{- define "justai.secretRefEntry" -}}
{{- $refs := .root.Values.secrets.refs | default dict -}}
{{- toYaml (get $refs .ref | default dict) -}}
{{- end }}

{{/* The Secret name explicitly set in secrets.refs.<name>.name, or "". */}}
{{- define "justai.secretRefOverride" -}}
{{- $ref := include "justai.secretRefEntry" . | fromYaml -}}
{{- $ref.name | default "" -}}
{{- end }}

{{/* Resolve a credential Secret name. */}}
{{- define "justai.secretRefName" -}}
{{- $generatedName := printf "%s-secrets" (include "justai.fullname" .root) -}}
{{- include "justai.secretRefOverride" . | default .root.Values.secrets.existingSecret | default $generatedName -}}
{{- end }}

{{/* Resolve and validate a credential Secret key. */}}
{{- define "justai.secretRefKey" -}}
{{- $ref := include "justai.secretRefEntry" . | fromYaml -}}
{{- $defaults := include "justai.secretRefDefaults" . | fromYaml -}}
{{- $key := "" -}}
{{- if hasKey $ref "key" -}}
{{- $key = $ref.key | default "" -}}
{{- else -}}
{{- $key = get $defaults .ref -}}
{{- end -}}
{{- if empty $key }}
{{- fail (printf "secrets.refs.%s.key must not be empty" .ref) }}
{{- end }}
{{- if not (regexMatch "^[A-Za-z0-9._-]+$" $key) }}
{{- fail (printf "secrets.refs.%s.key %q is invalid" .ref $key) }}
{{- end }}
{{- $key -}}
{{- end }}

{{- define "justai.validateSecretRefs" -}}
{{- $root := . -}}
{{- range $refName := list "databaseURL" "postgresqlPassword" "jwtSecret" "encryptionKey" "pyannoteHfToken" "pyannoteServiceToken" "streamRelayToken" "codeRunnerToken" "meetingBotToken" "metricsToken" "backendHttpProxy" "backendHttpsProxy" "backendNoProxy" "pyannoteHttpProxy" "pyannoteHttpsProxy" "pyannoteNoProxy" "s3AccessKey" "s3SecretKey" -}}
{{- $_ := include "justai.secretRefKey" (dict "root" $root "ref" $refName) -}}
{{- end }}
{{- end }}

{{/* Backend egress settings are independent of optional Pyannote settings. */}}
{{- define "justai.backendProxyEnv" -}}
{{- $root := . -}}
{{- range $entry := list (dict "value" .Values.backend.proxy.http "ref" "backendHttpProxy" "env" "HTTP_PROXY") (dict "value" .Values.backend.proxy.https "ref" "backendHttpsProxy" "env" "HTTPS_PROXY") (dict "value" .Values.backend.proxy.noProxy "ref" "backendNoProxy" "env" "NO_PROXY") -}}
{{- $value := $entry.value -}}
{{- if kindIs "slice" $value }}{{- $value = join "," $value -}}{{- end -}}
{{- $data := index $root.Values.secrets.data $entry.ref -}}
{{- $refName := include "justai.secretRefOverride" (dict "root" $root "ref" $entry.ref) -}}
{{- $managed := or $root.Values.secrets.create $root.Values.secrets.vault.enabled $root.Values.secrets.existingSecret -}}
{{- if and $data (not $managed) (not $refName) -}}
{{- fail (printf "secrets.data.%s requires secrets.create=true, secrets.vault.enabled=true, or secrets.refs.%s.name" $entry.ref $entry.ref) -}}
{{- end -}}
{{- if $value }}
- name: {{ $entry.env }}
  value: {{ $value | quote }}
{{- else if or $data $refName }}
- name: {{ $entry.env }}
  valueFrom:
    secretKeyRef:
      name: {{ include "justai.secretRefName" (dict "root" $root "ref" $entry.ref) | quote }}
      key: {{ include "justai.secretRefKey" (dict "root" $root "ref" $entry.ref) | quote }}
{{- end -}}
{{- end -}}
{{- end }}

{{- define "justai.validateManagedSecretRefs" -}}
{{- $root := . -}}
{{- $generatedName := printf "%s-secrets" (include "justai.fullname" $root) -}}
{{- $seen := dict -}}
{{- range $refName := list "databaseURL" "postgresqlPassword" "jwtSecret" "encryptionKey" "pyannoteHfToken" "pyannoteServiceToken" "streamRelayToken" "codeRunnerToken" "meetingBotToken" "metricsToken" "backendHttpProxy" "backendHttpsProxy" "backendNoProxy" "pyannoteHttpProxy" "pyannoteHttpsProxy" "pyannoteNoProxy" "s3AccessKey" "s3SecretKey" -}}
{{- $name := include "justai.secretRefName" (dict "root" $root "ref" $refName) -}}
{{- $key := include "justai.secretRefKey" (dict "root" $root "ref" $refName) -}}
{{- if eq $name $generatedName }}
{{- if hasKey $seen $key }}
{{- fail (printf "secrets.refs.%s.key duplicates key %q already used by %s" $refName $key (index $seen $key)) }}
{{- end }}
{{- $_ := set $seen $key $refName -}}
{{- end }}
{{- end }}
{{- end }}

{{/* Build a database URL for the embedded pgvector service. */}}
{{- define "justai.databaseURL" -}}
{{- $password := .Values.secrets.data.postgresqlPassword | default "" -}}
{{- if .Values.postgresql.enabled -}}
{{- printf "postgres://%s:%s@%s:%d/%s?sslmode=disable" .Values.postgresql.auth.username $password (printf "%s-postgresql" (include "justai.fullname" .)) (.Values.postgresql.service.port | int) .Values.postgresql.auth.database -}}
{{- else -}}
{{- .Values.secrets.data.databaseURL | default "" -}}
{{- end -}}
{{- end }}

{{/* Relay credentials are mounted as a file only in the backend workload. */}}
{{- define "justai.validateStreamRelay" -}}
{{- if .Values.backend.streamRelay.url -}}
{{- if not (regexMatch "^https://[^/?#@[:space:]]+/?$" .Values.backend.streamRelay.url) -}}
{{- fail "backend.streamRelay.url must be an HTTPS origin without path, credentials, query or fragment" -}}
{{- end -}}
{{- $refName := include "justai.secretRefOverride" (dict "root" . "ref" "streamRelayToken") -}}
{{- $data := .Values.secrets.data.streamRelayToken | default "" -}}
{{- $external := or $refName .Values.secrets.existingSecret .Values.secrets.vault.enabled -}}
{{- if and (not $external) (not .Values.secrets.create) -}}
{{- fail "backend.streamRelay.url requires secrets.refs.streamRelayToken.name, secrets.existingSecret, Vault, or secrets.create=true with secrets.data.streamRelayToken" -}}
{{- end -}}
{{- if and (not $external) .Values.secrets.create (lt (len (trim $data)) 32) -}}
{{- fail "secrets.data.streamRelayToken must contain at least 32 characters when creating the relay token Secret" -}}
{{- end -}}
{{- end -}}
{{- end }}

{{- define "justai.streamRelayEnv" -}}
{{- if .Values.backend.streamRelay.url }}
- name: JUSTAI_STREAM_RELAY_URL
  value: {{ .Values.backend.streamRelay.url | quote }}
- name: JUSTAI_STREAM_RELAY_TOKEN_FILE
  value: /var/run/justai/stream-relay/token
{{- end }}
{{- end }}

{{- define "justai.streamRelayMount" -}}
{{- if .Values.backend.streamRelay.url }}
- name: stream-relay-token
  mountPath: /var/run/justai/stream-relay
  readOnly: true
{{- end }}
{{- end }}

{{- define "justai.streamRelayVolume" -}}
{{- if .Values.backend.streamRelay.url }}
- name: stream-relay-token
  secret:
    secretName: {{ include "justai.secretRefName" (dict "root" . "ref" "streamRelayToken") | quote }}
    defaultMode: 0444
    items:
      - key: {{ include "justai.secretRefKey" (dict "root" . "ref" "streamRelayToken") | quote }}
        path: token
{{- end }}
{{- end }}

{{/* Additional relays: one token Secret each, mounted at /var/run/justai/stream-relays/<index>. */}}
{{- define "justai.validateStreamRelays" -}}
{{- $relays := .Values.backend.streamRelays | default list -}}
{{- $total := len $relays -}}
{{- if .Values.backend.streamRelay.url -}}{{- $total = add1 $total -}}{{- end -}}
{{- if gt $total 8 -}}
{{- fail "configure at most 8 stream relays (backend.streamRelay plus backend.streamRelays)" -}}
{{- end -}}
{{- range $i, $r := $relays -}}
{{- if not (regexMatch "^https://[^/?#@[:space:]|,=]+/?$" ($r.url | default "")) -}}
{{- fail (printf "backend.streamRelays[%d].url must be an HTTPS origin without path, credentials, query or fragment" $i) -}}
{{- end -}}
{{- if and $r.name (not (regexMatch "^[^=|,\r\n]{1,80}$" $r.name)) -}}
{{- fail (printf "backend.streamRelays[%d].name must be 1-80 characters without = | or commas" $i) -}}
{{- end -}}
{{- $secret := $r.tokenSecret | default dict -}}
{{- if not (regexMatch "^[a-z0-9]([-a-z0-9.]*[a-z0-9])?$" ($secret.name | default "")) -}}
{{- fail (printf "backend.streamRelays[%d].tokenSecret.name must be a Kubernetes Secret name" $i) -}}
{{- end -}}
{{- if not (regexMatch "^[A-Za-z0-9._-]+$" ($secret.key | default "stream-relay-token")) -}}
{{- fail (printf "backend.streamRelays[%d].tokenSecret.key is invalid" $i) -}}
{{- end -}}
{{- end -}}
{{- end }}

{{- define "justai.streamRelaysEnv" -}}
{{- $entries := list -}}
{{- range $i, $r := .Values.backend.streamRelays | default list -}}
{{- $entries = append $entries (printf "%s=%s|/var/run/justai/stream-relays/%d/token" ($r.name | default "") ($r.url | trimSuffix "/") $i) -}}
{{- end -}}
{{- if $entries }}
- name: JUSTAI_STREAM_RELAYS
  value: {{ join "," $entries | quote }}
{{- end }}
{{- end }}

{{- define "justai.streamRelaysMount" -}}
{{- range $i, $r := .Values.backend.streamRelays | default list }}
- name: stream-relay-{{ $i }}
  mountPath: /var/run/justai/stream-relays/{{ $i }}
  readOnly: true
{{- end }}
{{- end }}

{{- define "justai.streamRelaysVolume" -}}
{{- range $i, $r := .Values.backend.streamRelays | default list }}
- name: stream-relay-{{ $i }}
  secret:
    secretName: {{ $r.tokenSecret.name | quote }}
    defaultMode: 0444
    items:
      - key: {{ $r.tokenSecret.key | default "stream-relay-token" | quote }}
        path: token
{{- end }}
{{- end }}

{{/* The runner and the backend share one token; both read it from the Secret. */}}
{{- define "justai.validateCodeRunner" -}}
{{- if .Values.codeRunner.enabled -}}
{{- $refName := include "justai.secretRefOverride" (dict "root" . "ref" "codeRunnerToken") -}}
{{- $data := .Values.secrets.data.codeRunnerToken | default "" -}}
{{- $external := or $refName .Values.secrets.existingSecret .Values.secrets.vault.enabled -}}
{{- if and (not $external) (not .Values.secrets.create) -}}
{{- fail "codeRunner.enabled requires secrets.refs.codeRunnerToken.name, secrets.existingSecret, Vault, or secrets.create=true with secrets.data.codeRunnerToken" -}}
{{- end -}}
{{- if and (not $external) .Values.secrets.create (lt (len (trim $data)) 32) -}}
{{- fail "secrets.data.codeRunnerToken must contain at least 32 characters when creating the code runner token Secret" -}}
{{- end -}}
{{- if or (lt (int .Values.codeRunner.maxConcurrent) 1) (gt (int .Values.codeRunner.maxConcurrent) 32) -}}
{{- fail "codeRunner.maxConcurrent must be between 1 and 32" -}}
{{- end -}}
{{- end -}}
{{- end }}

{{/* Backend settings that switch the run_code chat tool on. */}}
{{- define "justai.codeRunnerEnv" -}}
{{- if .Values.codeRunner.enabled }}
- name: JUSTAI_CODE_RUNNER_URL
  value: {{ printf "http://%s-code-runner:%d" (include "justai.fullname" .) (.Values.codeRunner.service.port | int) | quote }}
- name: JUSTAI_CODE_RUNNER_TOKEN
  valueFrom:
    secretKeyRef:
      name: {{ include "justai.secretRefName" (dict "root" . "ref" "codeRunnerToken") | quote }}
      key: {{ include "justai.secretRefKey" (dict "root" . "ref" "codeRunnerToken") | quote }}
{{- end }}
{{- end }}

{{/* The meeting-bot service and the backend share one token; both read it from the Secret. */}}
{{- define "justai.validateMeetingBot" -}}
{{- if .Values.meetingBot.enabled -}}
{{- $refName := include "justai.secretRefOverride" (dict "root" . "ref" "meetingBotToken") -}}
{{- $data := .Values.secrets.data.meetingBotToken | default "" -}}
{{- $external := or $refName .Values.secrets.existingSecret .Values.secrets.vault.enabled -}}
{{- if and (not $external) (not .Values.secrets.create) -}}
{{- fail "meetingBot.enabled requires secrets.refs.meetingBotToken.name, secrets.existingSecret, Vault, or secrets.create=true with secrets.data.meetingBotToken" -}}
{{- end -}}
{{- if and (not $external) .Values.secrets.create (lt (len (trim $data)) 32) -}}
{{- fail "secrets.data.meetingBotToken must contain at least 32 characters when creating the meeting bot token Secret" -}}
{{- end -}}
{{- if or (lt (int .Values.meetingBot.maxBots) 1) (gt (int .Values.meetingBot.maxBots) 20) -}}
{{- fail "meetingBot.maxBots must be between 1 and 20" -}}
{{- end -}}
{{- if not (has .Values.meetingBot.camera (list "card" "off")) -}}
{{- fail "meetingBot.camera must be card or off" -}}
{{- end -}}
{{- end -}}
{{- end }}

{{/* The backend's address inside the cluster, in either deployment mode. */}}
{{- define "justai.backendInternalURL" -}}
{{- if eq .Values.deploymentMode "monolith" -}}
{{- printf "http://%s:%d" (include "justai.fullname" .) (.Values.monolith.service.backendPort | int) -}}
{{- else -}}
{{- printf "http://%s-backend:%d" (include "justai.fullname" .) (.Values.backend.service.port | int) -}}
{{- end -}}
{{- end }}

{{/* Backend settings that let meeting bots join automatically. */}}
{{- define "justai.meetingBotEnv" -}}
{{- if .Values.meetingBot.enabled }}
- name: JUSTAI_MEETING_BOT_URL
  value: {{ printf "http://%s-meeting-bot:%d" (include "justai.fullname" .) (.Values.meetingBot.service.port | int) | quote }}
- name: JUSTAI_MEETING_BOT_TOKEN
  valueFrom:
    secretKeyRef:
      name: {{ include "justai.secretRefName" (dict "root" . "ref" "meetingBotToken") | quote }}
      key: {{ include "justai.secretRefKey" (dict "root" . "ref" "meetingBotToken") | quote }}
{{- end }}
{{- end }}

{{/* Optional bearer token protecting the usage analytics endpoint /metrics/usage. */}}
{{- define "justai.metricsEnv" -}}
{{- if .Values.metrics.usage.enabled }}
- name: JUSTAI_METRICS_TOKEN
  valueFrom:
    secretKeyRef:
      name: {{ include "justai.secretRefName" (dict "root" . "ref" "metricsToken") | quote }}
      key: {{ include "justai.secretRefKey" (dict "root" . "ref" "metricsToken") | quote }}
{{- end }}
{{- end }}

{{/* The largest number of backend processes the release can run at once. */}}
{{- define "justai.backendMaxReplicas" -}}
{{- if eq .Values.deploymentMode "monolith" -}}
{{- include "justai.monolithReplicas" . | int -}}
{{- else if .Values.backend.autoscaling.enabled -}}
{{- .Values.backend.autoscaling.maxReplicas | int -}}
{{- else -}}
{{- .Values.backend.replicaCount | int -}}
{{- end -}}
{{- end }}

{{- define "justai.validateAutoscaling" -}}
{{- $name := .name -}}
{{- $a := .autoscaling -}}
{{- if $a.enabled -}}
{{- if lt (int $a.minReplicas) 1 -}}
{{- fail (printf "%s.autoscaling.minReplicas must be at least 1" $name) -}}
{{- end -}}
{{- if lt (int $a.maxReplicas) (int $a.minReplicas) -}}
{{- fail (printf "%s.autoscaling.maxReplicas must not be below minReplicas" $name) -}}
{{- end -}}
{{- if and (not $a.targetCPUUtilizationPercentage) (not $a.targetMemoryUtilizationPercentage) -}}
{{- fail (printf "%s.autoscaling needs targetCPUUtilizationPercentage or targetMemoryUtilizationPercentage" $name) -}}
{{- end -}}
{{- end -}}
{{- end }}

{{/*
Several backend replicas must share transcription media. Local storage on an
emptyDir or a ReadWriteOnce volume would split recordings across pods.
*/}}
{{- define "justai.validateScaling" -}}
{{- include "justai.validateAutoscaling" (dict "name" "backend" "autoscaling" .Values.backend.autoscaling) -}}
{{- include "justai.validateAutoscaling" (dict "name" "frontend" "autoscaling" .Values.frontend.autoscaling) -}}
{{- if and (eq .Values.deploymentMode "monolith") (or .Values.backend.autoscaling.enabled .Values.frontend.autoscaling.enabled) -}}
{{- fail "autoscaling is only supported with deploymentMode=microservices; set replicaCount for the monolith" -}}
{{- end -}}
{{- if and (gt (include "justai.backendMaxReplicas" . | int) 1) (eq (lower .Values.config.transcription.storageDriver) "local") -}}
{{- if not .Values.uploads.persistence.enabled -}}
{{- fail "several backend replicas cannot share local transcription storage on an emptyDir; set config.transcription.storageDriver=s3 or enable uploads.persistence with accessModes [ReadWriteMany]" -}}
{{- end -}}
{{- if not (has "ReadWriteMany" (.Values.uploads.persistence.accessModes | default list)) -}}
{{- fail "several backend replicas need shared transcription storage; set config.transcription.storageDriver=s3 or uploads.persistence.accessModes to [ReadWriteMany]" -}}
{{- end -}}
{{- end -}}
{{- end }}

{{/* Topology spread for a scalable workload: a soft per-node spread plus custom constraints. */}}
{{- define "justai.topologySpread" -}}
{{- $component := .component -}}
{{- $values := .values -}}
{{- $root := .root -}}
{{- $constraints := list -}}
{{- if $values.spreadAcrossNodes -}}
{{- $selector := merge (dict "app.kubernetes.io/component" $component) (include "justai.selectorLabels" $root | fromYaml) -}}
{{- $constraints = append $constraints (dict "maxSkew" 1 "topologyKey" "kubernetes.io/hostname" "whenUnsatisfiable" "ScheduleAnyway" "labelSelector" (dict "matchLabels" $selector)) -}}
{{- end -}}
{{- $constraints = concat $constraints ($values.topologySpreadConstraints | default list) -}}
{{- if $constraints }}
topologySpreadConstraints:
  {{- toYaml $constraints | nindent 2 }}
{{- end }}
{{- end }}

{{/*
Monolith replicas. monolith.replicaCount is the documented setting; the
top-level replicaCount from earlier chart versions is still honored.
*/}}
{{- define "justai.monolithReplicas" -}}
{{- if hasKey .Values.monolith "replicaCount" -}}
{{- .Values.monolith.replicaCount -}}
{{- else if hasKey .Values "replicaCount" -}}
{{- .Values.replicaCount -}}
{{- else -}}
1
{{- end -}}
{{- end }}

{{/*
The code runner starts as root to switch to a separate unprivileged user per
run and keeps only the capabilities needed for that. Changing this can break
the sandbox. Fields set in codeRunner.securityContext are merged over it.
*/}}
{{- define "justai.codeRunnerSecurityContext" -}}
runAsNonRoot: false
runAsUser: 0
allowPrivilegeEscalation: false
readOnlyRootFilesystem: true
capabilities:
  drop:
    - ALL
  add:
    - CHOWN
    - DAC_OVERRIDE
    - FOWNER
    - SETUID
    - SETGID
    - KILL
{{- end }}
