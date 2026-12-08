"use client"
/* eslint-disable @typescript-eslint/no-explicit-any */
import { useState, type ReactNode } from "react"
import {
  Activity,
  AlertTriangle,
  AudioLines,
  Bot,
  CheckCircle2,
  Cpu,
  Database,
  Plug,
  Search,
  Workflow,
} from "lucide-react"
import { useTranslations } from "@/components/locale-provider"
import { Alert } from "@/components/panelui/alert"
import { Badge } from "@/components/panelui/badge"
import { Frame } from "@/components/panelui/frame"
import { Button } from "@/components/panelui/button"
import { Tabs } from "@/components/panelui/tabs"
import { Sheet } from "@/components/panelui/sheet"
import { Spinner } from "@/components/panelui/spinner"
type HealthState = "healthy" | "warning" | "down" | "unknown"

function healthState(value: any): HealthState {
  if (typeof value === "boolean") return value ? "healthy" : "down"
  if (!value || typeof value !== "object") return "unknown"

  const failures = Number(value.recentFailures ?? value.failures ?? 0)
  // The backend clears `ok` on any recent failure; while something is still
  // enabled that is a degraded service, not an unavailable one.
  const enabled = value.enabled == null ? null : Number(value.enabled)
  if (failures > 0 && enabled !== 0) return "warning"
  if (value.ok === false) return "down"
  if (value.ok === true) return "healthy"

  const signals = Object.values(value).filter(
    (item): item is boolean => typeof item === "boolean"
  )
  if (signals.length > 0) return signals.every(Boolean) ? "healthy" : "down"
  return "unknown"
}

function HealthStatusBadge({ state }: { state: HealthState }) {
  const { t } = useTranslations()

  const Icon =
    state === "healthy"
      ? CheckCircle2
      : state === "unknown"
        ? Activity
        : AlertTriangle
  const label =
    state === "healthy"
      ? t("Operational")
      : state === "warning"
        ? t("Degraded")
        : state === "down"
          ? t("Unavailable")
          : t("Unknown")
  const variant =
    state === "healthy"
      ? "success"
      : state === "down"
        ? "destructive"
        : state === "warning"
          ? "warning"
          : "secondary"
  return (
    <Badge variant={variant}>
      <Icon data-icon="inline-start" />
      {label}
    </Badge>
  )
}

function HealthRow({
  icon: Icon,
  title,
  detail,
  state,
}: {
  icon: typeof Activity
  title: string
  detail: ReactNode
  state: HealthState
}) {
  return (
    <Frame.Row>
      <Frame.Media>
        <Icon aria-hidden />
      </Frame.Media>
      <Frame.Content>
        <Frame.Title as="p">{title}</Frame.Title>
        <Frame.Description className="overflow-visible! text-clip! whitespace-normal!">
          {detail}
        </Frame.Description>
      </Frame.Content>
      <Frame.Actions>
        <HealthStatusBadge state={state} />
      </Frame.Actions>
    </Frame.Row>
  )
}

export function PlatformHealthView({
  health,
}: {
  health: Record<string, any> | null
}) {
  const { t, locale } = useTranslations()

  if (!health) {
    return (
      <Frame>
        <Frame.Header>
          <Frame.Title>{t("Service health")}</Frame.Title>
          <Frame.Description>
            {t(
              "Runtime checks for the platform services and background workers."
            )}
          </Frame.Description>
        </Frame.Header>
        <Frame.Panel
          className="flex items-center gap-2 px-4 py-8 text-sm text-muted-foreground"
          role="status"
        >
          <Spinner className="size-4" />
          {t("Loading health checks…")}
        </Frame.Panel>
      </Frame>
    )
  }

  const database = health?.database ?? {}
  const providers = health?.providers ?? {}
  const mcp = health?.mcp ?? {}
  const agents = health?.agents ?? {}
  const workers = health?.workers ?? {}
  const providerFailures = Number(providers.recentFailures ?? 0)
  const mcpFailures = Number(mcp.failures ?? 0)
  const states = [
    healthState(database),
    healthState(providers),
    healthState(mcp),
    healthState(agents),
    healthState(workers),
  ]
  const overallState = states.includes("down")
    ? "down"
    : states.includes("warning")
      ? "warning"
      : states.includes("unknown")
        ? "unknown"
        : "healthy"
  const checkedAt =
    typeof health?.checkedAt === "string" ? new Date(health.checkedAt) : null
  const checkedLabel =
    checkedAt && !Number.isNaN(checkedAt.getTime())
      ? checkedAt.toLocaleTimeString(locale, {
          hour: "2-digit",
          minute: "2-digit",
        })
      : null
  const enabledProviders = Number(providers.enabled ?? 0)
  const totalProviders = Number(providers.total ?? 0)
  const enabledMcp = Number(mcp.enabled ?? 0)
  const totalMcp = Number(mcp.total ?? 0)
  const workerDetails: any[] = Array.isArray(workers.details)
    ? workers.details
    : []
  const workerEntries = [
    ["rag", "RAG worker", workers.rag, Search],
    [
      "transcription",
      "Transcription worker",
      workers.transcription,
      AudioLines,
    ],
    ["agent", "Agent worker", workers.agents, Workflow],
  ] as const
  const join = (...parts: Array<string | false>) =>
    parts.filter(Boolean).join(" · ")

  return (
    <div className="grid items-start gap-5 @4xl:grid-cols-2">
      <Frame>
        <Frame.Header>
          <Frame.Title>{t("Services")}</Frame.Title>
          {checkedLabel && (
            <Frame.Description>
              {t("Checked at")} {checkedLabel}
            </Frame.Description>
          )}
          <Frame.Action>
            <HealthStatusBadge state={overallState} />
          </Frame.Action>
        </Frame.Header>
        <Frame.Panel>
          <HealthRow
            detail={join(
              "PostgreSQL",
              t(
                typeof database.ok === "boolean"
                  ? database.ok
                    ? "Connected"
                    : "Unavailable"
                  : "Unknown"
              )
            )}
            icon={Database}
            state={healthState(database)}
            title={t("Database")}
          />
          <HealthRow
            detail={join(
              t("{value0} of {value1} enabled", {
                value0: enabledProviders,
                value1: totalProviders,
              }),
              providerFailures > 0 &&
                t(
                  providerFailures === 1
                    ? "{count} failure in the last hour"
                    : "{count} failures in the last hour",
                  { count: providerFailures }
                )
            )}
            icon={Cpu}
            state={healthState(providers)}
            title={t("Providers")}
          />
          <HealthRow
            detail={join(
              t("{value0} of {value1} enabled", {
                value0: enabledMcp,
                value1: totalMcp,
              }),
              mcpFailures > 0 &&
                t(mcpFailures === 1 ? "{count} failure" : "{count} failures", {
                  count: mcpFailures,
                })
            )}
            icon={Plug}
            state={healthState(mcp)}
            title="MCP"
          />
          <HealthRow
            detail={join(
              t("{count} configured", { count: Number(agents.total ?? 0) }),
              t("{count} active runs", {
                count: Number(agents.activeRuns ?? 0),
              }),
              t("{count} pending approvals", {
                count: Number(agents.pendingApprovals ?? 0),
              })
            )}
            icon={Bot}
            state={healthState(agents)}
            title={t("Agents")}
          />
        </Frame.Panel>
      </Frame>

      <Frame>
        <Frame.Header>
          <Frame.Title>{t("Background workers")}</Frame.Title>
          <Frame.Description>
            {t("Jobs that keep retrieval, transcription and agents moving.")}
          </Frame.Description>
          {workerDetails.length > 0 && (
            <Frame.Action>
              <WorkerDiagnostics workers={workerDetails} />
            </Frame.Action>
          )}
        </Frame.Header>
        <Frame.Panel>
          {workerEntries.map(([name, label, value, Icon]) => {
            const instances = workerDetails.filter(
              (worker) => String(worker.name) === name
            )
            const freshest = instances
              .map((worker) => worker.heartbeatAgeSeconds)
              .filter(
                (age): age is number =>
                  typeof age === "number" && Number.isFinite(age) && age >= 0
              )
              .sort((first, second) => first - second)[0]
            return (
              <HealthRow
                detail={
                  instances.length > 0
                    ? join(
                        t(
                          instances.length === 1
                            ? "{count} instance"
                            : "{count} instances",
                          { count: instances.length }
                        ),
                        freshest !== undefined &&
                          t("last heartbeat {value0}", {
                            value0: relativeAge(freshest, locale),
                          })
                      )
                    : t(
                        typeof value !== "boolean"
                          ? "Unknown"
                          : value
                            ? "Online"
                            : "Offline"
                      )
                }
                icon={Icon}
                key={name}
                state={
                  typeof value !== "boolean"
                    ? "unknown"
                    : value
                      ? "healthy"
                      : "down"
                }
                title={t(label)}
              />
            )
          })}
        </Frame.Panel>
      </Frame>
    </div>
  )
}

function relativeAge(seconds: number, locale: string) {
  const [divisor, unit] =
    seconds >= 86400
      ? ([86400, "day"] as const)
      : seconds >= 3600
        ? ([3600, "hour"] as const)
        : seconds >= 60
          ? ([60, "minute"] as const)
          : ([1, "second"] as const)
  return new Intl.RelativeTimeFormat(locale, {
    numeric: "auto",
    style: "long",
  }).format(-Math.floor(seconds / divisor), unit)
}

function WorkerDiagnostics({ workers }: { workers: any[] }) {
  const { t, locale } = useTranslations()
  const [open, setOpen] = useState(false)
  const groups = Array.from(
    new Set(workers.map((worker) => String(worker.name)))
  ).sort()
  const [selectedGroup, setSelectedGroup] = useState("")
  const group = groups.includes(selectedGroup)
    ? selectedGroup
    : (groups[0] ?? "")
  const visibleWorkers = workers
    .filter((worker) => String(worker.name) === group)
    .sort((a, b) => {
      const ageA =
        typeof a.heartbeatAgeSeconds === "number" && a.heartbeatAgeSeconds >= 0
          ? a.heartbeatAgeSeconds
          : Infinity
      const ageB =
        typeof b.heartbeatAgeSeconds === "number" && b.heartbeatAgeSeconds >= 0
          ? b.heartbeatAgeSeconds
          : Infinity
      return ageA - ageB
    })
  const groupLabel = (name: string) =>
    t(
      name === "agent"
        ? "Agents"
        : name === "rag"
          ? "RAG worker"
          : name === "transcription"
            ? "Transcription worker"
            : name
                .replace(/[-_]/g, " ")
                .replace(/^./, (value) => value.toUpperCase())
    )

  function ageLabel(seconds: unknown) {
    if (typeof seconds !== "number" || !Number.isFinite(seconds) || seconds < 0)
      return null
    const [divisor, unit] =
      seconds >= 86400
        ? ([86400, "day"] as const)
        : seconds >= 3600
          ? ([3600, "hour"] as const)
          : seconds >= 60
            ? ([60, "minute"] as const)
            : ([1, "second"] as const)
    return new Intl.RelativeTimeFormat(locale, {
      numeric: "always",
      style: "long",
    }).format(-Math.floor(seconds / divisor), unit)
  }
  return (
    <>
      <Button variant="ghost" size="sm" onClick={() => setOpen(true)}>
        {t("Heartbeat diagnostics")}
      </Button>
      <Sheet side="right" open={open} onOpenChange={setOpen}>
        <Sheet.Content className="w-[min(42rem,calc(100vw-2*var(--sheet-gap)))]!">
          <Tabs
            value={group}
            onValueChange={(value) => value && setSelectedGroup(String(value))}
            className="flex min-h-0 flex-1 flex-col"
          >
            <Sheet.Header>
              <Sheet.Title>{t("Heartbeat diagnostics")}</Sheet.Title>
              <Sheet.Description>
                {t(
                  "Worker instances and the time since their last reported heartbeat."
                )}
              </Sheet.Description>
              <Tabs.List aria-label={t("Worker type")} className="mt-3 w-full">
                {groups.map((name) => (
                  <Tabs.Trigger key={name} value={name}>
                    {groupLabel(name)}
                    <Tabs.Badge>
                      {
                        workers.filter((worker) => String(worker.name) === name)
                          .length
                      }
                    </Tabs.Badge>
                  </Tabs.Trigger>
                ))}
              </Tabs.List>
              <p className="mt-2 text-xs text-muted-foreground">
                {t("{healthy} healthy · {unhealthy} need attention", {
                  healthy: visibleWorkers.filter(
                    (worker) => worker.healthy === true && !worker.lastError
                  ).length,
                  unhealthy: visibleWorkers.filter(
                    (worker) => worker.healthy === false || worker.lastError
                  ).length,
                })}
              </p>
            </Sheet.Header>
            <Sheet.Body key={group}>
              <Tabs.Content value={group}>
                <Frame>
                  <Frame.Header>
                    <Frame.Title>{groupLabel(group)}</Frame.Title>
                    <Frame.Action>{visibleWorkers.length}</Frame.Action>
                  </Frame.Header>
                  <Frame.Panel>
                    {visibleWorkers.map((worker, index) => {
                      const age = ageLabel(worker.heartbeatAgeSeconds)
                      return (
                        <Frame.Row
                          key={`${worker.name}-${worker.instanceId ?? index}`}
                          className="flex-col items-stretch gap-3 py-4"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <p className="text-sm font-medium">
                              {String(worker.name)
                                .replace(/[-_]/g, " ")
                                .replace(/^./, (value) => value.toUpperCase())}
                            </p>
                            <Badge
                              variant={
                                worker.lastError
                                  ? "destructive"
                                  : worker.healthy === true
                                    ? "success"
                                    : worker.healthy === false
                                      ? "warning"
                                      : "secondary"
                              }
                            >
                              {t(
                                worker.lastError
                                  ? "Check failed"
                                  : worker.healthy === true
                                    ? "Operational"
                                    : age && worker.healthy === false
                                      ? "Stale heartbeat"
                                      : age
                                        ? "Heartbeat received"
                                        : worker.started
                                          ? "Awaiting heartbeat"
                                          : "Not started"
                              )}
                            </Badge>
                          </div>
                          {worker.instanceId && (
                            <p className="font-mono text-xs break-all text-muted-foreground">
                              {String(worker.instanceId)}
                            </p>
                          )}
                          <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs">
                            <span className="text-muted-foreground">
                              {t("Last heartbeat")}
                            </span>
                            <span
                              className="font-medium tabular-nums"
                              title={
                                age
                                  ? t("{value0}s since heartbeat", {
                                      value0: worker.heartbeatAgeSeconds,
                                    })
                                  : undefined
                              }
                            >
                              {age
                                ? age
                                : t(
                                    worker.started
                                      ? "Awaiting heartbeat"
                                      : "Not started"
                                  )}
                            </span>
                          </div>
                          {worker.lastError && (
                            <Alert tone="destructive" variant="plain">
                              <Alert.Description className="break-words">
                                {String(worker.lastError)}
                              </Alert.Description>
                            </Alert>
                          )}
                        </Frame.Row>
                      )
                    })}
                  </Frame.Panel>
                </Frame>
              </Tabs.Content>
            </Sheet.Body>
          </Tabs>
          <Sheet.Footer>
            <Button variant="outline" onClick={() => setOpen(false)}>
              {t("Close")}
            </Button>
          </Sheet.Footer>
        </Sheet.Content>
      </Sheet>
    </>
  )
}
