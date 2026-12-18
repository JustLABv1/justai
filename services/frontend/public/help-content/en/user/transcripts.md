# Working with transcripts

Live session, uploaded video or Bundestag sitting – every transcript offers the
same tools.

## Naming speakers {#speakers}

After speaker separation, voices are first called "Speaker 1", "Speaker 2" and
so on. **Rename speaker** gives them names. A name applies throughout the
transcript and in every export.

If the separation is off, repeat it with **Separate speakers again**. The
current speakers and their names are removed; edited text stays.

### Speaker library

Platform admins enable the speaker library in **Platform controls**.
Workspace admins can allow personal and shared libraries and delegate
management of shared samples under **Workspace settings → Management**.
The Bundestag library appears only when **Shared workspace and Bundestag
libraries** is switched on there.

Turn on **Separate speakers** (with Pyannote) and **Recognize names** when
creating a video or live recording. **Adjust** opens the details:
**Recognize known speakers** compares voices with the selected **Speaker
library** after recording and suggests names. **Apply clear matches
automatically** puts certain names straight into the transcript; uncertain
ones stay suggestions. People with access to
the transcript can see applied names.

**Store new voiceprints** separately saves encrypted profiles for every
voice with enough speech. Verify the voice under **Rename speaker** and
explicitly save the sample under a name. Named shared samples become
visible in the workspace.

Open **Speaker library** and select **New speaker** to add a photo, organization,
role, aliases, tags and notes. Play a sample, record a voice or upload audio
from the profile. Use a clean recording of one person. Audio is sent to the
selected Pyannote endpoint for analysis.

When naming a speaker in a transcript, select an existing profile and explicitly
confirm the sample to add it. The voiceprint and up to twelve seconds of preview
audio are encrypted. Confirmed samples survive source deletion and expire after
the configured retention period. Deleting a sample leaves assigned names intact.

Use **Manage profile** to move, merge or delete profiles. A merge keeps the
target profile's details. Shared libraries expose profile details and confirmed
samples to members. Only your own transcripts appear in the links.

Select a speaker's name in a transcript to open their profile card. JustAI
matches speakers through a confirmed link or by name. It ignores additions in
brackets such as "(SPD)" or "(Vice President)" and also checks a profile's
aliases. From the card you can confirm or remove a link and add the speaker to
a library.

#### How the name was found

Select a speaker's name. Under **How the name was found**, the profile card shows
every source and the name it gave:

- **Speaker library:** the voice resembles a stored sample.
- **Transcript:** someone introduces themselves, is addressed by name, or is called
  up by the chair in a Bundestag sitting.
- **Picture:** the name is shown on screen or on the lectern.
- **Plenary protocol:** Bundestag sittings only, once it is published.
- **Set by a person:** someone named the speaker or confirmed the name.

Green sources led to the name, red ones gave a different one. Neutral ones found
nothing or were not certain enough. **Use** takes the name from another source.

JustAI decides like this: a name two sources agree on counts as certain. If a single
source disagrees, the current name stays and the speaker shows **Check voice** or
**Check sources**. Select it to open the card. If a name comes from the picture, the card
also shows that picture while the recording is stored. If the name is right, select **Yes, the name is right**; if the
other source is right, select **Use** there. JustAI then stops asking. The plenary protocol takes precedence over the other sources: JustAI does not ask about a name found there.
JustAI never changes a name set by a person. A speaker without a name that a source has a
name for shows **Name suggestion**: use or dismiss it in the card. If the sources fit together, the speaker
shows **Voice agrees** or **Sources agree**.

With **Recognize names** on, JustAI also looks for names in the transcript after
separating the speakers. The text goes to your chat model for this. For Bundestag
sittings it uses the chair's calls instead.

If voice and plenary protocol agree and the voice sample was stored, JustAI adds
the sample to the profile automatically. It only takes good samples and at most
ten such samples per person and workspace, so the library recognizes people more
reliably with every sitting.

**Compare transcripts** in the speaker library, or the voice icon in a
transcript's speaker list, compares stored voices with the library again, for
example after new people were added.

#### A person's history

The **History** tab of a profile shows all of the person's contributions in
transcripts you can read: count, transcripts, speaking time and words, speaking
time per month and the topics they spoke on. Search finds what they said about
a keyword, and selecting a contribution opens the transcript at that moment. A
speaker counts as the person when linked to the profile or when their name or
alias matches. A sitting counts once, even with a topic transcript or a linked
plenary protocol.

In chat, ask about a person's record, for example "What did Bodo Ramelow say
about pensions?", and JustAI searches their contributions.

#### Bundestag library from the Mediathek

The **Bundestag** library is shared by the whole platform: every workspace
sees the same profiles and imported samples, and each speech is stored once.
Platform admins can **Import speeches** and add or edit people. JustAI loads new
single speeches from the Bundestag Mediathek, 20 to 500 per run, has Pyannote analyse
their first ten minutes, and stores the announced speaker's voice under their
name. Speeches under 45 seconds and speeches without a clearly dominant voice
are skipped. Each person keeps at most five samples. **Cancel** stops a running import;
the speech being analysed is picked up again next time.

If your installation cannot reach the Mediathek directly, a stream relay fetches
the speeches: when it has a Mediathek source, the relay downloads each speech and
sends JustAI its first ten minutes. JustAI still reads the list of speeches from
`webtv.bundestag.de` itself.

With **Import every night** JustAI fetches new single speeches on its own, at
the chosen hour (German time) and up to the chosen number. The first run is the
night after you switch it on. If an import is running, the nightly run waits
for it; if JustAI was down at that hour, it catches up once it is back. The
panel shows the next run and how the last one went.

Everyone else can link speakers in their transcripts to these profiles.
Samples that come from their own transcripts stay in their own workspace.

Platform admins find **Calibration** under **Platform controls → Speaker
library**. It matches every Bundestag sample against all others, shows how
often the right person would be recognized, and proposes thresholds for
suggestions and automatic assignment. It proposes values once there are
samples from 10 people and 30 samples in total. Applied values take effect once
saved.

## Summarising {#summary}

Click **Generate summary**. The summary contains an overview, **Chapters** with
their own short summaries, **Topics at a glance** and **Action items**
(decisions and to-dos).

### Team templates {#summary-templates}

Under **Team template** you choose how the summary is written – or **Without a
template**. **New template** creates your own, starting from examples such as a
plenary debate, customer conversation, project meeting or interview. A template
defines:

- **What should the summary focus on?**
- **What should be left out?** – for example greetings, speaking-time notices or
  purely organisational announcements by the chair.
- **File and appearance** for downloads.

Changes in the dialog apply to this transcript only. **Save for team** changes
the shared template. Templates can be edited by their creator and by workspace
owners and admins; everyone else can make a copy.

### Reviewing left-out contributions

If a template excluded contributions, the summary shows, for example,
"3 contributions left out · Review". There you see every left-out contribution
with its reason and can bring it back with **Restore contribution**. The original
transcript always stays complete.

## Asking the AI about a transcript {#ask-ai}

**Ask AI** opens a chat next to the transcript that knows its content. Ask, for
example:

- "Which positions did the parliamentary groups take on this bill?"
- "What did Ms Müller say about funding? Include the time."
- "Write a press release from the results."

**Open in chat** continues the conversation as a regular one in the
[chat](/help/user/chat).

## Sharing {#share}

**Share** opens **Share transcript**:

- **With workspace members:** enter a member's email address and click **Grant
  access**. **People with access** lists and removes access.
- **Read-only link:** **Create link** makes a link anyone can use to read the
  transcript – even during a running live session. **Turn off** invalidates the
  link, **New link** replaces it.

## Exporting {#export}

**Export** downloads the transcript. Choose the **File format** – PDF, Word,
Markdown, **Plain text**, **Subtitles (.srt)**, WebVTT or JSON. For PDF, Word,
Markdown and plain text you also decide which parts of the summary to include
(overview, chapters, topics, action items). More options:

- **Highlight speaker names** (PDF, Word, Markdown)
- Edit paragraphs or **Leave out** them before downloading – the original stays
  unchanged.
- **Remember for next time** saves your choices.

For Bundestag sittings you can also export single topics, see
[Bundestag](/help/user/bundestag#topic-list).

## Keeping things tidy

Mark finished sessions with **Mark as done**. The menu in the side bar archives,
restores or deletes sessions. Transcripts are also available in **Storage**.
