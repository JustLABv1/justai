"use client"

import Link from "next/link"
import { type ReactNode, useCallback, useRef, useState } from "react"
import {
  Brain,
  CircleDot,
  ExternalLink,
  Layers,
  Play,
  Plug,
} from "lucide-react"

import { AgentAvatar } from "@/components/agent-avatar"
import { MCPToolPicker } from "@/components/agent-context-pickers"
import {
  type NativeAgentForm,
  visibilityLabel,
} from "@/components/agents/agent-shared"
import { RunDetail } from "@/components/agents/run-detail"
import { useRunEventStream } from "@/components/agents/use-run-stream"
import { useTranslations } from "@/components/locale-provider"
import { Button } from "@/components/panelui/button"
import { Input } from "@/components/panelui/input"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/panelui/select"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/panelui/sheet"
import { Switch } from "@/components/panelui/switch"
import { Tabs } from "@/components/panelui/tabs"
import { Textarea } from "@/components/panelui/textarea"
import { ToastFeedback } from "@/components/toast-feedback"
import { api } from "@/lib/api"
import { notifyError } from "@/lib/feedback"
import type {
  Agent,
  AgentApproval,
  AgentRun,
  AgentRunEvent,
  Endpoint,
  MCPServer,
} from "@/lib/types"
import { cn } from "@/lib/utils"

/** The longest instructions the backend stores for an agent step. */
const maxInstructions = 30000

/** The form as it stands for a saved agent, to tell what changed. */
export function nativeFormFromAgent(agent: Agent): NativeAgentForm {
  return {
    name: agent.name,
    description: agent.description,
    instructions: agent.instructions ?? "",
    endpointId: agent.endpointId ?? "",
    model: agent.model ?? "",
    visibility: agent.visibility === "workspace" ? "workspace" : "private",
    useMemory: agent.useMemory,
    deepContext: agent.deepContext,
    delegationAgentIds: agent.delegationAgentIds ?? [],
    tools: {
      mcpServerIds: agent.tools?.mcpServerIds ?? [],
      mcpTools: agent.tools?.mcpTools ?? [],
    },
  }
}

function sameForm(left: NativeAgentForm, right: NativeAgentForm) {
  return (
    JSON.stringify({
      ...left,
      delegationAgentIds: [...left.delegationAgentIds].sort(),
      tools: sortedTools(left),
    }) ===
    JSON.stringify({
      ...right,
      delegationAgentIds: [...right.delegationAgentIds].sort(),
      tools: sortedTools(right),
    })
  )
}

function sortedTools(form: NativeAgentForm) {
  return {
    mcpServerIds: [...form.tools.mcpServerIds].sort(),
    mcpTools: [...form.tools.mcpTools].sort(),
  }
}

/**
 * The builder for a native agent, in a sheet: configure its model,
 * instructions, context and delegation, save a new version, and try the
 * saved version on a prompt without leaving.
 */
export function AgentBuilder({
  open,
  onOpenChange,
  agent,
  form,
  onFormChange,
  agents,
  endpoints,
  mcpServers,
  saving,
  error,
  onSave,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** The saved agent, or null while creating one. */
  agent: Agent | null
  form: NativeAgentForm
  onFormChange: (form: NativeAgentForm) => void
  agents: Agent[]
  endpoints: Endpoint[]
  mcpServers: MCPServer[]
  saving: boolean
  error: string
  onSave: () => void
}) {
  const { t } = useTranslations()
  const [tab, setTab] = useState<"configure" | "test">("configure")
  const dirty = agent ? !sameForm(form, nativeFormFromAgent(agent)) : true
  const canSave =
    !saving && Boolean(form.name.trim()) && Boolean(form.instructions.trim())

  return (
    <Sheet
      onOpenChange={(next) => {
        if (saving) return
        onOpenChange(next)
        if (!next) setTab("configure")
      }}
      open={open}
      side="right"
    >
      <SheetContent className="w-[min(46rem,calc(100vw-2*var(--sheet-gap)))]!">
        <SheetHeader className="sr-only">
          <SheetTitle>
            {agent ? t("Edit native agent") : t("Create native agent")}
          </SheetTitle>
          <SheetDescription>
            {t("Runs on JustAI with your models, memory and tools.")}
          </SheetDescription>
        </SheetHeader>
        <div className="flex min-h-0 flex-1 flex-col">
          <header className="flex flex-wrap items-center justify-between gap-4 border-b px-6 pt-6 pr-16 pb-5">
            <div className="flex min-w-0 items-center gap-3">
              <AgentAvatar seedKey={agent?.id ?? "new-agent"} size={40} />
              <div className="min-w-0">
                <h2 className="truncate text-lg leading-snug font-semibold">
                  {form.name.trim() || t("New agent")}
                </h2>
                <p className="truncate text-sm text-muted-foreground">
                  {t(visibilityLabel(form.visibility))}
                  {agent?.version ? ` · v${agent.version}` : ""}
                </p>
              </div>
            </div>
            <Tabs
              onValueChange={(value) => setTab(value as "configure" | "test")}
              value={tab}
              variant="segmented"
            >
              <Tabs.List>
                <Tabs.Trigger value="configure">{t("Configure")}</Tabs.Trigger>
                <Tabs.Trigger disabled={!agent} value="test">
                  {t("Test")}
                </Tabs.Trigger>
              </Tabs.List>
            </Tabs>
          </header>

          {tab === "configure" || !agent ? (
            <>
              <form
                className="min-h-0 flex-1 overflow-y-auto"
                id="agent-builder-form"
                onSubmit={(event) => {
                  event.preventDefault()
                  if (canSave) onSave()
                }}
              >
                <div className="flex flex-col gap-8 px-6 py-6">
                  {error && (
                    <ToastFeedback message={error} type="destructive" />
                  )}
                  <Configure
                    agent={agent}
                    agents={agents}
                    endpoints={endpoints}
                    mcpServers={mcpServers}
                    form={form}
                    onFormChange={onFormChange}
                  />
                </div>
              </form>
              <footer className="flex flex-wrap items-center justify-between gap-3 border-t px-6 py-4">
                <span className="inline-flex items-center gap-2 text-sm text-muted-foreground">
                  {dirty ? (
                    <>
                      <CircleDot
                        aria-hidden="true"
                        className="size-4 text-warning"
                      />
                      {agent
                        ? t("Unsaved changes")
                        : form.name.trim() && form.instructions.trim()
                          ? t("Not saved yet")
                          : t("Name and instructions are required.")}
                    </>
                  ) : (
                    t("All changes saved")
                  )}
                </span>
                <Button
                  data-justy="agent-save"
                  disabled={!canSave || !dirty}
                  form="agent-builder-form"
                  type="submit"
                >
                  {saving
                    ? t("Saving…")
                    : agent
                      ? t("Save version")
                      : t("Create agent")}
                </Button>
              </footer>
            </>
          ) : (
            <TestPanel agent={agent} agents={agents} dirty={dirty} />
          )}
        </div>
      </SheetContent>
    </Sheet>
  )
}

/** A section: a heading, an optional note on the right, then its content. */
function Section({
  title,
  aside,
  children,
}: {
  title: string
  aside?: ReactNode
  children: ReactNode
}) {
  return (
    <section className="flex flex-col gap-3">
      <div className="flex items-baseline justify-between gap-4">
        <h3 className="text-sm font-medium">{title}</h3>
        {aside && (
          <span className="text-sm text-muted-foreground tabular-nums">
            {aside}
          </span>
        )}
      </div>
      {children}
    </section>
  )
}

/** A label and description on the left with its control on the right. */
function SettingRow({
  id,
  title,
  description,
  children,
}: {
  id: string
  title: string
  description: string
  children: ReactNode
}) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
      <div className="min-w-0">
        <label className="text-sm font-medium" htmlFor={id}>
          {title}
        </label>
        <p className="text-sm text-muted-foreground">{description}</p>
      </div>
      <div className="w-full shrink-0 sm:w-64">{children}</div>
    </div>
  )
}

/** One switch in a grid of switches: an icon, a name and what it does. */
function ToggleTile({
  id,
  icon,
  title,
  description,
  checked,
  disabled = false,
  onCheckedChange,
}: {
  id: string
  icon: ReactNode
  title: string
  description: string
  checked: boolean
  disabled?: boolean
  onCheckedChange: (checked: boolean) => void
}) {
  return (
    <div className="flex items-center gap-3 border-b py-3">
      <span
        className={cn(
          "flex size-6 shrink-0 items-center justify-center text-muted-foreground [&_svg]:size-5",
          !checked && "opacity-60"
        )}
      >
        {icon}
      </span>
      <label className="min-w-0 flex-1 cursor-pointer" htmlFor={id}>
        <span
          className={cn(
            "block truncate text-sm",
            !checked && "text-muted-foreground"
          )}
        >
          {title}
        </span>
        <span className="block truncate text-sm text-muted-foreground">
          {description}
        </span>
      </label>
      <Switch
        checked={checked}
        disabled={disabled}
        id={id}
        onCheckedChange={onCheckedChange}
      />
    </div>
  )
}

function Configure({
  agent,
  agents,
  endpoints,
  mcpServers,
  form,
  onFormChange,
}: {
  agent: Agent | null
  agents: Agent[]
  endpoints: Endpoint[]
  mcpServers: MCPServer[]
  form: NativeAgentForm
  onFormChange: (form: NativeAgentForm) => void
}) {
  const { t, locale } = useTranslations()
  const update = (patch: Partial<NativeAgentForm>) =>
    onFormChange({ ...form, ...patch })
  const chatEndpoints = endpoints.filter(
    (endpoint) => endpoint.enabled && endpoint.capabilities?.chat
  )
  const delegates = agents.filter((item) => item.id !== agent?.id)
  const capabilitiesOn = [form.useMemory, form.deepContext].filter(Boolean)
  const number = (value: number) => value.toLocaleString(locale)
  // Agents run with workspace and personal servers. Disabled ones can't
  // run; keep showing one the agent already has so it can be removed.
  const servers = mcpServers.filter(
    (server) =>
      (server.scopeType === "organization" || server.scopeType === "user") &&
      (server.enabled || form.tools.mcpServerIds.includes(server.id))
  )
  const toggleServer = (id: string, checked: boolean) =>
    update({
      tools: checked
        ? {
            ...form.tools,
            mcpServerIds: [...form.tools.mcpServerIds, id],
          }
        : {
            mcpServerIds: form.tools.mcpServerIds.filter((item) => item !== id),
            mcpTools: form.tools.mcpTools.filter(
              (entry) => !entry.startsWith(`${id}:`)
            ),
          },
    })

  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-2">
          <label className="text-sm font-medium" htmlFor="builder-name">
            {t("Name")}
          </label>
          <Input
            data-justy="agent-name"
            id="builder-name"
            onChange={(event) => update({ name: event.target.value })}
            placeholder={t("Research lead")}
            value={form.name}
          />
        </div>
        <div className="flex flex-col gap-2">
          <label className="text-sm font-medium" htmlFor="builder-description">
            {t("Description")}
          </label>
          <Input
            id="builder-description"
            onChange={(event) => update({ description: event.target.value })}
            placeholder={t("What this agent is good at")}
            value={form.description}
          />
        </div>
      </div>

      <div className="flex flex-col gap-5">
        <SettingRow
          description={t("Answers every request to this agent")}
          id="builder-endpoint"
          title={t("Model")}
        >
          <Select
            onValueChange={(value) =>
              update({
                endpointId: value === "default" ? "" : (value ?? ""),
              })
            }
            value={form.endpointId || "default"}
          >
            <SelectTrigger
              className="w-full"
              data-justy="agent-model"
              id="builder-endpoint"
            >
              <SelectValue>
                {form.endpointId
                  ? (endpoints.find(
                      (endpoint) => endpoint.id === form.endpointId
                    )?.name ?? t("Selected endpoint"))
                  : t("Workspace default")}
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                <SelectItem value="default">
                  {t("Workspace default")}
                </SelectItem>
                {chatEndpoints.map((endpoint) => (
                  <SelectItem key={endpoint.id} value={endpoint.id}>
                    {endpoint.name}
                  </SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>
        </SettingRow>
        <SettingRow
          description={t("Leave empty to use the endpoint's default model")}
          id="builder-model"
          title={t("Model override")}
        >
          <Input
            id="builder-model"
            onChange={(event) => update({ model: event.target.value })}
            placeholder={t("Use endpoint default")}
            value={form.model}
          />
        </SettingRow>
        <SettingRow
          description={t("Who can use and run this agent")}
          id="builder-visibility"
          title={t("Visibility")}
        >
          <Select
            onValueChange={(value) =>
              update({
                visibility: (value ??
                  "private") as NativeAgentForm["visibility"],
              })
            }
            value={form.visibility}
          >
            <SelectTrigger className="w-full" id="builder-visibility">
              <SelectValue>{t(visibilityLabel(form.visibility))}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                <SelectItem value="private">{t("Private")}</SelectItem>
                <SelectItem value="workspace">
                  {t("Workspace shared")}
                </SelectItem>
              </SelectGroup>
            </SelectContent>
          </Select>
        </SettingRow>
      </div>

      <Section
        aside={`${number(form.instructions.length)} / ${number(maxInstructions)}`}
        title={t("Instructions")}
      >
        <Textarea
          data-justy="agent-instructions"
          aria-label={t("Instructions")}
          className="min-h-40"
          maxLength={maxInstructions}
          onChange={(event) => update({ instructions: event.target.value })}
          placeholder={t("Act as a careful research editor…")}
          rows={7}
          value={form.instructions}
        />
        <p className="text-xs text-muted-foreground">
          {t(
            "These instructions are versioned. Existing conversations keep their pinned version."
          )}
        </p>
      </Section>

      <Section
        aside={t("{value0} of {value1} on", {
          value0: capabilitiesOn.length,
          value1: 2,
        })}
        title={t("Context")}
      >
        <div className="grid sm:grid-cols-2 sm:gap-x-8">
          <ToggleTile
            checked={form.useMemory}
            description={t(
              "Include the user’s approved persistent preferences."
            )}
            icon={<Brain aria-hidden="true" />}
            id="builder-memory"
            onCheckedChange={(useMemory) => update({ useMemory })}
            title={t("Use memory")}
          />
          <ToggleTile
            checked={form.deepContext}
            description={t("Use attached workspace context when available.")}
            icon={<Layers aria-hidden="true" />}
            id="builder-deep-context"
            onCheckedChange={(deepContext) => update({ deepContext })}
            title={t("Deep context")}
          />
        </div>
      </Section>

      <Section
        aside={
          servers.length
            ? t("{value0} of {value1} on", {
                value0: servers.filter((server) =>
                  form.tools.mcpServerIds.includes(server.id)
                ).length,
                value1: servers.length,
              })
            : undefined
        }
        title={t("Tools")}
      >
        {servers.length ? (
          <>
            <div className="grid sm:grid-cols-2 sm:gap-x-8">
              {servers.map((server) => {
                const personal = server.scopeType === "user"
                const blocked =
                  (personal && form.visibility === "workspace") ||
                  !server.enabled
                const checked = form.tools.mcpServerIds.includes(server.id)
                return (
                  <ToggleTile
                    checked={checked}
                    description={
                      !server.enabled
                        ? t("Disabled")
                        : personal && form.visibility === "workspace"
                          ? t("Personal server: only for private agents")
                          : server.toolCount
                            ? t("{value0} tools", { value0: server.toolCount })
                            : t(personal ? "Personal" : "Workspace")
                    }
                    disabled={blocked && !checked}
                    icon={
                      server.iconUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          alt=""
                          className="size-5 rounded"
                          src={server.iconUrl}
                        />
                      ) : (
                        <Plug aria-hidden="true" />
                      )
                    }
                    id={`builder-mcp-${server.id}`}
                    key={server.id}
                    onCheckedChange={(next) => toggleServer(server.id, next)}
                    title={server.name}
                  />
                )
              })}
            </div>
            {servers
              .filter((server) => form.tools.mcpServerIds.includes(server.id))
              .map((server) => (
                <MCPToolPicker
                  key={server.id}
                  onChange={(mcpTools) =>
                    update({ tools: { ...form.tools, mcpTools } })
                  }
                  server={server}
                  value={form.tools.mcpTools}
                />
              ))}
            <p className="text-xs text-muted-foreground">
              {t(
                "The agent can use these tools in tasks, tests, delegations and routines. Anything that changes data waits for your approval first."
              )}
            </p>
          </>
        ) : (
          <p className="text-sm text-muted-foreground">
            {t("Connect an MCP server in the settings to give agents tools.")}
          </p>
        )}
      </Section>

      <Section
        aside={
          delegates.length
            ? t("{value0} of {value1} on", {
                value0: form.delegationAgentIds.filter((id) =>
                  delegates.some((item) => item.id === id)
                ).length,
                value1: delegates.length,
              })
            : undefined
        }
        title={t("Delegation")}
      >
        {delegates.length ? (
          <div className="grid sm:grid-cols-2 sm:gap-x-8">
            {delegates.map((item) => (
              <ToggleTile
                checked={form.delegationAgentIds.includes(item.id)}
                description={
                  item.description ||
                  t(item.kind === "remote" ? "Remote" : "Native")
                }
                icon={<AgentAvatar seedKey={item.id} size={24} />}
                id={`builder-delegate-${item.id}`}
                key={item.id}
                onCheckedChange={(checked) =>
                  update({
                    delegationAgentIds: checked
                      ? [...form.delegationAgentIds, item.id]
                      : form.delegationAgentIds.filter((id) => id !== item.id),
                  })
                }
                title={item.name}
              />
            ))}
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">
            {t("Create another agent to enable delegation.")}
          </p>
        )}
      </Section>
    </>
  )
}

/**
 * Tries the saved version of the agent on a prompt and follows the run live,
 * the same way the task view shows it.
 */
function TestPanel({
  agent,
  agents,
  dirty,
}: {
  agent: Agent
  agents: Agent[]
  dirty: boolean
}) {
  const { t } = useTranslations()
  const [prompt, setPrompt] = useState("")
  const [starting, setStarting] = useState(false)
  const [run, setRun] = useState<AgentRun | null>(null)
  const [events, setEvents] = useState<AgentRunEvent[]>([])
  const runRef = useRef<AgentRun | null>(null)

  const show = useCallback((next: AgentRun | null) => {
    runRef.current = next
    setRun(next)
  }, [])

  const reload = useCallback(async () => {
    const id = runRef.current?.id
    if (!id) return
    try {
      const result = await api.get<{ run: AgentRun }>(
        `/api/v1/agent-runs/${id}`
      )
      if (runRef.current?.id === id) show(result.run)
    } catch {
      /* the stream retries; the next burst reloads again */
    }
  }, [show])

  useRunEventStream({
    runId: run?.id ?? null,
    status: () => runRef.current?.status,
    onEvent: (event) =>
      setEvents((current) =>
        current.some((item) => item.id === event.id)
          ? current
          : [...current, event].sort((left, right) => left.id - right.id)
      ),
    onActivity: () => void reload(),
  })

  async function start(text = prompt) {
    if (!text.trim() || starting) return
    setStarting(true)
    try {
      const result = await api.post<{ run: AgentRun }>(
        `/api/v1/agents/${agent.id}/runs`,
        { prompt: text }
      )
      setEvents([])
      show(result.run)
    } catch (caught) {
      notifyError(
        "Test run could not be started",
        caught,
        "The test run could not be started."
      )
    } finally {
      setStarting(false)
    }
  }

  async function act(path: string, body?: unknown) {
    if (!run) return
    try {
      const result = await api.post<{ run: AgentRun }>(
        `/api/v1/agent-runs/${run.id}/${path}`,
        body
      )
      show(result.run)
      await reload()
    } catch (caught) {
      notifyError(
        "Test run could not be updated",
        caught,
        "The test run could not be updated."
      )
    }
  }

  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <form
        className="flex flex-col gap-3 border-b px-6 py-5"
        onSubmit={(event) => {
          event.preventDefault()
          void start()
        }}
      >
        <label className="text-sm font-medium" htmlFor="builder-test-prompt">
          {t("Try it on a task")}
        </label>
        <Textarea
          id="builder-test-prompt"
          onChange={(event) => setPrompt(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
              event.preventDefault()
              void start()
            }
          }}
          placeholder={t("What should {value0} do?", { value0: agent.name })}
          rows={3}
          value={prompt}
        />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-muted-foreground">
            {dirty
              ? t("Tests use the saved version. Save to test your changes.")
              : t(
                  "Tests version {value0}. Tools that change data still ask first.",
                  {
                    value0: agent.version ?? 1,
                  }
                )}
          </p>
          <div className="flex items-center gap-2">
            {run && (
              <Button
                render={<Link href={`/agents?tab=tasks&run=${run.id}`} />}
                size="sm"
                variant="ghost"
              >
                <ExternalLink data-icon="inline-start" />
                {t("Open task")}
              </Button>
            )}
            <Button
              disabled={!prompt.trim() || starting}
              size="sm"
              type="submit"
            >
              <Play data-icon="inline-start" />
              {starting ? t("Starting…") : t("Run test")}
            </Button>
          </div>
        </div>
      </form>
      {run ? (
        <RunDetail
          agents={agents}
          events={events}
          onCancel={() => void act("cancel")}
          onDecision={(approval: AgentApproval, decision) =>
            void act(`approvals/${approval.id}/decision`, {
              decision,
              argumentHash: approval.argumentHash,
            })
          }
          onDelete={() => {
            void api
              .delete(`/api/v1/agent-runs/${run.id}`)
              .then(() => {
                show(null)
                setEvents([])
              })
              .catch((caught) =>
                notifyError(
                  "Run could not be deleted",
                  caught,
                  "The run could not be deleted."
                )
              )
          }}
          onRetry={() => void start(runInputPrompt(run) || prompt)}
          run={run}
        />
      ) : (
        <p className="px-6 py-10 text-center text-sm text-muted-foreground">
          {t("The run appears here, step by step, as soon as it starts.")}
        </p>
      )}
    </div>
  )
}

function runInputPrompt(run: AgentRun) {
  const input = run.input as Record<string, unknown> | undefined
  return typeof input?.prompt === "string" ? input.prompt : ""
}
