import type { Locale } from "./i18n/locale.ts"

/**
 * The in-app help. Articles are Markdown files under
 * `public/help-content/<locale>/<section>/<slug>.md`, one per language, so they
 * can be edited without touching code. This manifest lists them in reading order
 * and says who sees each section. Titles and summaries are English translation
 * keys (see lib/i18n/de.ts).
 */

export type HelpSectionId = "user" | "owner" | "admin"

export type HelpSection = {
  id: HelpSectionId
  title: string
  description: string
}

export type HelpArticle = {
  /** "<section>/<slug>", also the address below /help. */
  id: string
  section: HelpSectionId
  title: string
  summary: string
  /** Shown only while this optional module is on. */
  module?: "bundestag"
}

export const helpSections: HelpSection[] = [
  {
    id: "user",
    title: "Using JustAI",
    description: "Chat, Git, transcription, the Bundestag, storage and agents.",
  },
  {
    id: "owner",
    title: "Managing a workspace",
    description: "Members, AI models, tools, defaults and limits.",
  },
  {
    id: "admin",
    title: "Running the platform",
    description: "Users, sign-in, platform controls, monitoring and backup.",
  },
]

export const helpArticles: HelpArticle[] = [
  {
    id: "user/getting-started",
    section: "user",
    title: "Getting started",
    summary: "Signing in, navigation, workspaces and roles.",
  },
  {
    id: "user/bundestag",
    section: "user",
    title: "Bundestag",
    summary:
      "Record sittings, capture selected topics, find past debates and subscribe to topics.",
    module: "bundestag",
  },
  {
    id: "user/live-transcription",
    section: "user",
    title: "Live transcription",
    summary: "Microphone, browser tab, livestream or meeting bot.",
  },
  {
    id: "user/video-transcription",
    section: "user",
    title: "Video transcription",
    summary: "Upload recordings and have them transcribed.",
  },
  {
    id: "user/transcripts",
    section: "user",
    title: "Working with transcripts",
    summary: "Speakers, summaries, asking the AI, sharing and exporting.",
  },
  {
    id: "user/chat",
    section: "user",
    title: "Chat",
    summary: "Models, attachments, tools, web search, image studio and voice.",
  },
  {
    id: "user/git",
    section: "user",
    title: "Git repositories",
    summary:
      "Connect GitHub or GitLab and ask the chat about repositories, issues, pull requests and code.",
  },
  {
    id: "user/mattermost",
    section: "user",
    title: "Mattermost",
    summary:
      "Connect Mattermost and let the chat post to channels, direct messages and threads after your approval.",
  },
  {
    id: "user/prompts",
    section: "user",
    title: "Prompt library",
    summary: "Save prompts, fill in blanks and share them with your workspace.",
  },
  {
    id: "user/storage-and-templates",
    section: "user",
    title: "Storage, knowledge and templates",
    summary: "Store files, cite them in the chat and fill document templates.",
  },
  {
    id: "user/tools",
    section: "user",
    title: "Tools",
    summary:
      "Redact, pseudonymize, compare and recognize the text of documents.",
  },
  {
    id: "user/agents",
    section: "user",
    title: "Agents",
    summary: "Tasks, approvals and routines.",
  },
  {
    id: "user/profile",
    section: "user",
    title: "Profile, notifications and privacy",
    summary: "Notifications, devices, retention and data export.",
  },
  {
    id: "user/voice-devices",
    section: "user",
    title: "Voice devices",
    summary: "Talk to JustAI through a smart speaker.",
  },
  {
    id: "user/api",
    section: "user",
    title: "API access",
    summary: "Personal API tokens and the OpenAI-compatible API.",
  },
  {
    id: "owner/overview",
    section: "owner",
    title: "Overview for workspace owners",
    summary: "Owner and admin rights, and a checklist for a new workspace.",
  },
  {
    id: "owner/workspace-and-members",
    section: "owner",
    title: "Workspace and members",
    summary: "Create and name workspaces, add members and assign roles.",
  },
  {
    id: "owner/models-and-tools",
    section: "owner",
    title: "AI models and tools",
    summary:
      "Endpoints, MCP servers and shared Git repositories for the workspace.",
  },
  {
    id: "owner/defaults-and-limits",
    section: "owner",
    title: "Defaults, usage and limits",
    summary: "Chat defaults, analytics and monthly token limits.",
  },
  {
    id: "owner/data-and-lifecycle",
    section: "owner",
    title: "Data and lifecycle",
    summary: "Retention, archiving, transferring and deleting.",
  },
  {
    id: "admin/overview",
    section: "admin",
    title: "Overview for platform admins",
    summary: "Structure of the platform admin, roles and a checklist.",
  },
  {
    id: "admin/users-and-workspaces",
    section: "admin",
    title: "Users and workspaces",
    summary: "Accounts, platform admins, sessions and workspaces.",
  },
  {
    id: "admin/sign-in-and-email",
    section: "admin",
    title: "Sign-in and e-mail",
    summary: "Password sign-in, OIDC single sign-on and SMTP.",
  },
  {
    id: "admin/platform-controls",
    section: "admin",
    title: "Platform controls",
    summary: "Features, optional modules, maintenance mode and announcements.",
  },
  {
    id: "admin/models-and-integrations",
    section: "admin",
    title: "AI models and integrations",
    summary: "Global endpoints, global MCP servers and platform defaults.",
  },
  {
    id: "admin/transcription-operations",
    section: "admin",
    title: "Running transcription",
    summary: "Endpoints, workers, Bundestag streams and troubleshooting.",
  },
  {
    id: "admin/monitoring-and-backup",
    section: "admin",
    title: "Monitoring and backup",
    summary: "Health, analytics, audit, storage, backup and restore.",
  },
]

export type HelpAudience = {
  /** The role in the active workspace, if any. */
  workspaceRole?: string | null
  platformAdmin?: boolean
  bundestagEnabled?: boolean
}

/** The sections this person sees: owners and admins get theirs, platform admins all. */
export function visibleHelpSections(audience: HelpAudience): HelpSection[] {
  return helpSections.filter(
    (section) =>
      section.id === "user" ||
      audience.platformAdmin === true ||
      (section.id === "owner" &&
        (audience.workspaceRole === "owner" ||
          audience.workspaceRole === "admin"))
  )
}

export function visibleHelpArticles(audience: HelpAudience): HelpArticle[] {
  const sections = new Set(visibleHelpSections(audience).map(({ id }) => id))
  return helpArticles.filter(
    (article) =>
      sections.has(article.section) &&
      (article.module !== "bundestag" || audience.bundestagEnabled === true)
  )
}

export function findHelpArticle(id: string | null | undefined) {
  return id ? helpArticles.find((article) => article.id === id) : undefined
}

/** The in-app address of an article, optionally at one of its headings. */
export function helpPath(articleId?: string | null, anchor?: string) {
  if (!articleId) return "/help"
  return `/help/${articleId}${anchor ? `#${anchor}` : ""}`
}

/** Where the Markdown of an article is served from. */
export function helpContentURL(locale: Locale, articleId: string) {
  return `/help-content/${locale}/${articleId}.md`
}

const explicitHeadingId = /\s*\{#([a-z0-9-]+)\}\s*$/

/**
 * A heading's anchor and visible text. `## Title {#anchor}` sets a stable anchor
 * that is the same in every language; other headings get one from their text.
 */
export function headingAnchor(text: string): { id: string; text: string } {
  const explicit = explicitHeadingId.exec(text)
  if (explicit) {
    return { id: explicit[1], text: text.replace(explicitHeadingId, "") }
  }
  const id = text
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
  return { id, text }
}
