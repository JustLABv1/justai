# AI models and integrations

## Global endpoints

**Platform admin → Endpoints** maintains the platform catalog: endpoints with
**Global** visibility that every workspace can use. Workspaces see them as
**Managed by platform** and cannot change them.

Adding one works like a workspace endpoint (see [AI models and
tools](/help/owner/models-and-tools)). Recommended basics:

| Purpose | Needed for |
| --- | --- |
| Chat model | Chat, agents, summaries, grammar polish, topic detection |
| Transcription model (Whisper-compatible or realtime) | Live, video and Bundestag transcription |
| Speaker separation (pyannote) | "Separate speakers" |
| Embedding model | Semantic search in knowledge; without it, search is keyword-only |
| Vision model | Image understanding, names from video captions |
| Image model | Image studio |

API keys and credentials are stored encrypted in the backend and never handed to
the browser.

### Platform defaults

As a platform admin you also see **Platform defaults** under **Workspace settings
→ Workspace operations**. There you set the **Global chat endpoint** that
everyone uses as long as their workspace sets no default of its own.

## Global MCP servers

**Platform admin → MCP** sets up MCP servers available to every workspace. The
same safety rules apply as in workspaces:

- MCP connects only outbound over HTTP.
- Every tool call needs approval by default.
- Only tools explicitly marked as read-only and non-destructive run without
  asking, on servers you gave **Trust read-only tools**.
- OAuth uses a PKCE flow generated in the backend. The callback address is set
  with `mcp_oauth_redirect_url`.

## Services

Under **Platform admin → Services** you connect JustAI to its helper services:
enter the address and service token, turn the service on, save, and check it with
**Test connection**. The token is stored encrypted and never shown again.

- **Code runner:** The chat tool for running Python code uses an isolated code
  runner service. Without it, the tool is not offered. Setup:
  [`services/code-runner`](https://github.com/JustLABv1/justai/blob/main/services/code-runner/README.md)
  or the Compose overlay `compose.code-runner.yaml`.
- **Meeting bot:** Joins online meetings automatically and sends their audio to
  live transcription.
- **Stream relays:** Record livestreams and Bundestag speeches outside your
  network. **Add relay** takes a name, the HTTPS address and the token. At most
  eight relays are used at once; relays from the server configuration
  (`stream_relay`, `stream_relays`, `JUSTAI_STREAM_RELAY*`) count first and are only
  listed. A relay with the same address as a configured one is ignored.
  Each relay lists the state of its sources: **Ready** (not needed right now),
  **On air**, **Unstable** (the audio breaks off, repeats or is partly missing) or
  **No audio**. Older relays show no state until you update them.

If a service is set in the server configuration (`code_runner` or
`JUSTAI_CODE_RUNNER_*`, `JUSTAI_MEETING_BOT_*`), that takes precedence and the page
only shows it.

## URL fetching

When reading URLs into knowledge, JustAI blocks private and loopback addresses.
Only if internal sources should explicitly be allowed, set
`allow_private_targets: true`.
