# Agents

Agents are AI assistants with their own instructions, models and tools. They
complete tasks on their own, also in several steps and on a schedule. The
**Agents** area has four tabs.

## Tasks

Under **Tasks** you give an agent an assignment:

1. **Describe a task**, for example "Research the parliamentary groups' positions
   on the heating law and create an overview as a PDF".
2. Choose the agent.
3. Start the task.

The run appears step by step as soon as it starts. You see which tools the agent
calls and which intermediate results it produces. Created files are listed under
**Output files**: download them or put them into a Storage folder with **Save to
knowledge**.

## Approvals

When an agent wants to run an action that needs confirmation (such as a tool that
changes data), it appears under **Approvals**. Check the details and choose
**Approve** or **Reject**. The run then continues or ends. Unanswered approvals
expire after a while.

## Routines

Routines are flows of one or more agent steps that you start yourself or on a
schedule – for example a daily press review at 7 a.m.

- **New routine** starts empty or from a ready-made template.
- Every step has an **Output format** (PDF, Markdown, plain text, JSON, CSV or
  HTML). The result is stored as a file of the run.
- A schedule starts the routine automatically. Notifications (browser, email or
  webhooks such as Telegram, see [Profile](/help/user/profile)) tell you when a
  run is finished or needs an approval.
- **Recent runs** shows results and errors.

## Agents

Here you find every agent you may use, and create your own:

- **Native agent** (runs on JustAI with your models, memory and tools): set name,
  description and instructions, choose model and tools (MCP servers) and decide
  who may use the agent. Try it in the **Test** tab before you save a version.
- **Remote A2A agent**: an agent that runs on another system and is connected via
  the A2A protocol.
- **Templates**: ready-made agents to start from, which you adjust before saving.

You can also select agents in the [chat](/help/user/chat) and talk to them
directly.
