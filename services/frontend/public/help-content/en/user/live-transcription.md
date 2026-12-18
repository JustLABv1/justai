# Live transcription

A live session is a room in which JustAI transcribes audio in real time. The
audio can come from your microphone, a browser tab, a livestream or a meeting.
Bundestag sittings have their own flow, see [Bundestag](/help/user/bundestag).

## Creating a live session {#new-session}

Open **Live transcription** and click **New live session**. The wizard asks, in
order:

### 1. Source – what do you want to capture?

| Source | Good for | Notes |
| --- | --- | --- |
| **Microphone** | In-person conversations, your own voice | The browser asks for microphone permission only when you start. You can pick a specific microphone. |
| **Browser tab or system** | YouTube, TV livestreams, webinars, another tab | The browser opens its share picker. Choose the tab and turn on **Share audio**. Keep the tab open. |
| **Livestream link** | Public livestreams, Bundestag | JustAI captures on the server; your browser can be closed. Pick a stream relay source or paste a link. |
| **Meeting bot** | Zoom, Google Meet, Microsoft Teams, Cisco Meeting Server | Depending on the setup, a JustAI bot joins the meeting as a visible guest, or an adapter sends the audio. |

> YouTube watch pages cannot be captured as a livestream link. Open the video in
> a tab and use **Browser tab or system**.

### 2. Stream (livestream link only)

Pick a stream relay source, or paste a webpage or direct stream address under
**Own link**. JustAI checks the link right away.

### 3. When and what?

Livestream captures can be scheduled:

- **Start now** – capture begins immediately.
- **Own time window** – start **At the exact time** or **When the stream goes
  live**; end at a fixed time, when the stream ends, or with **Stop after
  silence** (after a chosen number of minutes without speech).
- **Bundestag sitting** – follows the published plan, whole or for selected
  topics only (see [Bundestag](/help/user/bundestag)).

Times are in your browser's time zone, 24-hour format.

### 4. Options

- **Session name** and **Language** of the recording.
- **Separate speakers** – labels who was talking after capture ends. The audio
  is stored encrypted for this (30 days by default).
- **Recognize names** – names the speakers from known voices in the speaker
  library, what is said and, for TV streams, names shown on screen. Clear matches go
  straight into the transcript, uncertain ones stay suggestions. Use
  **Adjust** to choose the speaker library and what is used.
- **Polish grammar** – cleans up the wording after capture ends. The verbatim
  transcript stays available.
- **Share with the workspace** – sets who can read the transcript.
- **Advanced settings** – endpoints and models. Without speaker separation
  you can turn on **Record source audio** here.

If an option is greyed out, your workspace is missing the matching endpoint (for
example "No speaker separation endpoint is configured.").

**Start session** (or **Create and schedule** for scheduled captures) creates the
room.

## During capture

The transcript appears continuously. You can pause and stop capture, add more
sources and rename speakers. An indicator at the top shows whether the
connection is up; short drops are reconnected automatically.

### Letting others join with their microphone {#join}

A room can take audio from several devices, for example laptops in a meeting
room.

1. Use **Copy room link** or **Copy room code** (eight characters) and share it.
2. The other person opens the link, enters the **Room code** and a **Microphone
   name**, and clicks **Request to join**.
3. You approve the request in the room. Only then is their microphone connected;
   they keep the window open while speaking.

**New code** invalidates an old code.

### Meeting bot {#meeting-bot}

When you choose **Meeting bot** and a platform, enter the meeting address or
**Meeting ID** and, if needed, a passcode. With **Join the meeting
automatically**, JustAI joins as a visible guest and transcribes what the other
participants say. Use it only with the organizer's consent.

For your own adapters JustAI creates an **Ingest token** that is shown once.
Store it in the adapter's secret manager.

## After capture {#after}

When you stop capture, the chosen post-processing steps run: saving the
recording, separating speakers, polishing grammar. **Transcript
post-processing** shows the progress. If a step fails, the transcript stays
saved; you can **Retry step** or **Skip** it.

What you can do with the transcript next is described in
[Working with transcripts](/help/user/transcripts).

## Your sessions

The list under **Live transcription** can be searched and filtered by
**Meetings** and **Livestreams**. **Only open** hides finished sessions; **Needs
attention** shows sessions with problems. **Mark as done** keeps the list tidy –
for several sessions at once via **Select**.
