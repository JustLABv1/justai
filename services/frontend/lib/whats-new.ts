/**
 * "What's new": short notes on new features, shown in the sidebar until read.
 *
 * Add an entry here in the same change that ships the feature. Titles, texts and
 * link labels are English translation keys (see lib/i18n/de.ts); the details
 * belong in a help article the entry links to. Never reuse or rename an id: the
 * server remembers which ids a user has read.
 */

export type WhatsNewFeature =
  "apiAccess" | "bundestag" | "chatgpt" | "speakerLibrary"

export type WhatsNewEntry = {
  /** Stable and unique, "<yyyy>-<mm>-<slug>". */
  id: string
  /** Release day, "yyyy-mm-dd". Entries older than an account count as read. */
  publishedAt: string
  title: string
  summary: string
  /** "admin" entries are for platform administrators only. */
  audience: "everyone" | "admin"
  /** Shown only while this opt-in platform feature is on. */
  requires?: WhatsNewFeature
  /** Where to try it, for example a profile tab. */
  action?: { label: string; href: string }
  /** The help article with the details. */
  helpArticle?: string
}

export const whatsNewEntries: WhatsNewEntry[] = [
  {
    id: "2026-12-voice-devices-home",
    publishedAt: "2026-12-25",
    title: "Voice devices at home",
    summary:
      "Voice devices now speak your reminders, send answers to your phone and can tell who is talking once they have learnt a voice.",
    audience: "everyone",
    action: { label: "Open voice devices", href: "/profile?tab=devices" },
    helpArticle: "user/voice-devices",
  },
  {
    id: "2026-12-voice-devices",
    publishedAt: "2026-12-24",
    title: "Talk to JustAI through a smart speaker",
    summary:
      "Connect a voice device with the code on its screen. It answers with your models and tools, and you choose its voice and language in your profile.",
    audience: "everyone",
    action: { label: "Add a voice device", href: "/profile?tab=devices" },
    helpArticle: "user/voice-devices",
  },
  {
    id: "2026-12-chat-control",
    publishedAt: "2026-12-22",
    title: "More control over your chats",
    summary:
      "Long chats keep their thread because older messages are summarized. Watch the model think and choose how long it does, start a temporary chat that is not kept, and export a chat as Markdown or PDF.",
    audience: "everyone",
    helpArticle: "user/chat",
  },
  {
    id: "2026-12-storage-admin",
    publishedAt: "2026-12-18",
    title: "See and clean up your storage",
    summary:
      "The new Storage page shows how much space recordings, videos and the database take up, per workspace too. It finds files left behind by deleted transcriptions and removes them when you say so.",
    audience: "admin",
    action: { label: "Open storage", href: "/admin?tab=storage" },
    helpArticle: "admin/monitoring-and-backup",
  },
  {
    id: "2026-12-speaker-library",
    publishedAt: "2026-12-17",
    title: "Recognise voices across your transcripts",
    summary:
      "The speaker library remembers voices: save a person once and JustAI suggests or fills in their name in later video and live transcripts. A person's History shows everything they said in transcripts you can read, and you can ask the chat about it.",
    audience: "everyone",
    requires: "speakerLibrary",
    action: { label: "Open speaker library", href: "/speaker-library" },
    helpArticle: "user/transcripts",
  },
  {
    id: "2026-12-speaker-library-admin",
    publishedAt: "2026-12-17",
    title: "Speaker library for your platform",
    summary:
      "Recurring voices can be recognised in transcripts with Pyannote. It is off until you turn it on in the platform controls. The Bundestag library is shared by all workspaces: import speeches from the Bundestag Mediathek once or every night, and calibrate the thresholds there.",
    audience: "admin",
    action: {
      label: "Open platform controls",
      href: "/admin?tab=controls",
    },
    helpArticle: "user/transcripts",
  },
  {
    id: "2026-12-prompt-library",
    publishedAt: "2026-12-11",
    title: "Your prompt library",
    summary:
      "Save prompts you use often and type / in any chat to insert one. Add blanks like {{language}} to fill in each time, and share good prompts with your workspace.",
    audience: "everyone",
    action: { label: "Open prompts", href: "/prompts" },
    helpArticle: "user/prompts",
  },
  {
    id: "2026-12-mattermost-messages",
    publishedAt: "2026-12-10",
    title: "Send Mattermost messages from the chat",
    summary:
      "Connect your Mattermost account and ask the chat to post a summary, an update or an answer to a channel, a person or a thread. You read and approve every message before it is sent.",
    audience: "everyone",
    action: {
      label: "Connect Mattermost",
      href: "/workspace-settings?tab=mattermost",
    },
    helpArticle: "user/mattermost",
  },
  {
    id: "2026-12-git-repositories",
    publishedAt: "2026-12-09",
    title: "Your Git repositories in the chat",
    summary:
      "Connect GitHub or GitLab, including your own GitLab, and ask the chat about issues, merge requests, commits and code. Type @ to pick a repository. If you allow it, the chat can also create issues, comment, commit to a new branch and open merge requests, each after your approval.",
    audience: "everyone",
    action: {
      label: "Connect GitHub or GitLab",
      href: "/workspace-settings?tab=git",
    },
    helpArticle: "user/git",
  },
  {
    id: "2026-12-api-tokens",
    publishedAt: "2026-12-09",
    title: "Use JustAI from your own tools",
    summary:
      "Create a personal API token in your profile and connect scripts, n8n or any OpenAI-compatible app to the AI models of your workspace. You can see each token's usage there too.",
    audience: "everyone",
    requires: "apiAccess",
    action: { label: "Create an API token", href: "/profile?tab=api" },
    helpArticle: "user/api",
  },
  {
    id: "2026-12-api-access-admin",
    publishedAt: "2026-12-09",
    title: "API access for your platform",
    summary:
      "Users can connect their own tools through an OpenAI-compatible API with personal tokens. It is off until you turn on API access in the platform controls; afterwards you can see and revoke every token under API tokens.",
    audience: "admin",
    action: {
      label: "Open platform controls",
      href: "/admin?tab=controls",
    },
    helpArticle: "admin/platform-controls",
  },
  {
    id: "2026-12-in-app-help",
    publishedAt: "2026-12-09",
    title: "Help inside JustAI",
    summary:
      "Guides for everything you can do, for your role, are now in the left bar under Help. On many pages, the question mark at the top right opens the matching article.",
    audience: "everyone",
    action: { label: "Open help", href: "/help" },
  },
]

export type WhatsNewAudience = {
  platformAdmin?: boolean
  features?: Partial<Record<WhatsNewFeature, boolean>>
}

export type WhatsNewState = {
  seenIds: string[]
  accountCreatedAt: string
}

/** The entries this person may see, newest first. */
export function visibleWhatsNew(
  audience: WhatsNewAudience,
  entries: WhatsNewEntry[] = whatsNewEntries
): WhatsNewEntry[] {
  return entries
    .filter(
      (entry) =>
        (entry.audience === "everyone" || audience.platformAdmin === true) &&
        (!entry.requires || audience.features?.[entry.requires] === true)
    )
    .map((entry, index) => ({ entry, index }))
    .sort(
      (a, b) =>
        b.entry.publishedAt.localeCompare(a.entry.publishedAt) ||
        a.index - b.index
    )
    .map(({ entry }) => entry)
}

/**
 * Unread: not opened yet, and released on or after the day the account was made
 * (an entry from the account's first day still counts, since the release may
 * have been later that day).
 */
export function isWhatsNewUnread(entry: WhatsNewEntry, state: WhatsNewState) {
  if (state.seenIds.includes(entry.id)) return false
  const created = Date.parse(state.accountCreatedAt)
  if (Number.isNaN(created)) return true
  const endOfRelease = Date.parse(`${entry.publishedAt}T23:59:59.999Z`)
  return endOfRelease >= created
}

export function unreadWhatsNew(
  entries: WhatsNewEntry[],
  state: WhatsNewState | null
): WhatsNewEntry[] {
  return state ? entries.filter((entry) => isWhatsNewUnread(entry, state)) : []
}
