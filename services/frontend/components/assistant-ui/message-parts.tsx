"use client"

import { Spinner } from "@/components/panelui/spinner"
import { useTranslations } from "@/components/locale-provider"
import { JustAIActionCard } from "./justai-action-card"
import { TranscriptionCard } from "./transcription-card"
import { MentionMessageText } from "./composer-mention"
import { MCPActionCard } from "./mcp-action-card"
import Image from "next/image"
import Link from "next/link"
import { Children, useMemo, useState, type ReactNode } from "react"
import {
  BrainCircuit,
  Check,
  ChevronDown,
  CircleAlert,
  ExternalLink,
  FileText,
  Files,
  ListCollapse,
  Quote,
  ShieldCheck,
  X,
} from "lucide-react"
import {
  groupPartByType,
  MessagePrimitive,
  useAui,
  useAuiState,
  type GroupByContext,
  type PartState,
  type EnrichedPartState,
} from "@assistant-ui/react"

import { parseMCPResultImages } from "@/lib/file-result-logic"
import { CodeRunCard } from "@/components/assistant-ui/code-run-card"
import { AssistantMarkdown } from "@/components/assistant-ui/markdown-text"
import { Citations, type CitationSource } from "@/components/panelui/citations"
import { AssistantSource } from "@/components/assistant-ui/sources"
import {
  GeneratedFileCard,
  GeneratedImageCard,
  ToolResultContent,
} from "@/components/assistant-ui/tool-fallback"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { CompactMarkdown } from "@/components/ui/compact-markdown"
import {
  ToolCallsSection,
  type ToolCallEntry,
} from "@/components/ui/tool-calls-section"
import { cn } from "@/lib/utils"
import { formatToolName } from "@/lib/utils/tool-icons"
import { RegisterMCPApprovals } from "@/components/assistant-ui/mcp-approval-context"
import { api } from "@/lib/api"

type RetrievalStatus = {
  status?: string
  query?: string
  citationCount?: number
  sourceCount?: number
  passageCount?: number
  mode?: string
  error?: string
}

function RetrievalStatusPart({ data }: { data: unknown }) {
  const { t } = useTranslations()

  const value = (data ?? {}) as RetrievalStatus
  const status = value.status ?? "started"
  // Keep recognizing the previous mode name so messages persisted before the
  // rename continue to render with the enhanced-context treatment.
  const deepContext =
    value.mode === "deep-context" || value.mode === "repository-analysis"
  // Retrieval is background plumbing. Once it succeeds, the source cards are
  // the useful, auditable result; a second "Grounding ready" badge only adds
  // noise next to MCP/tool activity. Keep transient progress and failures.
  if (status === "completed" || status === "disabled") return null

  const label =
    status === "failed"
      ? t("Knowledge search unavailable")
      : deepContext
        ? t("Analyzing deeper context…")
        : t("Searching context…")

  return (
    <div
      className={cn(
        "my-2 inline-flex max-w-full items-center gap-2 rounded-full border border-transparent bg-muted/50 px-3 py-1.5 text-xs text-muted-foreground",
        status === "failed" && "border-destructive/30 text-destructive"
      )}
      title={
        value.query ? t("Query: {value0}", { value0: value.query }) : undefined
      }
    >
      {status === "started" ? (
        <Spinner className="size-3.5" aria-hidden="true" />
      ) : (
        <FileText className="size-3.5" aria-hidden="true" />
      )}
      <span>{label}</span>
      {value.error && <span className="truncate">· {value.error}</span>}
    </div>
  )
}

function HistorySummaryPart({ data }: { data: unknown }) {
  const { t } = useTranslations()
  const running = useAuiState(
    (state) => state.message.status?.type === "running"
  )
  const { status, count } = (data ?? {}) as { status?: string; count?: number }
  if (status === "started" && !running) return null

  return (
    <div
      className="my-2 flex max-w-full items-center gap-2 text-xs text-muted-foreground"
      role="status"
      title={
        status === "completed"
          ? t(
              "The model reads a summary instead of these messages. Your chat stays complete."
            )
          : undefined
      }
    >
      {status === "started" ? (
        <Spinner className="size-3.5" aria-hidden="true" />
      ) : (
        <ListCollapse className="size-3.5 shrink-0" aria-hidden="true" />
      )}
      <span>
        {status === "started"
          ? t("Summarizing older messages…")
          : status === "completed"
            ? t("{value0} older messages summarized", { value0: count ?? 0 })
            : t(
                "Older messages could not be summarized. This answer only considers the latest ones."
              )}
      </span>
    </div>
  )
}

function AssistantErrorPart({ data }: { data: unknown }) {
  const { t } = useTranslations()

  const value = data as { message?: unknown } | null
  const message =
    value && typeof value.message === "string"
      ? t(value.message)
      : t("The assistant could not complete this response.")

  return (
    <Alert className="my-2 max-w-4xl" variant="destructive">
      <CircleAlert aria-hidden="true" />
      <AlertDescription className="break-words whitespace-pre-wrap text-destructive/90">
        {message}
      </AlertDescription>
    </Alert>
  )
}

type AgentRunPartData = {
  runId?: unknown
  status?: unknown
  approvalId?: unknown
  action?: unknown
  argumentHash?: unknown
  expiresAt?: unknown
}

function AgentRunPart({ data }: { data: unknown }) {
  const { t, locale } = useTranslations()

  const value = (data ?? {}) as AgentRunPartData
  const runId = typeof value.runId === "string" ? value.runId : ""
  const status = typeof value.status === "string" ? value.status : "running"
  const approvalId =
    typeof value.approvalId === "string" ? value.approvalId : ""
  const argumentHash =
    typeof value.argumentHash === "string" ? value.argumentHash : ""
  const [decision, setDecision] = useState<"approved" | "rejected" | null>(null)
  const [error, setError] = useState("")
  const [busy, setBusy] = useState(false)
  const action = value.action
  const actionText =
    action === undefined
      ? ""
      : typeof action === "string"
        ? action
        : JSON.stringify(action, null, 2)

  async function decide(next: "approved" | "rejected") {
    if (!runId || !approvalId || busy) return
    setBusy(true)
    setError("")
    try {
      await api.post(
        `/api/v1/agent-runs/${runId}/approvals/${approvalId}/decision`,
        { decision: next, argumentHash }
      )
      setDecision(next)
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "The approval decision could not be saved."
      )
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="my-2 w-full max-w-2xl rounded-xl border border-primary/30 bg-primary/[0.03] p-3 text-xs">
      <div className="flex items-start gap-2">
        <ShieldCheck
          className="mt-0.5 size-4 text-primary"
          aria-hidden="true"
        />
        <div className="min-w-0 flex-1">
          <p className="font-medium text-foreground">
            {status === "waiting_approval"
              ? t("Agent action needs approval")
              : t("Agent run")}
          </p>
          <p className="mt-0.5 text-muted-foreground">
            {status.replaceAll("_", " ")}
            {typeof value.expiresAt === "string"
              ? t(" · expires {value0}", {
                  value0: new Date(value.expiresAt).toLocaleString(locale),
                })
              : ""}
          </p>
        </div>
        {runId && (
          <Link
            className="inline-flex items-center gap-1 text-primary hover:underline"
            href={`/agents?tab=tasks&run=${runId}`}
          >
            {t("Open run")}{" "}
            <ExternalLink className="size-3" aria-hidden="true" />
          </Link>
        )}
      </div>
      {actionText && (
        <pre className="mt-3 max-h-32 overflow-auto rounded-lg bg-muted/60 p-2 whitespace-pre-wrap">
          {actionText}
        </pre>
      )}
      {argumentHash && (
        <p className="mt-2 text-[10px] break-all text-muted-foreground">
          {t("Exact action hash:")} {argumentHash}
        </p>
      )}
      {approvalId && !decision && status === "waiting_approval" && (
        <div className="mt-3 flex justify-end gap-2">
          <Button
            disabled={busy}
            onClick={() => void decide("rejected")}
            size="sm"
            type="button"
            variant="outline"
          >
            <X data-icon="inline-start" aria-hidden="true" /> {t("Reject")}
          </Button>
          <Button
            disabled={busy}
            onClick={() => void decide("approved")}
            size="sm"
            type="button"
            variant="default"
          >
            <Check data-icon="inline-start" aria-hidden="true" />{" "}
            {t("Approve exact action")}
          </Button>
        </div>
      )}
      {decision && (
        <p className="mt-2 text-primary">
          {decision === "approved" ? t("Approved") : t("Rejected")}
          {t(". The durable run will continue or close accordingly.")}
        </p>
      )}
      {error && <p className="mt-2 text-destructive">{t(error)}</p>}
    </div>
  )
}

function ReasoningPart({ text }: { text: string }) {
  // Providers mark their headings with ** and use no other formatting.
  return (
    <div className="whitespace-pre-wrap">
      {text
        .trim()
        .split(/\*\*(.+?)\*\*/)
        .map((piece, index) =>
          index % 2 ? (
            <strong className="font-medium text-foreground" key={index}>
              {piece}
            </strong>
          ) : (
            piece
          )
        )}
    </div>
  )
}

/** The model's thinking: open while it thinks, folded once it answers. */
function ReasoningBlock({
  running,
  children,
}: {
  running: boolean
  children: ReactNode
}) {
  const { t } = useTranslations()
  const [chosen, setChosen] = useState<boolean | null>(null)
  const open = chosen ?? running

  return (
    <div className="my-1 text-xs leading-5 text-muted-foreground">
      <button
        aria-expanded={open}
        className="flex h-8 items-center gap-1.5 rounded-md hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
        onClick={() => setChosen(!open)}
        type="button"
      >
        <BrainCircuit className="size-4" aria-hidden="true" />
        {t("Thought process")}
        <ChevronDown
          aria-hidden="true"
          className={cn("size-3.5 transition-transform", !open && "-rotate-90")}
        />
      </button>
      {open && (
        // Reversed, the box follows the newest line while text arrives.
        <div
          className={cn(
            "flex max-h-64 overflow-y-auto rounded-xl bg-muted/50 px-3 py-2",
            running ? "flex-col-reverse" : "flex-col"
          )}
        >
          <div className="flex flex-col gap-2">{children}</div>
        </div>
      )}
    </div>
  )
}

type ToolCallPart = Extract<PartState, { type: "tool-call" }>

const toolLabelsMessages: Record<string, string> = {
  get_justai_help: "JustAI help",
  list_justai_tools: "Available tools",
  navigate_justai: "Open JustAI page",
  start_live_transcription: "Set up live transcription",
  start_video_transcription: "Set up video transcription",
  get_transcription: "Read transcript",
  set_reminder: "Set reminder",
  list_reminders: "List reminders",
  cancel_reminder: "Cancel reminder",
  notify_user: "Send notification",
  update_transcription_topics: "Change topic selection",
  rename_transcription_speaker: "Name speaker",
  speaker_library_search: "Search speaker library",
  speaker_archive_search: "Search speeches",
  correct_transcript: "Correct transcript",
  correct_transcription_topic: "Correct agenda item",
  bundestag_upcoming_sittings: "Coming Bundestag sittings",
  bundestag_search_debates: "Search Bundestag debates",
  bundestag_sitting_agenda: "Read sitting agenda",
  bundestag_open_debate: "Open debate",
  bundestag_schedule_recording: "Plan Bundestag recording",
  bundestag_subscribe_topics: "Subscribe to topics",
  bundestag_list_subscriptions: "List topic subscriptions",
  bundestag_my_sittings: "List my sittings",
  web_search: "Web search",
  browse_url: "Browse URL",
  generate_image: "Generate image",
  edit_image: "Edit image",
  create_pdf: "Create PDF",
  create_file: "Create file",
  run_code: "Run code",
  list_templates: "Find templates",
  read_template: "Read template",
  fill_template: "Fill template",
  git_list_repositories: "List Git repositories",
  git_search_issues: "Search issues and pull requests",
  git_get_issue: "Read issue or pull request",
  git_list_commits: "List commits",
  git_get_commit: "Read commit",
  git_read_path: "Read repository file",
  git_search_code: "Search code",
  git_create_issue: "Create issue",
  git_comment: "Comment on issue or pull request",
  git_update_issue: "Update issue or pull request",
  git_create_branch: "Create branch",
  git_commit_files: "Commit files",
  git_create_pull_request: "Open pull or merge request",
  git_link_issues: "Link issues",
  mattermost_list_channels: "List Mattermost channels",
  mattermost_send_message: "Send Mattermost message",
}

/**
 * The host a built-in git_* call ran on: from its result, else from a
 * repository URL or host argument. GitHub connections only exist for
 * github.com, every other host is a GitLab.
 */
function gitToolCategory(inputs?: Record<string, unknown>, result?: unknown) {
  let host: unknown
  try {
    const parsed: unknown =
      typeof result === "string" ? JSON.parse(result) : result
    if (parsed && typeof parsed === "object") {
      host = (parsed as { host?: unknown }).host
    }
  } catch {
    // A plain-text result (for example an error) names no host.
  }
  if (typeof host !== "string" || !host) {
    const repository = inputs?.repository
    if (typeof repository === "string" && /^https?:\/\//i.test(repository)) {
      try {
        host = new URL(repository).host
      } catch {
        host = undefined
      }
    }
  }
  if ((typeof host !== "string" || !host) && typeof inputs?.host === "string") {
    host = inputs.host
  }
  if (typeof host !== "string" || !host.trim()) return "git"
  const normalized = host.trim().toLowerCase()
  if (normalized === "github" || /(^|\.)github\.com(\/|$)/.test(normalized)) {
    return "github"
  }
  return "gitlab"
}

function toolCategory(
  toolName: string,
  serverName?: string,
  inputs?: Record<string, unknown>,
  result?: unknown
) {
  if (!serverName && toolName.startsWith("git_")) {
    return gitToolCategory(inputs, result)
  }
  if (!serverName && toolName.startsWith("mattermost_")) return "mattermost"
  if (
    !serverName &&
    [
      "get_justai_help",
      "list_justai_tools",
      "navigate_justai",
      "start_live_transcription",
      "start_video_transcription",
      "get_transcription",
      "set_reminder",
      "list_reminders",
      "cancel_reminder",
      "update_transcription_topics",
      "rename_transcription_speaker",
      "speaker_library_search",
      "speaker_archive_search",
      "correct_transcript",
    ].includes(toolName)
  )
    return "justai"
  if (!serverName && toolName.startsWith("bundestag_")) return "bundestag"
  const provider = `${serverName ?? ""} ${toolName}`.toLowerCase()
  if (provider.includes("github")) return "github"
  if (provider.includes("gitlab")) return "gitlab"
  if (toolName === "web_search") return "web_search"
  if (toolName === "browse_url") return "browse_url"
  if (toolName === "generate_image") return "generate_image"
  if (toolName === "edit_image") return "edit_image"
  if (
    toolName === "create_pdf" ||
    toolName === "create_file" ||
    toolName === "fill_template"
  )
    return "documents"
  if (toolName.toLowerCase().includes("memory")) return "memory"
  return "integrations"
}

function formatMCPToolName(toolName: string) {
  const normalized = toolName
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[_-]+/g, " ")
    .trim()
  if (!normalized) return "MCP tool"
  return normalized
    .split(/\s+/)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join(" ")
}

/**
 * What a call does, as shown in its approval request. A topic correction names the
 * item, where it begins and the quoted call, so the user can check it before allowing.
 */
function toolMessage(
  label: string,
  toolName: string,
  inputs: Record<string, unknown> | undefined,
  t: (key: string, values?: Record<string, string | number>) => string
) {
  if (!inputs) return label
  const text = (key: string) =>
    typeof inputs[key] === "string" ? (inputs[key] as string).trim() : ""
  if (toolName === "mattermost_send_message") {
    const user = text("user")
    const target =
      text("channel") ||
      (user && !user.startsWith("@") ? `@${user}` : user) ||
      (text("replyTo") && t("reply in thread"))
    return target ? `${label}: ${target}` : label
  }
  if (toolName !== "correct_transcription_topic") return label
  const topic = text("topic")
  const start = text("start")
  if (!topic || !start) return label
  const end = text("end")
  const quote = text("quote")
  const range = end
    ? t("{value0} from {value1} to {value2}", {
        value0: topic,
        value1: start,
        value2: end,
      })
    : t("{value0} from {value1}", { value0: topic, value1: start })
  return quote ? `${label}: ${range} · „${quote}“` : `${label}: ${range}`
}

function toolLabel(toolName: string, rawToolName?: string) {
  if (rawToolName) return formatMCPToolName(rawToolName)
  return toolLabelsMessages[toolName] ?? formatToolName(toolName)
}

function justAIToolMetadata(part: ToolCallPart) {
  const rawMetadata = part.providerMetadata?.justai
  if (!rawMetadata || typeof rawMetadata !== "object") return {}
  const metadata = rawMetadata as {
    serverName?: unknown
    toolName?: unknown
    iconUrl?: unknown
  }
  return {
    serverName:
      typeof metadata.serverName === "string" ? metadata.serverName : undefined,
    toolName:
      typeof metadata.toolName === "string" ? metadata.toolName : undefined,
    iconUrl:
      typeof metadata.iconUrl === "string" ? metadata.iconUrl : undefined,
  }
}

function parseToolInputs(
  part: ToolCallPart
): Record<string, unknown> | undefined {
  if (part.args && typeof part.args === "object" && !Array.isArray(part.args)) {
    return part.args as Record<string, unknown>
  }

  const argsText = part.argsText.trim()
  if (!argsText) return undefined

  try {
    const parsed = JSON.parse(argsText) as unknown
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>
    }
  } catch {
    // Arguments can still be incomplete while the model is streaming.
  }

  return { raw: argsText }
}

function formatToolValue(value: unknown) {
  if (typeof value === "string") return value
  try {
    return JSON.stringify(value, null, 2)
  } catch {
    return String(value)
  }
}

function toolCallStatus(
  part: ToolCallPart,
  threadIsRunning: boolean
): ToolCallEntry["status"] {
  if (
    part.approval?.resolution === "cancelled" ||
    part.approval?.resolution === "expired"
  ) {
    return "cancelled"
  }
  if (
    part.approval &&
    part.approval.approved === undefined &&
    !part.approval.resolution
  ) {
    return "waiting"
  }
  if (part.isError || part.status.type === "incomplete") return "failed"
  if (
    part.status.type === "running" ||
    (threadIsRunning &&
      part.status.type === "requires-action" &&
      part.approval?.approved === true)
  ) {
    return "running"
  }
  if (
    part.status.type === "requires-action" &&
    part.approval?.approved !== undefined
  ) {
    return "failed"
  }
  if (part.status.type === "requires-action") return "waiting"
  return "completed"
}

function toolCallError(part: ToolCallPart) {
  if (part.status.type !== "incomplete" || part.status.error === undefined) {
    return undefined
  }
  return formatToolValue(part.status.error)
}

function ToolActivityGroup({ indices }: { indices: readonly number[] }) {
  const { t } = useTranslations()

  const aui = useAui()
  const messageId = useAuiState((state) => state.message.id)
  const messageParts = useAuiState((state) => state.message.parts)
  const threadIsRunning = useAuiState((state) => state.thread.isRunning)
  const toolCalls = useMemo(
    () =>
      indices.flatMap((index): ToolCallEntry[] => {
        const part = messageParts[index]
        if (!part || part.type !== "tool-call") return []
        const displayMetadata = justAIToolMetadata(part)
        const inputs = parseToolInputs(part)

        return [
          {
            tool_name: part.toolName,
            tool_category: toolCategory(
              part.toolName,
              displayMetadata.serverName,
              inputs,
              part.result
            ),
            message: toolMessage(
              t(toolLabel(part.toolName, displayMetadata.toolName)),
              part.toolName,
              inputs,
              t
            ),
            show_category: true,
            tool_call_id: part.toolCallId,
            integration_name: displayMetadata.serverName,
            icon_url: displayMetadata.iconUrl,
            inputs,
            output:
              part.result === undefined ||
              ["generate_image", "edit_image", "run_code"].includes(
                part.toolName
              )
                ? undefined
                : formatToolValue(part.result),
            error: toolCallError(part),
            status: toolCallStatus(part, threadIsRunning),
            approval: part.approval,
            respondToApproval: (response) =>
              aui.message.part({ index }).respondToToolApproval(response),
          },
        ]
      }),
    [aui, indices, messageParts, threadIsRunning, t]
  )

  const generatedImages = useMemo(
    () =>
      indices.flatMap((index) => {
        const part = messageParts[index]
        if (part?.type === "tool-call" && !part.isError) {
          if (!["generate_image", "edit_image"].includes(part.toolName)) {
            return parseMCPResultImages(part.result).map((image, position) => ({
              id: `${part.toolCallId}-${position}`,
              isGenerating: false,
              value: { image: { url: image.url, mode: "generate" } },
            }))
          }
        }
        if (
          !part ||
          part.type !== "tool-call" ||
          !["generate_image", "edit_image"].includes(part.toolName)
        ) {
          return []
        }
        return [
          {
            id: part.toolCallId,
            isGenerating: toolCallStatus(part, threadIsRunning) === "running",
            value: part.result,
          },
        ]
      }),
    [indices, messageParts, threadIsRunning]
  )

  const waitingApprovals = useMemo(
    () => toolCalls.filter((call) => call.status === "waiting"),
    [toolCalls]
  )

  if (toolCalls.length === 0) return null

  return (
    <>
      <RegisterMCPApprovals
        approvals={waitingApprovals}
        messageId={messageId}
      />
      {toolCalls
        .reduce<Array<{ mcp: boolean; calls: ToolCallEntry[] }>>(
          (groups, call) => {
            const mcp = Boolean(
              call.integration_name ||
              call.approval ||
              call.tool_name.startsWith("mcp_")
            )
            const last = groups.at(-1)
            if (!mcp && last && !last.mcp) last.calls.push(call)
            else groups.push({ mcp, calls: [call] })
            return groups
          },
          []
        )
        .map((group) =>
          group.mcp ? (
            <MCPActionCard
              key={group.calls[0].tool_call_id}
              call={group.calls[0]}
            >
              <ToolResultContent
                toolName={group.calls[0].tool_name}
                value={group.calls[0].output}
              />
            </MCPActionCard>
          ) : (
            <ToolCallsSection
              key={group.calls[0].tool_call_id}
              approvalActions={false}
              className="mb-3 w-full max-w-2xl"
              toolCalls={group.calls}
              renderContent={(content, entry, kind) =>
                kind === "output" ? (
                  <ToolResultContent
                    toolName={entry.tool_name}
                    value={content}
                  />
                ) : (
                  <CompactMarkdown content={content} />
                )
              }
            />
          )
        )}
      {indices
        .map((index) => messageParts[index])
        .filter(
          (part) =>
            part?.type === "tool-call" &&
            part.toolName === "start_video_transcription" &&
            part.result !== undefined &&
            !part.isError
        )
        .map((part) =>
          part?.type === "tool-call" ? (
            <TranscriptionCard key={part.toolCallId} value={part.result} />
          ) : null
        )}
      {indices
        .map((index) => messageParts[index])
        .filter(
          (part) =>
            part?.type === "tool-call" &&
            [
              "navigate_justai",
              "start_live_transcription",
              // Bundestag tools return a button to the transcript or recording,
              // or to the setup when no recording can be reused yet.
              "bundestag_open_debate",
              "bundestag_schedule_recording",
              "bundestag_subscribe_topics",
            ].includes(part.toolName) &&
            part.result !== undefined &&
            !part.isError
        )
        .map((part) =>
          part?.type === "tool-call" ? (
            <JustAIActionCard key={part.toolCallId} value={part.result} />
          ) : null
        )}
      {generatedImages.map((image) => (
        <GeneratedImageCard
          isGenerating={image.isGenerating}
          key={image.id}
          value={image.value}
        />
      ))}
    </>
  )
}

/** Output, charts and files of the model's `run_code` calls. */
function CodeRuns() {
  const messageParts = useAuiState((state) => state.message.parts)
  const runs = useMemo(
    () =>
      messageParts.flatMap((part) =>
        part.type === "tool-call" &&
        part.toolName === "run_code" &&
        part.result !== undefined &&
        !part.isError &&
        part.status.type !== "incomplete"
          ? [
              {
                id: part.toolCallId,
                code:
                  typeof part.args?.code === "string"
                    ? part.args.code
                    : undefined,
                value: part.result,
              },
            ]
          : []
      ),
    [messageParts]
  )

  return runs.map((run) => (
    <CodeRunCard code={run.code} key={run.id} value={run.value} />
  ))
}

function GeneratedFiles() {
  const messageParts = useAuiState((state) => state.message.parts)
  const files = useMemo(
    () =>
      messageParts.flatMap((part) =>
        part.type === "tool-call" &&
        ["create_pdf", "create_file", "fill_template"].includes(
          part.toolName
        ) &&
        part.result !== undefined &&
        !part.isError &&
        part.status.type !== "incomplete"
          ? [{ id: part.toolCallId, value: part.result }]
          : []
      ),
    [messageParts]
  )

  return files.map((file) => (
    <GeneratedFileCard key={file.id} value={file.value} />
  ))
}

type SourcePart = Extract<PartState, { type: "source" }>

function SourceGroup({
  indices,
  suppressAutomatic = false,
}: {
  indices: readonly number[]
  suppressAutomatic?: boolean
}) {
  const { t } = useTranslations()

  const messageParts = useAuiState((state) => state.message.parts)
  const sourceParts = useMemo(
    () =>
      indices.flatMap((index): SourcePart[] => {
        const part = messageParts[index]
        if (part?.type !== "source") return []
        const metadata = part.providerMetadata?.justai as
          { contextOrigin?: string } | undefined
        if (suppressAutomatic && metadata?.contextOrigin === "automatic")
          return []
        return [part]
      }),
    [indices, messageParts, suppressAutomatic]
  )

  if (sourceParts.length === 0) return null
  const citations: CitationSource[] = sourceParts.map((part) => {
    const metadata = part.providerMetadata?.justai as
      { snippet?: string; locator?: string } | undefined
    return {
      id: part.id,
      title: part.title || t("Source"),
      url: part.url || undefined,
      site: part.url ? undefined : part.title || t("Workspace source"),
      icon: <FileText className="size-3.5" aria-hidden="true" />,
      quote: metadata?.snippet,
      kind: metadata?.locator,
    }
  })

  return (
    <Citations sources={citations} className="my-2 max-w-2xl gap-1.5">
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="mr-1 text-xs text-muted-foreground">
          {t("Sources provided")}
        </span>
        <Citations.Citation
          source={citations.map((source) => source.id)}
          tabIndex={0}
          aria-label={`${t("Sources provided")}: ${citations.map((source) => source.title).join(", ")}`}
          className="max-w-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        />
      </div>
      <details className="w-full text-xs">
        <summary className="flex w-fit cursor-pointer list-none items-center gap-1.5 rounded-md py-1 text-muted-foreground focus-visible:outline-2 focus-visible:outline-ring [&::-webkit-details-marker]:hidden">
          <Files className="size-3.5" aria-hidden="true" />
          <span>
            {t("sources")} · {sourceParts.length}
          </span>
          <ChevronDown className="size-3.5" aria-hidden="true" />
        </summary>
        <div className="flex flex-col gap-1 pt-1">
          {sourceParts.map((part) => (
            <AssistantSource key={part.id} {...part} />
          ))}
        </div>
      </details>
    </Citations>
  )
}

type AssistantGroupKey =
  "group-reasoning" | "group-tool" | "group-retrieval" | "group-sources"

const assistantGroupByType = groupPartByType<AssistantGroupKey>({
  reasoning: ["group-reasoning"],
  "tool-call": ["group-tool"],
  source: ["group-sources"],
})

const groupAssistantParts = (
  part: PartState,
  context: GroupByContext
): readonly AssistantGroupKey[] => {
  if (
    part.type === "data" &&
    (part.name === "retrieval-status" || part.name === "context-selection")
  ) {
    return ["group-retrieval"] as const
  }
  return assistantGroupByType(part, context)
}

function renderPart(part: EnrichedPartState, textClassName?: string) {
  switch (part.type) {
    case "text":
      return <AssistantMarkdown className={textClassName} />
    case "reasoning":
      return <ReasoningPart text={part.text} />
    case "source":
      return <AssistantSource {...part} />
    case "image":
      return (
        <div className="my-2 overflow-hidden rounded-xl bg-card">
          <Image
            alt={part.filename ?? "Attached image"}
            className="h-auto max-h-96 w-auto max-w-full object-contain"
            height={384}
            src={part.image}
            unoptimized
            width={512}
          />
          {part.filename && (
            <div className="border-t px-3 py-1.5 text-xs text-muted-foreground">
              {part.filename}
            </div>
          )}
        </div>
      )
    case "file":
      if (part.data.startsWith("justai-source:")) {
        return (
          <span className="my-2 inline-flex items-center gap-2 rounded-xl bg-card px-3 py-2 text-xs text-foreground">
            <FileText className="size-4" aria-hidden="true" />
            {part.filename ?? "Attached file"}
          </span>
        )
      }
      return (
        <a
          className="my-2 inline-flex items-center gap-2 rounded-xl bg-card px-3 py-2 text-xs text-foreground hover:bg-muted"
          download={part.filename}
          href={part.data}
          rel="noreferrer"
          target="_blank"
        >
          <FileText className="size-4" aria-hidden="true" />
          {part.filename ?? "Attached file"}
        </a>
      )
    case "data":
      return (
        part.dataRendererUI ??
        (part.name === "agent-run" ? (
          <AgentRunPart data={part.data} />
        ) : part.name === "retrieval-status" ? (
          <RetrievalStatusPart data={part.data} />
        ) : part.name === "history-summary" ? (
          <HistorySummaryPart data={part.data} />
        ) : part.name === "context-selection" ? null : part.name ===
          "justai-error" ? (
          <AssistantErrorPart data={part.data} />
        ) : null)
      )
    case "tool-call":
      return part.toolUI
    case "generative-ui":
      return (
        <div className="my-2 rounded-xl bg-card px-3 py-2 text-xs text-muted-foreground">
          <Quote className="mb-1 size-3.5" aria-hidden="true" />
          Structured result is available in this response.
        </div>
      )
    default:
      return null
  }
}

export function AssistantMessageParts() {
  const { t } = useTranslations()

  const parts = useAuiState((state) => state.message.parts)
  const suppressAutomatic = useAuiState((state) => {
    let mcpOnly = false
    for (const message of state.thread.messages) {
      if (message.id === state.message.id) break
      if (message.role !== "user") continue
      const text = message.parts
        .filter((part) => part.type === "text")
        .map((part) => (part.type === "text" ? part.text : ""))
        .join("\n")
      mcpOnly =
        /:mcp\[/.test(text) &&
        !/:(?:knowledge|transcription)\[/.test(text) &&
        !message.parts.some(
          (part) => part.type === "file" || part.type === "image"
        )
    }
    return mcpOnly
  })
  const sourceIndices = useMemo(() => {
    const seen = new Set<string>()
    return parts.flatMap((part, index) => {
      if (part.type !== "source" || seen.has(part.id)) return []
      seen.add(part.id)
      return [index]
    })
  }, [parts])
  return (
    <>
      <MessagePrimitive.GroupedParts
        groupBy={groupAssistantParts}
        indicator="never"
      >
        {({ part, children }) => {
          if (part.type === "group-reasoning") {
            return (
              <ReasoningBlock running={part.status.type === "running"}>
                {children}
              </ReasoningBlock>
            )
          }
          if (part.type === "group-tool") {
            return <ToolActivityGroup indices={part.indices} />
          }
          if (part.type === "group-retrieval") {
            const statuses = Children.toArray(children)
            return statuses[statuses.length - 1] ?? null
          }
          if (part.type === "group-sources") {
            return null
          }
          if (part.type === "indicator") {
            return (
              <span className="my-2 inline-flex items-center gap-2 text-xs text-muted-foreground">
                <Spinner className="size-3.5" aria-hidden="true" />
                {t("Working…")}
              </span>
            )
          }
          return renderPart(part as EnrichedPartState)
        }}
      </MessagePrimitive.GroupedParts>
      <SourceGroup
        indices={sourceIndices}
        suppressAutomatic={suppressAutomatic}
      />
      <GeneratedFiles />
      <CodeRuns />
    </>
  )
}

export function UserMessageParts() {
  return (
    <MessagePrimitive.Parts>
      {({ part }) =>
        part.type === "file" ? null : part.type === "text" &&
          /:(?:mcp|git|knowledge|transcription|note)(?:\[|\{label=)/.test(
            part.text
          ) ? (
          <MentionMessageText text={part.text} />
        ) : (
          renderPart(
            part,
            "text-accent-foreground dark:text-primary-foreground"
          )
        )
      }
    </MessagePrimitive.Parts>
  )
}

export function RetrievalStatus({ data }: { data: unknown }) {
  return <RetrievalStatusPart data={data} />
}
