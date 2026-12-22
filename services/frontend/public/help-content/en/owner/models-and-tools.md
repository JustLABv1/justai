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

### Max output tokens {#output-tokens}

This value limits how much a model may write per answer. It applies to every
chat model of the endpoint.

- **Too low**: long answers stop midway. Models that think first may return no
  text at all, because thinking counts too.
- **Too high**: the provider refuses requests when the value is above the
  model's own limit.

Suggestions that fit are shown next to the field. When the provider names the
model's limit, JustAI takes it into account. For most models, 8,192 tokens is a
good start. A higher value costs nothing by itself: you pay for what the model
actually writes. A ChatGPT plan has no such field, because ChatGPT sets the
limit.

### What a workspace typically needs

| Purpose            | Endpoint                                  | Used for                                                    |
| ------------------ | ----------------------------------------- | ----------------------------------------------------------- |
| Chat               | Language model with a chat model          | Chat, agents, summaries, grammar polish                     |
| Transcription      | Language model with a transcription model | Live and video transcription, Bundestag                     |
| Speaker separation | Speaker separation                        | "Separate speakers" in transcripts                          |
| Embeddings         | Language model with an embedding model    | Semantic search in knowledge (without: keyword search only) |
| Images             | Language model with an image model        | Image studio                                                |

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

## Git repositories {#git}

Under **Workspace settings → Tools & integrations → Git**, everyone can connect
their own GitHub or GitLab account (including a self-hosted GitLab), and owners
and admins can share read access to selected repositories with the whole
workspace. The chat can then answer questions about these repositories, their
issues, pull/merge requests, commits and code. Type **@** in the chat to pick a
repository.

- **My Git accounts** are yours alone. A token can be limited to selected
  repositories.
- **Shared with the workspace** connections are managed by owners and admins.
  Members use them without a token of their own and never see the token.
- Use a token that is as narrow as possible: a GitHub fine-grained token for the
  repositories in question, or a GitLab project or group access token with the
  Reporter role and the `read_api` scope.
- **Load from token** lists what the token can see; tick the repositories to
  share. Only those are readable through a shared connection, even if the token
  can see more. JustAI enforces the list on every request.
- **Usage** shows who used a shared connection, with which tool and repository,
  for the last 90 days.
- For a repository that both your own account and a shared connection can read,
  your own account is used.
- Shared connections only read. Members who want the chat to create issues,
  comment, commit or open pull/merge requests allow changes on their own
  account; every change needs their approval in the chat and is recorded in the
  audit log as `chat.git.change` (see
  [Git repositories](/help/user/git#changes)).
