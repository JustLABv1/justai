# Transcription and Bundestag

## Media storage

JustAI stores recordings and videos either locally or in S3:

```yaml
transcription:
  storage_driver: "s3"        # or "local"
  s3_endpoint: "https://s3.example.org"
  s3_bucket: "justai-media"
  s3_access_key: "…"
  s3_secret_key: "…"
```

- **Video transcription requires S3.** Videos are uploaded from the browser
  straight into the bucket, so the endpoint must be reachable by browsers, and
  the bucket's CORS policy must allow `PUT` and `GET` from the public origin,
  allow the `Content-Type` header and expose `ETag`.
- If processing services (such as pyannote) need a different route to the
  bucket, set `s3_processing_endpoint`.
- With several backend replicas, S3 (or a `ReadWriteMany` volume) is required.
- Source audio is stored encrypted and deleted after the retention period
  (30 days by default).
- Speaker separation with pyannote after a **live** session also needs S3
  processing storage, even when recordings normally use local storage: pyannote
  receives a signed URL to a temporary WAV assembled from the encrypted
  recordings, which is deleted afterwards.

**Platform admin → Transcription** shows the storage and can test it (write,
read, delete a small file). Storage itself is only set here, because moving it
would leave existing recordings behind.

Retention and limits are set by platform admins on the same page: how long
recordings are kept (30 days), the longest live session (8 h), the largest video
upload (5 GiB), the longest video (4 h, at most 12 h) and the stream reconnect
delay (5 s). Setting `audio_retention_days`, `max_session_hours`,
`video_upload_max_bytes`, `video_max_duration_hours` or
`live_stream_reconnect_seconds` in the configuration (or the matching
`JUSTAI_TRANSCRIPTION_*` variables for the last three) pins that limit; the page
then shows it read-only.

## Workers and capacity

Video transcriptions are processed in overlapping slices in parallel:

| Value | Default | Meaning |
| --- | --- | --- |
| `video_transcription_workers` | 3 | Parallel slices per video |
| `video_transcription_worker_capacity` | 2 | Videos processed at the same time |
| `video_transcription_chunk_ms` | 600000 | Length of a slice (10 min) |

Under **Platform admin → Health**, **Transcription workers** shows utilization,
queue, wait times (average and P95) and completed and failed jobs. If the wait
keeps growing, raise the capacity or scale the backend.

## Speaker separation (pyannote)

**Separate speakers** needs a speaker separation service. A pyannote service is
bundled:

1. Accept the Hugging Face conditions for `pyannote/segmentation-3.0` and
   `pyannote/speaker-diarization-3.1` and create a token.
2. Start the service (Compose overlay `compose.pyannote.yaml` or Helm values).
   It needs plenty of memory; at least 8 GB for long videos.
3. In JustAI, add an endpoint of type **Speaker separation** (global or per
   workspace) with the service's internal address.

## Live sources

Live sessions take audio from the browser (microphone, tab), from network
streams (HLS/HTTP/RTMP, with automatic reconnects) or from meeting bots. Media
targets on private or loopback addresses are rejected unless
`JUSTAI_ALLOW_PRIVATE_TARGETS=true` is set. Technical details and API:
[live transcription ingress](../development/transcription-ingress.md).

- **Meeting bot:** a bot for browser-based meetings (including Cisco Meeting
  Server) is in [`services/meeting-bot`](../../services/meeting-bot/README.md).
  Platform adapters for Zoom, Google Meet and Teams are deployed separately
  because they need their own credentials and consent.
- **Names from video captions:** needs only a vision-capable endpoint and S3
  storage; see [speaker names from video captions](../development/speaker-video-captions.md).
  Live captures of TV channels through a stream relay with `RELAY_FRAMES=true` keep
  still images for the same analysis.

## Bundestag livestreams

To record Bundestag sittings, the backend must reach the livestream. There are
two ways:

### Directly

Users choose **Own link** and paste the Bundestag live page. The backend
resolves the matching stream itself. This requires outbound access to
bundestag.de and the stream CDNs.

### Through a stream relay (recommended behind firewalls and proxies)

The stream relay runs on a host with internet access, fetches the streams and
serves them as completed five-second WAV segments over HTTPS. JustAI then only
needs outbound HTTPS requests to the relay – even through file-inspecting
proxies. The relay only serves sources the operator configured, uses TLS,
accepts only the backend's bearer token, validates that it dials public
addresses and keeps a bounded amount of audio in memory. It is not an open
forward proxy and needs no incoming connections to JustAI.

1. Start the relay with Bundestag sources. The source IDs must be `bundestag`
   (parliamentary radio, plenary only) or `bundestag-hk<N>` (parliamentary TV
   channel *N*, including committees), for example:

   ```sh
   RELAY_SOURCES=bundestag=https://…/live_de_128.mp3,bundestag-hk7=Bundestag Kanal 7|https://…/13014bundestag-hk7/live_or_128/playlist_dvr.m3u8
   ```

2. Configure the relay on the backend and restart it:

   ```text
   JUSTAI_STREAM_RELAY_URL=https://relay.example.org:8443
   JUSTAI_STREAM_RELAY_TOKEN_FILE=/run/secrets/stream_relay_token
   ```

   Add further relays (up to eight in total) under `stream_relays`.

3. Optional, to read speaker names from the picture: use the video variant of the
   TV channels (`live_or_1000` instead of `live_or_128`), add the plenary as
   `bundestag-hk1` and set `RELAY_FRAMES=true`. Users then turn on *Names from video
   captions* in the processing settings of the scheduled sitting, and the names shown
   on the lectern are read automatically after speaker separation, as for uploaded
   videos. See
   [speaker names from the picture](../../deploy/stream-relay/README.md#speaker-names-from-the-picture).

JustAI combines all Bundestag channels of a relay into **one** "Bundestag" card.
Users only pick the sitting; the backend automatically uses the channel the
programme lists for it. With `RELAY_ON_DEMAND=true`, the relay fetches a stream
only while JustAI requests it.

Full guide: [`deploy/stream-relay`](../../deploy/stream-relay/README.md).

### What happens in the background

While the Bundestag module is on, the backend

- reads the sitting plan from the live page (cached for a few minutes) and the
  PDF with the planned course of the sitting week,
- checks topic subscriptions about every 30 minutes and schedules matching
  captures,
- fetches the plenary protocol after a sitting and matches it with the
  recording.

Scheduled captures run on the server – **the backend must be running at the
scheduled time**. With several replicas, exactly one captures a given source
(lease in PostgreSQL).

### Monitoring scheduled captures

There are no e-mail or push alerts for captures. Problems appear on the session
and are counted in the backend's `/metrics`:

```text
justai_livestream_watching
justai_livestream_events_total{event="speech_start|fallback_start|watch_missed|silence_stop|plan_changed|plan_missing|plan_fetch_failed|stream_unreachable|stream_unstable"}
```

Alert on `increase(justai_livestream_events_total{event="watch_missed"}[1h]) > 0`:
a watch window ended without any speech, so a sitting was probably missed.
Long plenary days can exceed the longest live session (8 h by default, counted
from the first start); raise it under **Platform admin → Transcription** if
needed.

How scheduling, plan following and topic detection work in detail:
[live transcription ingress](../development/transcription-ingress.md#scheduled-capture-when-the-broadcaster-changes-its-plan).
