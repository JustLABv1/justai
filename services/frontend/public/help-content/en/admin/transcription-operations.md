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
| Bundestag card missing | Is a stream relay with Bundestag sources connected and reachable? |
| Agenda does not load | The backend's outbound access to bundestag.de. |
