# JustAI documentation

**Using JustAI** is documented inside the app: open **Help** in the left bar
(`/help`). The articles are written for three audiences – everyone, workspace
owners and admins, and platform admins – in German and English. Their sources are
in [`services/frontend/public/help-content`](../services/frontend/public/help-content).

This folder holds the documentation that belongs next to the code.

## Guides – installing and running JustAI

For administrators who deploy and operate an instance.

| Guide | Contents |
| --- | --- |
| [Overview](guide/README.md) | Where to find what, and how the in-app help is organized |
| [Installation and first-run setup](guide/installation.md) | Deployment options, basic configuration, setup wizard |
| [Transcription and Bundestag](guide/transcription-and-bundestag.md) | Media storage and S3, workers, pyannote, live sources, stream relay, monitoring scheduled captures |
| [Backup and restore](guide/backup-restore.md) | Archive contents, encryption key, restore procedure, versions, staging space |

Deployment-specific guides live with their deployment files, for example
[`deploy/stream-relay`](../deploy/stream-relay/README.md).

## Development – internals and maintenance

For developers and maintainers. Each page ends with the tests that cover it.

| Reference | Contents |
| --- | --- |
| [Container images](development/container-images.md) | Image build pattern, patched runtime libraries, scanning policy |
| [Live transcription ingress](development/transcription-ingress.md) | Audio sources, stream-source API, scheduling and plan following, topics, meeting-bot protocol |
| [Transcription processing](development/transcription-processing.md) | Recognition cleanup, post-capture speaker separation and polish |
| [Speaker names from video captions](development/speaker-video-captions.md) | Caption pipeline, decision rules, background execution |
| [Summary team templates](development/transcription-summary-templates.md) | How exclusion rules are applied to summaries |
| [Voice devices](development/voice-devices.md) | Pairing, device tokens and the realtime protocol for smart speakers |
| [Document templates](development/document-templates.md) | Supported formats, processor runtime and limits |
