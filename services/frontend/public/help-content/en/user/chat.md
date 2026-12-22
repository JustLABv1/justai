# Chat

In the chat you talk to AI models. The chat can read files, search your
knowledge, use tools, run code, create images and generate files.

## Choosing a model

The model picker in the composer selects endpoint and model. For every model you
see whether it understands images (vision), can use tools or supports reasoning.
Without a choice of your own, JustAI uses your workspace default. Mark models you
use often as favorites.

Instead of a model you can also select an **Agent**; it then answers your
messages with its own instructions and tools (see [Agents](/help/user/agents)).

## Adding context

- **Attach a file:** with **Attach a file** in the composer or by drag and drop.
  Text, PDFs, Office documents and images (for models with vision).
- **Mention with `@`:** type `@` to attach Storage files, notes, transcription
  sessions, knowledge sources or MCP servers to the conversation, or to pick a
  connected Git repository the chat should look into (see
  [Git repositories](/help/user/git)).
- **Search the web:** **Search the web** searches the web or opens an address and
  attaches results or pages to the chat.
- **Deep context:** searches a broader, more diverse set of passages across an
  attached repository or large source, so JustAI can connect evidence across
  files.

Answers based on knowledge show their **Sources** so you can check them.

## Tools and approvals {#tools}

If your workspace has MCP servers (tools such as ticket systems, calendars or
home automation), the model can use them. By default JustAI asks before every
tool call: the **Approval required** card shows which tool is called with which
data. You approve or deny. Only tools explicitly marked as read-only on trusted
servers run without asking.

Some tools are "available automatically": JustAI then offers up to eight tools
relevant to your question without you attaching the server. Such calls always
need your approval.

## More possibilities

- **Run code:** the model can run code in an isolated sandbox, for example for
  calculations or charts.
- **Create files:** the model can create documents that you download or store
  with **Save to Knowledge**.
- **Fill templates:** "Fill in my Travel expenses template with these receipts" –
  see [Storage, knowledge and templates](/help/user/storage-and-templates).
- **Image studio:** generate an image from a description, or upload one and have
  it edited (needs an image endpoint).
- **Voice:** talk to JustAI in real time; **Read response aloud** reads answers
  out.
- **Transcripts and Bundestag:** the chat can read your transcripts and – when the
  module is on – search Bundestag debates, open sittings and schedule recordings
  (see [Bundestag](/help/user/bundestag#chat)).

## Thinking time and thought process {#thinking}

**+ → Thinking time** sets how long the model thinks: **Automatic**, **Fast** or
**Thorough**. The choice holds until you change it or leave the chat. If a model
cannot do this, the setting has no effect; for providers without it, the entry is
greyed out.

If the model shares its **thought process**, you see it live above the answer.
It folds afterwards; a click opens it again.

## Long conversations {#long-chats}

When a chat grows long, JustAI summarizes the older messages for the model and
says so in the chat. Your chat itself stays complete. A summary can miss details,
so repeat important ones if in doubt.

## Temporary chat {#temporary}

In a new chat, turn on **+ → Temporary chat** before you write the first message
or attach something. The chat does not appear in your history, uses no memories
and creates none. It is deleted as soon as you leave it, along with files
uploaded only there. If you close the browser instead, the server deletes it
about a day after the last message. Files the model created stay in your files.

## Editing and rating messages

On every message you can copy, edit your own message, regenerate an answer and
rate it as good or poor.

## Managing conversations

Conversations appear in the history on the left. Their menu renames, shares,
archives, deletes or exports them as Markdown or PDF. The open chat can also be
exported with **+ → Export chat**. The file holds questions, answers, canvas texts
and sources. **New conversation** starts afresh.

## Memory

JustAI can remember things across conversations, such as your role or preferred
formats. Under **Storage → Memory** you see, edit, disable and delete memories,
or add your own.

## Token limit

If your workspace has a monthly token limit, you see your usage under **Profile →
Usage**. When the limit is reached, the chat reports **Monthly usage limit
reached**; your workspace owner can help.
