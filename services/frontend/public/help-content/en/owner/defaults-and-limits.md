# Defaults, usage and limits

Chat defaults and analytics are under **Workspace settings → Workspace
operations**, token limits under **Workspace settings → Members**. Owners and
admins can change them.

## New chat defaults

Under **New chat defaults** you decide what a new conversation starts with:

- **Default chat endpoint** – the model new chats use. With **Use routing
  precedence**, JustAI picks the endpoint marked as default (see **Set default**
  under [AI models](/help/owner/models-and-tools#maintain-endpoints)).
- **Default MCP servers** – tools attached to every new conversation
  automatically.

Save with **Save defaults**. Existing conversations stay unchanged, and members
can always pick another model in the chat.

## Analytics

**Analytics** shows for the last 7, 30 or 90 days or year: requests, success
rate, average latency, tool calls and errors – broken down by endpoint, model and
tool. It shows which models are used and where things go wrong.

## Usage and token limits {#limits}

The **Usage and limits** section under **Members** shows every member's token
usage in the current month. Usage is counted per calendar month (UTC) from the
tokens the AI provider reports for each chat run.

- **Default monthly limit per member** – applies to everyone without a limit of
  their own. Empty or `0` means no limit.
- **Custom limit** – on a single member with **Set limit**; use it to lift the
  limit for a person or give them a higher one.

When the limit is reached, the member cannot send new chat messages until the end
of the month and sees **Monthly usage limit reached**. The limit applies to the
chat; transcriptions are not stopped by it.

## Summary team templates

Every workspace has its own catalog of summary templates (see [Working with
transcripts](/help/user/transcripts#summary-templates)). Every member can create
templates; owners and admins can also edit and delete other people's. Create
shared templates for recurring formats – such as "Plenary debate" or "Project
meeting" – so summaries look consistent across the team.
