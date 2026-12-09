# AI models and tools

## AI models (endpoints) {#endpoints}

An endpoint connects JustAI to an AI service: OpenAI, Google Gemini, Anthropic,
Ollama, any OpenAI-compatible service (for example LiteLLM, vLLM, LM Studio,
OpenRouter) or a self-hosted pyannote service for speaker separation. **Workspace
settings → AI models** lists every endpoint available in the workspace –
including the platform's global ones (**Managed by platform**).

### Adding an endpoint

Click **Add endpoint**. The wizard has three steps:

1. **Provider** – what are you connecting?
   - **Language model**: chat, vision, embeddings, images, transcription and
     speech.
   - **Speaker separation**: a service that tells speakers apart in
     transcriptions (for example the bundled pyannote service).
2. **Connection** – display name, base URL (change it only for a proxy or a
   regional address), API key and **Who can use it?**:
   - **Only me** – a personal endpoint for your own chats.
   - **Workspace** – every member of this workspace.
   - **Global (platform admin)** – for platform admins only.

   Visibility cannot be changed after the endpoint is created.
3. **Model & save** – JustAI checks the connection and lists the available
   models. Pick a model and save.

API keys are stored encrypted and never shown again. **Advanced settings** holds
optional capabilities, API path and version, and runtime limits.

### What a workspace typically needs

| Purpose | Endpoint | Used for |
| --- | --- | --- |
| Chat | Language model with a chat model | Chat, agents, summaries, grammar polish |
| Transcription | Language model with a transcription model | Live and video transcription, Bundestag |
| Speaker separation | Speaker separation | "Separate speakers" in transcripts |
| Embeddings | Language model with an embedding model | Semantic search in knowledge (without: keyword search only) |
| Images | Language model with an image model | Image studio |

You do not need to add what the platform already provides globally.

### Maintaining endpoints {#maintain-endpoints}

An endpoint's menu offers **Test**, **Test capabilities**, **Set default**,
**Edit** and **Remove**. The status shows **Healthy**, **Check failed** or **Not
tested**. Filters show, for example, only disabled or only workspace endpoints.

## Tools & MCP {#mcp}

MCP servers (Model Context Protocol) give the chat and agents access to external
systems – ticket systems, wikis, calendars, Home Assistant and much more. JustAI
connects only outbound over HTTP.

### Adding an MCP server

1. **Workspace settings → Tools & MCP → Add MCP server**.
2. Display name, optional logo, **Endpoint URL**.
3. **Authentication**: **No auth**, **Bearer token**, LiteLLM API key or OAuth.
   For OAuth, leave the token empty and click **Authorize** after saving.
4. Choose the visibility (personal, workspace or – platform admins only –
   platform).
5. Save, then **Discover tools** and **Test connection**.

### Security and approvals

- By default, every tool call needs the person's explicit approval in the chat.
- **Trust read-only tools** lets tools that the server explicitly marks as
  read-only and non-destructive run without asking. Use it only for servers you
  trust; **Remove read-only trust** takes it back.
- With **Make available automatically**, nobody needs to attach the server:
  JustAI offers up to eight tools relevant to the question. These calls always
  need approval. **Require manual attachment** turns this off again.
- **Disable** turns a server off without deleting it.
- When an OAuth connection is about to expire, JustAI shows a notice; **Reconnect
  OAuth** renews it.

Which MCP servers new conversations use automatically is set under
[Defaults, usage and limits](/help/owner/defaults-and-limits).
