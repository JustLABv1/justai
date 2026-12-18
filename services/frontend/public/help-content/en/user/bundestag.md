# Bundestag

The **Bundestag** area brings together everything about plenary and committee
sittings: recording and transcribing sittings live, capturing only selected
agenda items, opening past debates from the official plenary protocols, and
subscribing to topics so JustAI records matching agenda items by itself.

> The area is available only when a platform admin has turned on the optional
> **Bundestag** module. While it is on, JustAI fetches public data from
> bundestag.de (sitting plan, agendas, plenary protocols).

## Overview {#overview}

The page has three tabs:

| Tab | Contents |
| --- | --- |
| **My sittings** | Every sitting you recorded or opened from a protocol, with its topics. |
| **Find debates** | Search the official plenary protocols by topic, speaker, sitting number or date. |
| **Coming sittings** | The next sittings of the published plan, with agenda and times. |

At the top right you find **Topic subscriptions** and **Record a sitting**.

## Recording a sitting {#record}

1. Click **Record a sitting** (or **Record** on a sitting under **Coming
   sittings**). The wizard for a new live session opens.
2. **Source:** choose **Livestream link**.
3. **Stream:** under **Stream relay**, choose the **Bundestag** card. It combines
   all Bundestag channels; JustAI picks the right channel from the sitting
   itself (plenary on channel 1, committees on further channels of the
   parliamentary TV). The status shows whether the stream is **Live**, **Starts
   on demand** or **Offline**.
   Without a relay, paste the Bundestag live page
   (bundestag.de/mediathek/live) under **Own link**.
4. **When should JustAI capture?** Choose **Bundestag sitting**. JustAI loads the
   published plan; pick the sitting from the list.
5. **What should be captured?**
   - **Whole sitting** – JustAI records the complete sitting.
   - **Only selected topics** – tick the agenda items you are interested in (see
     below).
6. Keep **Follow schedule changes** on. If the Bundestag moves the sitting or
   single items, JustAI adjusts the capture window.
7. **Options:** give the session a name, check the language (German is preset) and decide whether
   JustAI should **Separate speakers**, **Recognize names** and **Polish
   grammar** after capture. The first two are already on if the Bundestag
   speaker library is available to you.
   Under **Advanced settings** you can choose another transcription endpoint.
8. Click **Create and schedule**.

Capture runs on the server. You can close the browser; short stream drops are
reconnected automatically. Sittings often start a little late and run long, so
JustAI opens the capture window before the announced start and closes it well
after the announced end.

Instead of a Bundestag sitting you can choose an **Own time window** in step 4
(**At the exact time** or **When the stream goes live**, optionally **Stop after
silence**) or begin right away with **Start now**. With **Start now** JustAI
records the plenary sitting currently on air; if several sittings are on air,
the wizard lists them.

A scheduled capture appears as a card with its start time. Use **Edit schedule**
to change the sitting, topics or times later.

## Capturing selected topics only {#selected-topics}

If you are only interested in single agenda items, choose **Only selected
topics** and tick the items. JustAI

- starts shortly before the first selected item,
- recognises from the chair's announcements ("Wir kommen zu
  Tagesordnungspunkt 5 …") when an item begins and ends,
- pauses between items that are far apart, and
- ends capture after the last selected item.

Audio is transcribed only during these parts. The planned times of the agenda
are estimates; what counts are the chair's actual announcements.

## During the sitting: the topic list {#topic-list}

In a Bundestag sitting, the page shows the agenda's **Topics** next to the
transcript, each with a status:

| Status | Meaning |
| --- | --- |
| Planned | The item is still to come. |
| Selected for recording | The item will be recorded as soon as it is called. |
| Topic in progress | The item is being debated and transcribed. |
| Finished | The item is over; its transcript is ready. |
| Skipped | The item passed without being recorded, for example because it was dropped. |
| Not recorded | The item was outside your selection. |

What you can do here:

- **Check topic changes:** when JustAI detects a change, **Topic change
  detected** appears with the presumed start. Decide with **Accept change** or
  **Reject change**; without a decision JustAI applies the change after a few
  minutes.
- **Step in manually:** if a call was not recognised, start the item with
  **Start now** and close it with **Finish**.
- **Add an item later:** **Record "…"** adds another item to the selection.
- **Get notified:** the bell on an item (**Notify me when this topic is
  finished**) tells you as soon as it is finished (browser, email or webhook, see
  [Profile](/help/user/profile)).
- **Jump:** **Jump to this topic in the transcript** takes you straight there.
- **Work per topic:** every finished item has its own transcript and its own
  **Summary**. **Export** downloads **Summary only** or **With transcript**.

If the agenda is missing (for example for a capture with an own time window),
enter the **Sitting number** and click **Load agenda**.

### Speaker names {#speaker-names}

The chair calls up every speaker by name ("Das Wort hat die Kollegin Anna Müller
für die SPD-Fraktion"). JustAI assigns everything until the chair speaks again to
that person. The transcript therefore carries real names while the sitting is
still running; after speaker separation the recognised voices get the same
names. Correct wrong names with **Rename speaker**.

## Matching with the official protocol {#protocol}

As soon as the Bundestag publishes the plenary protocol of a recorded sitting,
JustAI links it to your recording (**Official protocol linked**). It then

- takes over the speaker names from the protocol,
- shows in what share of words your transcript differs from the official text,
  and
- links to the original with **Open official text**.

**Check now** starts the matching by hand, for example when the protocol has
just been published.

## Finding past debates {#find-debates}

The **Find debates** tab searches the published plenary protocols:

- **By topic or speaker:** for example `Rente`, `Wärmepumpe`, `Faeser`. Results
  are single agenda items with date, number of speeches and speakers. **Open
  item** opens exactly that item.
- **By sitting:** sitting number (`113`), date (`27.11.2026`, `2026-11`) or words
  of the date (`März 2024`, `Donnerstag`). **Electoral term** switches to earlier
  terms.

Clicking a sitting shows a preview with every agenda item. From there you open
single items or the complete sitting with **Import whole sitting**.

Opened protocols become sittings under **My sittings**: a transcript with named
speakers but without audio. Like any recording, you can summarise it, ask the AI
about it, share and export it. Sittings imported before are marked **Imported**
and open directly.

## Coming sittings {#upcoming}

The **Coming sittings** tab shows the next sittings of the published plan. Expand
a sitting to see its agenda items with planned times, and schedule it right away
with **Record**.

## Subscribing to topics {#subscriptions}

With a topic subscription, JustAI records matching agenda items of coming
sittings automatically.

1. Open a Bundestag sitting that you recorded from the livestream.
2. Below the topic list you find **Record coming sittings automatically**. Click
   **Subscribe to topics**.
3. Enter a name (for example `Bundestag · Digital`) and **Keywords**, such as
   `Digital, Haushalt, Rente`. Below the keywords you immediately see which
   coming agenda items match.
4. Save the subscription.

As soon as the Bundestag publishes the planned course of a sitting week, JustAI
looks for matching items (case and umlaut spelling do not matter) and schedules
an **Only selected topics** capture per sitting – with the stream and settings
of the sitting you created the subscription from. Subscriptions are checked about
every 30 minutes.

**Topic subscriptions** at the top of the Bundestag page lists all
subscriptions, when they were last checked and which sittings they have
scheduled. You can pause or delete subscriptions there. You can keep up to 20
subscriptions.

## Bundestag in the chat {#chat}

While the module is on, the [chat](/help/user/chat) knows about the Bundestag
too. You can ask, for example:

- "What is on the agenda about pensions next week?"
- "What did the Bundestag debate last Friday?"
- "Find debates with Lars Klingbeil on the debt brake from this year."
- "Open item 5 of yesterday's sitting and summarise the parliamentary groups'
  positions."
- "Record only the digitalisation items in the next sitting."
- "Subscribe me to the topic housing."
- "Which of my scheduled recordings are still to come?"

Recordings and subscriptions you plan in the chat take the stream and settings
of your latest Bundestag recording; without an earlier recording, JustAI uses the
Bundestag stream and the default transcription model. The chat schedules
recordings only when you explicitly ask for it.

## FAQ {#faq}

**The Bundestag card is missing from the stream sources.**
No stream relay with Bundestag channels is set up. Use **Own link** with the
Bundestag live page, or contact your platform admin.

**The agenda cannot be loaded.**
For short-notice sittings the Bundestag sometimes publishes the agenda late.
Choose **Whole sitting** or try again later.

**A topic was not recognised.**
Start it in the topic list with **Start now** and end it with **Finish**. The
assignment in the transcript adapts.

**Does my computer need to stay on during capture?**
No. Livestream captures run on the JustAI server. Only the server needs to be
running.
