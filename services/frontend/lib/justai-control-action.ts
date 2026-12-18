import { parseToolResult } from "./file-result-logic.ts"

/** Persisted tool output is untrusted: only known in-app destinations are links. */
export function parseJustAIAction(value: unknown) {
  const parsed = parseToolResult(value)
  if (!parsed || typeof parsed !== "object") return null
  const action = (parsed as Record<string, unknown>).action
  if (!action || typeof action !== "object") return null
  const { href, title, description } = action as Record<string, unknown>
  if (
    typeof href !== "string" ||
    typeof title !== "string" ||
    !href.startsWith("/") ||
    href.startsWith("//")
  )
    return null
  const url = new URL(href, "https://justai.invalid")
  // A Bundestag sitting or agenda item opened or planned from chat.
  if (
    url.origin === "https://justai.invalid" &&
    /^\/bundestag\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      url.pathname
    ) &&
    !url.search &&
    !url.hash
  )
    return {
      href: url.pathname,
      title,
      description: typeof description === "string" ? description : "",
    }
  const tabs: Record<string, string[]> = {
    "/": [],
    "/agents": ["tasks", "approvals", "routines", "agents"],
    "/knowledge": [],
    "/templates": [],
    "/live-transcription": [],
    "/video-transcription": [],
    "/bundestag": ["find", "upcoming"],
    "/profile": [],
    "/workspace-settings": [
      "workspace",
      "endpoints",
      "mcp",
      "git",
      "mattermost",
      "members",
      "privacy",
      "lifecycle",
    ],
    "/admin": [
      "overview",
      "users",
      "workspaces",
      "endpoints",
      "mcp",
      "controls",
      "authentication",
      "email",
      "services",
      "transcription",
      "announcements",
      "health",
      "analytics",
      "audit",
      "storage",
      "backup",
    ],
  }
  if (
    url.origin !== "https://justai.invalid" ||
    !(url.pathname in tabs) ||
    url.hash
  )
    return null
  for (const [key, val] of url.searchParams) {
    if (key === "tab" && tabs[url.pathname].includes(val)) continue
    if (
      key === "create" &&
      val === "1" &&
      url.pathname === "/live-transcription"
    )
      continue
    return null
  }
  return {
    href: url.pathname + url.search,
    title,
    description: typeof description === "string" ? description : "",
  }
}
