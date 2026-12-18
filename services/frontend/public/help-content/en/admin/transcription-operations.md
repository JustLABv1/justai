# Running transcription

This article covers what you can do in the interface to keep transcription
running smoothly. Server configuration (storage, S3, worker counts, stream relay
setup) is in the [operations guide on
GitHub](https://github.com/JustLABv1/justai/blob/main/docs/guide/transcription-and-bundestag.md).

## Required endpoints {#endpoints}

| Feature | Endpoint |
| --- | --- |
| Live, video and Bundestag transcription | Language model with a transcription model |
| **Separate speakers** | A **Speaker separation** endpoint (for example the bundled pyannote service) |
| **Polish grammar**, summaries, topic detection | Chat model |
| Names from video captions | Vision model |

Add these endpoints globally under **Platform admin → Endpoints** so every
workspace can use them. If one is missing, users see notices in the wizard such
as "No speaker separation endpoint is configured."

> Video transcription requires S3 storage. Without it, uploads fail.

## Retention, limits and storage {#limits}

**Platform admin → Transcription** sets for every workspace:

| Setting | Default |
| --- | --- |
| **Keep recordings**: audio and video files are deleted after this time; transcripts stay | 30 days |
| **Longest live session**: live transcriptions stop after this time | 8 hours |
| **Largest video upload** | 5 GiB |
| **Longest video** (at most 12 hours) | 4 hours |
| **Stream reconnect delay** after a live stream drops | 5 seconds |

Leave a field empty to use the default. Changes apply to new recordings and
sessions; with several backend replicas they take effect within 30 seconds. A
limit set in the server configuration is shown with **Server configuration**
and can only be changed there.

**Recording storage** shows where audio and video files are kept (a local
directory or S3). It is set in the server configuration, because moving it would
leave existing recordings behind. **Test storage** writes, reads and deletes a
small file; if it fails, the backend log has the details.

## Monitoring workers {#workers}

**Platform admin → Health** shows under **Transcription workers**:

- current utilization and whether capacity is free (**Capacity available**,
  **Queue building**, **At capacity**),
- active, completed, failed and cancelled jobs per day,
- audio processed and the average and P95 queue wait.

If the wait keeps growing, raise the worker capacity in the server configuration
or scale the backend. **Background workers** also shows whether every background
job (knowledge, transcription, agents) sends a regular heartbeat.

## Bundestag streams {#bundestag-streams}

For users to record Bundestag sittings, the Bundestag module must be on in the
[platform controls](/help/admin/platform-controls#bundestag) and the backend must
reach the livestream:

- **Directly:** users paste the Bundestag live page under **Own link**. The
  backend needs internet access to bundestag.de and the stream CDNs.
- **Through a stream relay** (recommended behind firewalls): when a relay with
  the sources `bundestag` or `bundestag-hk<N>` is connected, users see a
  **Bundestag** card in the wizard. JustAI picks the sitting's channel
  automatically.

Scheduled captures and topic subscriptions run on the server. The backend must
be running at the scheduled time; with several replicas, exactly one captures a
source.

## When users report problems {#troubleshooting}

| Report | Check |
| --- | --- |
| Transcription does not start | Is **Transcription** on in the platform controls? Is there a working transcription endpoint (**Test**)? |
| Video stuck in the queue | Utilization under **Health → Transcription workers**. |
| Speaker separation fails | Test the speaker separation endpoint; pyannote needs a lot of memory for long videos. |
| Live transcript has gaps or repetitions | The state of the source under **Services → Stream relays**. If it says **Unstable**, update the relay or check the source. |
| Bundestag card missing | Is a stream relay with Bundestag sources connected and reachable? |
| Agenda does not load | The backend's outbound access to bundestag.de. |
