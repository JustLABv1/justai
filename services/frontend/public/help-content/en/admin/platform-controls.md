# Platform controls

**Platform admin → Platform controls** turns features on and off for the whole
instance. Changes are saved immediately and apply to every workspace.

## Features

| Group | Switch | Effect |
| --- | --- | --- |
| **Access & registration** | Login, Local password auth, Signup | see [Sign-in and e-mail](/help/admin/sign-in-and-email) |
| **AI & processing** | **AI chat** | Model requests and text chat |
| | **Agents** | Agent runs, delegation, scheduled routines |
| | **Voice** | Realtime voice and speech synthesis |
| | **Transcription** | Rooms, capture and processing (live, video, Bundestag) |
| **Tools & content** | **MCP** | Discovering, attaching and running MCP tools |
| | **Knowledge** | Uploading, indexing and searching sources |
| | **Attachments** | File, URL and text attachments in the chat |

Disabled features disappear from the interface or are refused with a notice.
Content is not deleted.

## Optional modules

These modules are meant for particular uses and are off by default.

### Bundestag {#bundestag}

Unlocks the **Bundestag** area: past sittings from the official plenary
protocols, debate search, matching recorded sittings with their protocols, topic
subscriptions and the Bundestag tools in the chat. While the module is on, JustAI
fetches public data from bundestag.de (sitting plan, planned course of the
sitting week, plenary protocols).

Requirements and recommendations:

- **Transcription** must be on, and users need a transcription endpoint.
- The backend needs outbound access to bundestag.de.
- To capture livestreams from a closed network, set up a stream relay with
  Bundestag channels, see
  [Running transcription](/help/admin/transcription-operations#bundestag-streams).

Turning it off hides the area; recorded sittings remain as live sessions.

### ChatGPT plan

Lets people connect their own ChatGPT plan as a personal endpoint through "Sign
in with ChatGPT" instead of an API key. Usage counts toward their plan's limits.
These endpoints support chat, images and tool calling, but not transcription,
speech or embeddings. Turning it off stops every ChatGPT endpoint without
deleting it.

### API access {#api}

Lets people create personal API tokens under **Profile → API** and use JustAI
from scripts and tools through the OpenAI-compatible API at `/api/v1/openai`.
Each token belongs to one workspace; that workspace's endpoints, default model
and usage limits apply, and every request shows up in usage statistics. Tool
calling is not available through the API, and ChatGPT plan endpoints are not
offered there. Creating and revoking tokens is recorded in the audit log.
**Revoke sessions** for a user also revokes their tokens. Turning it off
stops every token without deleting it.

**Platform admin → API tokens** lists every token on the platform with its
owner, workspace, last use (including the address) and its requests, tokens and
errors over the last 30 days, with platform-wide totals at the top. **Usage**
shows a token's daily figures, models, clients, its usage log (every request,
including refused ones; kept for 180 days) and its history. **Revoke** ends a
token immediately, for example when it is misused; the owner sees that an
administrator revoked it. Revoking is recorded in the audit log. Details for users:
[API access](/help/user/api).

## Maintenance mode

With **Show maintenance page**, every user sees a maintenance page with **Title**,
**Message** and optional **Links** (for example to a status page) instead of
JustAI. The preview shows how the page looks. The same page appears when someone
opens a disabled capability.

## Announcements

**Platform admin → Announcements** publishes notices for every user, for example
about planned maintenance or new features. Every announcement has a message and
appearance, **Priority**, an optional **Link**, a time window (or no end) and can
be **Dismissible**.
