"use client"

import { useTranslations } from "@/components/locale-provider"
import type { ReactNode } from "react"
import { useEffect, useMemo, useRef, useState } from "react"

import { HugeiconsIcon } from "@hugeicons/react"
import {
  AlertCircleIcon,
  ArrowDown01Icon,
  ToolsIcon,
} from "@hugeicons/core-free-icons"
import type { ToolApprovalResponse } from "@assistant-ui/react"

import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import { formatToolName, getToolCategoryIcon } from "@/lib/utils/tool-icons"
import { CompactMarkdown } from "@/components/ui/compact-markdown"

// ============================================================================
// Types
// ============================================================================

export interface ToolCallEntry {
  /** Name of the tool that was called */
  tool_name: string
  /** Category/integration the tool belongs to (e.g., "gmail", "search", "memory") */
  tool_category: string
  /** Human-readable message describing what the tool did */
  message?: string
  /** Whether to show the category label (default: true) */
  show_category?: boolean
  /** Unique ID for this tool call */
  tool_call_id?: string
  /** Input parameters passed to the tool */
  inputs?: Record<string, unknown>
  /** Output/result from the tool */
  output?: string
  /** Error returned by the tool, if any */
  error?: string
  /** Current execution state */
  status?: "running" | "waiting" | "completed" | "failed" | "cancelled"
  /** Approval state for tools that require confirmation */
  approval?: {
    approved?: boolean
    reason?: string
    resolution?: "cancelled" | "expired"
  }
  /** Respond to a pending approval request */
  respondToApproval?: (response: ToolApprovalResponse) => Promise<void>
  /** URL to custom icon for integrations */
  icon_url?: string
  /** Friendly name for the integration (e.g., "Linear", "Slack") */
  integration_name?: string
}

export interface IntegrationInfo {
  iconUrl?: string
  name?: string
}

export interface ToolCallsSectionProps {
  /** Array of tool call entries to display */
  toolCalls: ToolCallEntry[]
  /** Optional map of integration IDs to their info for icon/name lookup */
  integrations?: Map<string, IntegrationInfo>
  /** Maximum number of icons to show in the stacked display (default: 10) */
  maxIconsToShow?: number
  /** Whether to start with the accordion expanded (default: false) */
  defaultExpanded?: boolean
  /** Custom class name for the container */
  className?: string
  /** Custom icon size (default: 21) */
  iconSize?: number
  /** Custom icon renderer override */
  renderIcon?: (call: ToolCallEntry, size: number) => ReactNode
  /** Custom content renderer override for inputs/outputs */
  renderContent?: (
    content: unknown,
    call: ToolCallEntry,
    kind: "input" | "output"
  ) => ReactNode
  /** Render approval controls inline instead of in the composer approval queue. */
  approvalActions?: boolean
}

// ============================================================================
// Helper Components
// ============================================================================

interface ChevronIconProps {
  isExpanded: boolean
  size?: number
  className?: string
}

function ChevronIcon({
  isExpanded,
  size = 18,
  className = "",
}: ChevronIconProps) {
  return (
    <HugeiconsIcon
      icon={ArrowDown01Icon}
      size={size}
      className={cn(
        "transition-transform duration-200",
        isExpanded && "rotate-180",
        className
      )}
    />
  )
}

// ============================================================================
// Main Component
// ============================================================================

export function ToolCallsSection({
  toolCalls,
  integrations,
  maxIconsToShow = 10,
  defaultExpanded = false,
  className,
  iconSize = 21,
  renderIcon,
  renderContent,
  approvalActions = true,
}: ToolCallsSectionProps) {
  const { t } = useTranslations()

  const pendingApprovalIndices = useMemo(
    () =>
      toolCalls.reduce<number[]>((indices, call, index) => {
        if (call.status === "waiting") indices.push(index)
        return indices
      }, []),
    [toolCalls]
  )
  const hasPendingApprovals = pendingApprovalIndices.length > 0
  const [isExpanded, setIsExpanded] = useState(defaultExpanded)
  const [expandedCalls, setExpandedCalls] = useState<Set<number>>(new Set())
  const [submittingApprovalIds, setSubmittingApprovalIds] = useState<
    Set<string>
  >(new Set())
  const submittingApprovalIdsRef = useRef<Set<string>>(new Set())
  const isGroupExpanded = isExpanded || hasPendingApprovals

  useEffect(() => {
    const waitingCallIds = new Set(
      toolCalls
        .filter((call) => call.status === "waiting")
        .map((call) => call.tool_call_id)
        .filter((id): id is string => Boolean(id))
    )
    let changed = false
    for (const id of submittingApprovalIdsRef.current) {
      if (!waitingCallIds.has(id)) {
        submittingApprovalIdsRef.current.delete(id)
        changed = true
      }
    }
    if (changed) {
      setSubmittingApprovalIds(new Set(submittingApprovalIdsRef.current))
    }
  }, [toolCalls])

  // Create a lookup map for custom integrations by id
  const integrationLookup = useMemo(() => {
    if (integrations) return integrations
    return new Map<string, IntegrationInfo>()
  }, [integrations])

  // Helper to get icon_url with fallback to integrations lookup
  const getIconUrl = (call: ToolCallEntry): string | undefined => {
    if (call.icon_url) return call.icon_url
    const integration = integrationLookup.get(call.tool_category)
    return integration?.iconUrl
  }

  // Helper to get integration_name with fallback to integrations lookup
  const getIntegrationName = (call: ToolCallEntry): string | undefined => {
    if (call.integration_name) return call.integration_name
    const integration = integrationLookup.get(call.tool_category)
    return integration?.name
  }

  const toggleCallExpansion = (index: number) => {
    setExpandedCalls((prev) => {
      const next = new Set(prev)
      if (next.has(index)) next.delete(index)
      else next.add(index)
      return next
    })
  }

  const submitApproval = async (
    call: ToolCallEntry,
    response: ToolApprovalResponse
  ) => {
    const callId = call.tool_call_id
    if (
      !callId ||
      !call.respondToApproval ||
      submittingApprovalIdsRef.current.has(callId)
    ) {
      return
    }

    submittingApprovalIdsRef.current.add(callId)
    setSubmittingApprovalIds(new Set(submittingApprovalIdsRef.current))
    try {
      await call.respondToApproval(response)
    } catch (error) {
      // The runtime can reject a stale approval after a reconnect. Allow the
      // user to retry it instead of leaving both buttons permanently locked.
      submittingApprovalIdsRef.current.delete(callId)
      setSubmittingApprovalIds(new Set(submittingApprovalIdsRef.current))
      console.error("MCP approval could not be submitted", error)
    }
  }

  if (toolCalls.length === 0) return null

  const labels = [
    ...new Set(
      toolCalls.map((call) => call.message || formatToolName(call.tool_name))
    ),
  ]
  const summary = labels.slice(0, 2).join(" · ")
  const remainingCount = labels.length - 2
  const justAIGroup = toolCalls.every((call) => call.tool_category === "justai")
  const gitGroup = toolCalls.every((call) => call.tool_name.startsWith("git_"))
  const mattermostGroup = toolCalls.every((call) =>
    call.tool_name.startsWith("mattermost_")
  )
  // Bundestag lookups, possibly with the transcript read that follows them.
  const bundestagGroup =
    toolCalls.some((call) => call.tool_category === "bundestag") &&
    toolCalls.every(
      (call) =>
        call.tool_category === "bundestag" || call.tool_category === "justai"
    )

  // Default icon renderer
  const defaultRenderIcon = (call: ToolCallEntry, size: number) => {
    const icon = getToolCategoryIcon(
      call.tool_category || "general",
      { width: size, height: size },
      getIconUrl(call)
    )
    return (
      icon || (
        <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-zinc-200 p-1 text-zinc-600 backdrop-blur dark:bg-zinc-800 dark:text-zinc-400">
          <HugeiconsIcon icon={ToolsIcon} size={size} />
        </div>
      )
    )
  }

  const iconRenderer = renderIcon || defaultRenderIcon

  // Default content renderer
  const defaultRenderContent = (content: unknown) => (
    <CompactMarkdown content={content} />
  )

  const contentRenderer = renderContent || defaultRenderContent

  // Render stacked rotated icons (deduplicated by category for cleaner display)
  const renderStackedIcons = () => {
    const seenCategories = new Set<string>()
    const uniqueIcons = toolCalls.filter((call) => {
      const category = call.tool_category || "general"
      if (seenCategories.has(category)) return false
      seenCategories.add(category)
      return true
    })
    const displayIcons = uniqueIcons.slice(0, maxIconsToShow)

    return (
      <div className="flex min-h-7 items-center -space-x-1">
        {displayIcons.map((call, index) => (
          <div
            key={call.tool_call_id ?? `${call.tool_name}-${index}`}
            className="relative flex min-w-8 items-center justify-center"
          >
            {iconRenderer(call, iconSize)}
          </div>
        ))}
        {uniqueIcons.length > maxIconsToShow && (
          <div className="z-0 flex size-7 min-h-7 min-w-7 items-center justify-center rounded-lg bg-zinc-200 text-xs font-normal text-zinc-600 dark:bg-zinc-700/60 dark:text-zinc-500">
            +{uniqueIcons.length - maxIconsToShow}
          </div>
        )}
      </div>
    )
  }

  return (
    <div className={cn("w-fit max-w-[35rem]", className)}>
      {/* Collapsible Header */}
      <Button
        type="button"
        aria-expanded={isGroupExpanded}
        onClick={() => setIsExpanded(!isExpanded)}
        className="h-auto min-h-9 w-full cursor-pointer justify-start gap-2 rounded-lg px-2 py-1 text-muted-foreground hover:bg-muted/50 hover:text-foreground"
        size="sm"
        variant="ghost"
      >
        {renderStackedIcons()}
        <span className="text-xs font-medium">
          {bundestagGroup
            ? t("Bundestag")
            : gitGroup
              ? t("Git")
              : mattermostGroup
                ? t("Mattermost")
                : justAIGroup
                ? t("JustAI tools")
                : t("Tool activity")}
          <span className="ml-1.5 font-normal text-muted-foreground">
            {t(toolCalls.length === 1 ? "{count} call" : "{count} calls", {
              count: toolCalls.length,
            })}
          </span>
        </span>
        {summary && (
          <span
            className="min-w-0 flex-1 truncate text-left text-xs font-normal text-muted-foreground"
            title={summary}
          >
            · {summary}
            {remainingCount > 0 ? ` +${remainingCount}` : ""}
          </span>
        )}
        {hasPendingApprovals && (
          <span
            aria-live="polite"
            className="inline-flex items-center gap-1 rounded-full border border-amber-500/40 bg-amber-100 px-2 py-1 text-[10px] font-semibold text-amber-800 dark:bg-amber-500/15 dark:text-amber-300"
          >
            <HugeiconsIcon icon={AlertCircleIcon} size={13} />
            {pendingApprovalIndices.length === 1
              ? t("Approval required")
              : `${pendingApprovalIndices.length} approvals required`}
          </span>
        )}
        <ChevronIcon isExpanded={isGroupExpanded} />
      </Button>

      {/* Collapsible Content */}
      <div
        className={cn(
          "overflow-hidden transition-[max-height,opacity] duration-200 ease-out",
          isGroupExpanded ? "max-h-[2000px] opacity-100" : "max-h-0 opacity-0"
        )}
      >
        <div className="ml-3 border-l border-border pt-2 pl-3">
          {toolCalls.map((call, index) => {
            const hasCategoryText =
              call.show_category !== false &&
              call.tool_category &&
              call.tool_category !== "unknown" &&
              call.tool_category !== "justai"
            const requiresApproval = call.status === "waiting"
            const approvalIsSubmitting = Boolean(
              call.tool_call_id && submittingApprovalIds.has(call.tool_call_id)
            )
            const hasInput = Boolean(
              call.inputs && Object.keys(call.inputs).length > 0
            )
            const hasDetails = Boolean(
              hasInput ||
              call.output !== undefined ||
              call.error ||
              requiresApproval
            )
            const isCallExpanded = expandedCalls.has(index) || requiresApproval
            const statusLabel =
              call.status === "waiting"
                ? t("Approval needed")
                : call.status === "running"
                  ? t("Running")
                  : call.status === "failed"
                    ? t("Failed")
                    : call.status === "cancelled"
                      ? t("Cancelled")
                      : t("Completed")

            return (
              <div
                key={call.tool_call_id ?? `${call.tool_name}-step-${index}`}
                className="flex items-stretch gap-2"
              >
                {/* Icon column with connector line */}
                <div className="flex flex-col items-center self-stretch">
                  <div className="flex min-h-8 min-w-8 shrink-0 items-center justify-center">
                    {iconRenderer(call, iconSize)}
                  </div>
                  {index < toolCalls.length - 1 && (
                    <div className="min-h-4 w-px flex-1 bg-zinc-300 dark:bg-zinc-700" />
                  )}
                </div>

                {/* Content column */}
                <div className="min-w-0 flex-1">
                  <Button
                    type="button"
                    disabled={!hasDetails}
                    className={cn(
                      "group/parent h-auto min-h-8 justify-start rounded-md px-1 py-1 text-left disabled:pointer-events-auto disabled:opacity-100",
                      hasDetails ? "cursor-pointer" : "cursor-default",
                      !hasCategoryText ? "pt-2" : ""
                    )}
                    onClick={() => hasDetails && toggleCallExpansion(index)}
                    size="sm"
                    variant="ghost"
                    aria-expanded={hasDetails ? isCallExpanded : undefined}
                    aria-controls={
                      hasDetails
                        ? `tool-call-details-${call.tool_call_id ?? index}`
                        : undefined
                    }
                  >
                    <p
                      className={cn(
                        "text-xs font-medium text-zinc-600 dark:text-zinc-400",
                        hasDetails &&
                          "group-hover/parent:text-zinc-900 dark:group-hover/parent:text-white"
                      )}
                    >
                      {call.message || formatToolName(call.tool_name)}
                    </p>
                    <span
                      className={cn(
                        "text-[10px] font-normal",
                        call.status === "failed" && "text-destructive",
                        call.status === "running" && "text-primary",
                        call.status === "waiting" && "text-amber-500",
                        !call.status && "text-muted-foreground"
                      )}
                    >
                      {statusLabel}
                    </span>
                    {hasDetails && (
                      <ChevronIcon isExpanded={isCallExpanded} size={14} />
                    )}
                  </Button>

                  {hasCategoryText && (
                    <p className="text-[11px] text-zinc-400 capitalize dark:text-zinc-500">
                      {getIntegrationName(call) ||
                        call.tool_category
                          .replace(/_/g, " ")
                          .split(" ")
                          .map(
                            (word) =>
                              word.charAt(0).toUpperCase() +
                              word.slice(1).toLowerCase()
                          )
                          .join(" ")}
                    </p>
                  )}

                  {isCallExpanded && hasDetails && (
                    <div
                      id={`tool-call-details-${call.tool_call_id ?? index}`}
                      className="mt-2 mb-3 w-fit space-y-2 rounded-xl bg-zinc-100 p-3 text-[11px] dark:bg-zinc-800/50"
                    >
                      {requiresApproval && (
                        <div
                          aria-live="assertive"
                          role="alert"
                          className="rounded-lg border border-amber-500/40 bg-amber-50 px-3 py-2 text-amber-900 dark:bg-amber-500/10 dark:text-amber-100"
                        >
                          <div className="flex items-center gap-1.5 font-semibold">
                            <HugeiconsIcon
                              aria-hidden="true"
                              icon={AlertCircleIcon}
                              size={14}
                            />
                            {t("Approval required")}
                          </div>
                          <p className="mt-1 text-[10px] text-amber-800/80 dark:text-amber-200/80">
                            {t("Review this MCP request before it runs.")}
                          </p>
                          {approvalActions && call.respondToApproval && (
                            <div className="mt-2 flex flex-wrap gap-2">
                              <Button
                                aria-busy={approvalIsSubmitting}
                                disabled={approvalIsSubmitting}
                                size="sm"
                                onClick={() =>
                                  submitApproval(call, { approved: true })
                                }
                              >
                                {approvalIsSubmitting
                                  ? t("Submitting…")
                                  : t("Allow")}
                              </Button>
                              <Button
                                disabled={approvalIsSubmitting}
                                size="sm"
                                variant="outline"
                                onClick={() =>
                                  submitApproval(call, {
                                    approved: false,
                                    reason: "Denied by user",
                                  })
                                }
                              >
                                {t("Deny")}
                              </Button>
                            </div>
                          )}
                        </div>
                      )}
                      {hasInput && (
                        <div className="flex flex-col">
                          <span className="mb-1 font-medium text-zinc-400 dark:text-zinc-500">
                            {t("Input")}
                          </span>
                          {contentRenderer(call.inputs, call, "input")}
                        </div>
                      )}
                      {call.output !== undefined && (
                        <div className="flex flex-col">
                          <span className="mb-1 font-medium text-zinc-400 dark:text-zinc-500">
                            {t("Output")}
                          </span>
                          {contentRenderer(call.output, call, "output")}
                        </div>
                      )}
                      {call.error && (
                        <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-2 py-1.5 text-destructive">
                          {call.error}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}

export default ToolCallsSection
