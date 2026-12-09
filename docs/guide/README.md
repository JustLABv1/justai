# JustAI handbook

The handbook for **using** JustAI is part of the app: open **Help** at the bottom
of the left bar (address `/help`). It has three sections, shown by role:

- **Using JustAI** – for everyone: chat, live and video transcription, the
  Bundestag module, storage, templates, agents.
- **Managing a workspace** – for workspace owners and admins.
- **Running the platform** – for platform admins.

Many pages also have a question mark at the top right that leads straight to the
matching help article. The articles are Markdown files (German and English) in
[`services/frontend/public/help-content`](../../services/frontend/public/help-content)
and are registered in
[`services/frontend/lib/help-articles.ts`](../../services/frontend/lib/help-articles.ts).

## Installation and operations

The guides for administrators who install and run JustAI stay in this
repository:

- [Installation and first-run setup](installation.md) – deployment options, basic
  configuration, setup wizard, configuration values
- [Transcription and Bundestag](transcription-and-bundestag.md) – media storage
  and S3, workers, pyannote, live sources, stream relay for Bundestag livestreams

- [Backup and restore](backup-restore.md) – archive contents, encryption key,
  restore procedure, versions

Internals for developers and maintainers are in [`docs/development`](../README.md#development--internals-and-maintenance).
