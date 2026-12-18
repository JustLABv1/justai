# Overview for platform admins

This section is for **platform admins**. Open the administration with **Platform
admin** at the bottom of the left bar.

Installation, server configuration and operations (deployment, environment
variables, stream relay, pyannote, scaling) are described in the
[installation guide on GitHub](https://github.com/JustLABv1/justai/blob/main/docs/guide/README.md).

## Structure of the platform admin {#structure}

| Group | Pages | Help |
| --- | --- | --- |
| **Monitoring** | Overview, Health, Analytics, Audit | [Monitoring and backup](/help/admin/monitoring-and-backup) |
| **People & access** | Users, Workspaces, Authentication | [Users and workspaces](/help/admin/users-and-workspaces), [Sign-in and e-mail](/help/admin/sign-in-and-email) |
| **AI & integrations** | Endpoints, MCP | [AI models and integrations](/help/admin/models-and-integrations) |
| **Platform** | Platform controls, E-mail, Announcements, Storage, Backup | [Platform controls](/help/admin/platform-controls), [Monitoring and backup](/help/admin/monitoring-and-backup) |

Transcription workers, speaker separation and Bundestag streams are covered in
[Running transcription](/help/admin/transcription-operations).

As a platform admin you also have the same rights as the owner in every workspace
(see [Overview for workspace owners](/help/owner/overview)).

## Roles and permissions {#roles}

| Task | Member | Workspace admin | Workspace owner | Platform admin |
| --- | :---: | :---: | :---: | :---: |
| Chat, transcribe, use knowledge and templates | ✓ | ✓ | ✓ | ✓ |
| Add personal endpoints and MCP servers ("Only me") | ✓ | ✓ | ✓ | ✓ |
| Manage workspace endpoints and MCP servers | – | ✓ | ✓ | ✓ |
| Add members, change roles, remove members | – | ✓ ¹ | ✓ | ✓ |
| Workspace chat defaults, analytics and token limits | – | ✓ | ✓ | ✓ |
| Transfer ownership, archive or delete the workspace | – | – | ✓ | ✓ |
| Global endpoints, sign-in, modules, backup, user management | – | – | – | ✓ |

¹ Workspace admins can only manage members, not other admins or the owner.

## Checklist after installation {#checklist}

1. Finish the setup wizard (first workspace, optional OIDC, first AI endpoint,
   e-mail and services). Creating the first administrator needs the setup code
   from the backend log.
2. Decide on sign-in: add OIDC providers, restrict registration and password
   sign-in as needed. Keep the local administrator as an emergency account.
3. Set up and test outgoing e-mail.
4. Add global endpoints: chat, transcription, speaker separation if needed,
   embeddings, images. Set the global default chat endpoint.
5. In the platform controls, turn off features you do not need and turn on
   optional modules (for example Bundestag).
6. Set up regular backups and test a restore.
