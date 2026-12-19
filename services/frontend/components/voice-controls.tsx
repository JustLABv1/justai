"use client"

import {
  Mic,
  Upload,
  Search,
  ArrowDownAZ,
  CalendarDays,
  UserPlus,
  RefreshCw,
} from "lucide-react"
import { ProfilePanel, type Directory } from "./speaker-profiles"
import type { Endpoint } from "@/lib/types"
import { ScrollArea } from "@/components/panelui/scroll-area"
import { SectionHeading } from "@/components/section-heading"
import { Card } from "@/components/panelui/card"
import { HelpLink } from "@/components/help-link"
import { JustySlot } from "@/components/mascot"
import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
} from "react"
import { BundestagImport, VoiceCalibration } from "@/components/speaker-import"
import { useRouter, useSearchParams } from "next/navigation"
import { Tabs } from "@/components/panelui/tabs"
import { toast } from "@/components/ui/toast"
import { ToastFeedback } from "@/components/toast-feedback"
import { api } from "@/lib/api"
import { useTranslations } from "@/components/locale-provider"
import { Button } from "@/components/panelui/button"
import { Select } from "@/components/panelui/select"
import { Switch } from "@/components/panelui/switch"
import { Frame } from "@/components/panelui/frame"
import { Input } from "@/components/panelui/input"
import { Spinner } from "@/components/panelui/spinner"

type Platform = {
  enabled: boolean
  recognition: boolean
  storage: boolean
  minimum: number
  suggest: number
  automatic: number
  days: number
}
type Workspace = {
  personal: boolean
  shared: boolean
  recognition: boolean
  membersManage: boolean
}
type Policy = {
  platform: Platform
  workspace: Workspace
  manage: boolean
  platformAdmin?: boolean
}
export type Options = {
  scope: string
  recognize: boolean
  auto: boolean
  review: boolean
  save: boolean
}
// Profiles per request; a refresh may reload up to MAX_PAGE at once.
const PAGE = 48
const MAX_PAGE = 200
const endpoint = "/api/v1/speaker-policy"
const admin = "/api/v1/admin/speaker-library"

function Toggle({
  label,
  value,
  onChange,
  disabled = false,
}: {
  label: string
  value: boolean
  onChange: (value: boolean) => void
  disabled?: boolean
}) {
  const id = useId()
  return (
    <Frame.Row className="gap-5 py-4">
      <Frame.Content>
        <Frame.Title as="p">
          <label className="cursor-pointer" htmlFor={id}>
            {label}
          </label>
        </Frame.Title>
      </Frame.Content>
      <Frame.Actions>
        <Switch
          checked={value}
          disabled={disabled}
          id={id}
          onCheckedChange={onChange}
          size="sm"
        />
      </Frame.Actions>
    </Frame.Row>
  )
}

export function usePolicy(platform = false) {
  const [policy, setPolicy] = useState<Policy>()
  const [error, setError] = useState(false)
  const org = api.getOrganizationId()
  useEffect(() => {
    let active = true
    const load = platform
      ? api.get<Platform>(admin).then((p) => ({
          platform: p,
          workspace: {
            personal: false,
            recognition: false,
            shared: false,
            membersManage: false,
          },
          manage: false,
        }))
      : api.get<Policy>(endpoint)
    load
      .then((data) => {
        if (active) {
          setPolicy(data)
          setError(false)
        }
      })
      .catch(() => {
        if (active) setError(true)
      })
    return () => {
      active = false
    }
  }, [org, platform])
  return { policy, setPolicy, error }
}

export function VoiceSettings({ platform = false }: { platform?: boolean }) {
  const { t } = useTranslations()
  const { policy, setPolicy, error } = usePolicy(platform)
  const [status, setStatus] = useState<
    "" | "Saving" | "Saved" | "Could not save settings."
  >("")
  if (error) return <p role="alert">{t("Speaker library unavailable.")}</p>
  if (!policy) return null
  const { platform: p, workspace: w } = policy
  function patch(
    values: Partial<Platform>,
    workspace: Partial<Workspace> = {}
  ) {
    setStatus("")
    setPolicy({
      ...policy!,
      platform: { ...p, ...values },
      workspace: { ...w, ...workspace },
    })
  }
  const numbers = [
    ["minimum", "Minimum speech duration (seconds)", 1, 600],
    ["suggest", "Suggestion threshold", 0.01, 1],
    ["automatic", "Automatic assignment threshold", 0.01, 1],
    ["days", "Retention (days)", 1, 3650],
  ] as const
  const invalid =
    platform &&
    (p.suggest > p.automatic ||
      numbers.some(
        ([key, , min, max]) =>
          p[key] < min ||
          p[key] > max ||
          !Number.isFinite(p[key]) ||
          (max > 1 && !Number.isInteger(p[key]))
      ))
  async function save() {
    setStatus("Saving")
    try {
      if (platform) await api.put(admin, p)
      else await api.put(endpoint, w)
      setStatus("Saved")
    } catch {
      setStatus("Could not save settings.")
    }
  }
  return (
    <Frame>
      <Frame.Header>
        <Frame.Title>{t("Speaker library")}</Frame.Title>
        <Frame.Description>
          {t(
            platform
              ? "Configure voice matching for all workspaces. Shortening retention also removes older samples."
              : "Only explicitly named samples are shared. Shared libraries stay within this workspace."
          )}
        </Frame.Description>
      </Frame.Header>
      <Frame.Panel>
        <fieldset className="contents" disabled={status === "Saving"}>
          {platform ? (
            <>
              <Toggle
                label={t("Enable speaker library")}
                value={p.enabled}
                onChange={(enabled) => patch({ enabled })}
              />
              <Toggle
                label={t("Allow voice recognition")}
                value={p.recognition}
                onChange={(recognition) => patch({ recognition })}
              />
              <Toggle
                label={t("Allow new voiceprints")}
                value={p.storage}
                onChange={(storage) => patch({ storage })}
              />
              <div className="flex flex-col gap-3 p-4">
                <div className="grid gap-3 sm:grid-cols-2">
                  {numbers.map(([key, label, min, max]) => (
                    <label key={key} className="space-y-1 text-sm">
                      <span>{t(label)}</span>
                      <Input
                        type="number"
                        min={min}
                        max={max}
                        step={max === 1 ? 0.01 : 1}
                        value={Number.isNaN(p[key]) ? "" : p[key]}
                        onChange={(e) =>
                          patch({ [key]: e.target.valueAsNumber })
                        }
                      />
                    </label>
                  ))}
                </div>
                <p className="text-xs text-muted-foreground">
                  {t(
                    "Similarity ranges from 0.01 to 1. Automatic assignment requires at least the suggestion threshold."
                  )}
                </p>
              </div>
              <div className="p-4">
                <VoiceCalibration onApply={(values) => patch(values)} />
              </div>
            </>
          ) : !p.enabled ? (
            <p className="p-4 text-sm text-muted-foreground">
              {t("Disabled by the platform administrator.")}
            </p>
          ) : (
            <>
              <Toggle
                label={t("Personal libraries")}
                value={w.personal}
                onChange={(personal) => patch({}, { personal })}
              />
              <Toggle
                label={t("Shared workspace and Bundestag libraries")}
                value={w.shared}
                onChange={(shared) => patch({}, { shared })}
              />
              <Toggle
                label={t("Allow voice recognition")}
                value={p.recognition && w.recognition}
                disabled={!p.recognition}
                onChange={(recognition) => patch({}, { recognition })}
              />
              <Toggle
                label={t("Let members manage shared samples")}
                value={w.shared && w.membersManage}
                disabled={!w.shared}
                onChange={(membersManage) => patch({}, { membersManage })}
              />
            </>
          )}
        </fieldset>
      </Frame.Panel>
      {platform || p.enabled ? (
        <Frame.Footer className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0 text-xs text-muted-foreground">
            {invalid || status === "Saving" ? (
              <span role="status">
                {invalid ? t("Check the values and thresholds.") : t("Saving")}
              </span>
            ) : null}
            <ToastFeedback
              message={
                status === "Saved" || status === "Could not save settings."
                  ? t(status)
                  : null
              }
              type={status === "Saved" ? "success" : "destructive"}
            />
          </div>
          <Button
            type="button"
            disabled={invalid || status === "Saving"}
            loading={status === "Saving"}
            onClick={() => void save()}
          >
            {t("Save")}
          </Button>
        </Frame.Footer>
      ) : null}
    </Frame>
  )
}

export function scopes(policy?: Policy) {
  if (!policy?.platform.enabled) return []
  return [
    ...(policy.workspace.personal ? ["personal"] : []),
    ...(policy.workspace.shared ? ["workspace", "bundestag"] : []),
  ]
}
export function scopeLabel(scope: string) {
  return scope === "workspace"
    ? "Workspace"
    : scope === "bundestag"
      ? "Bundestag"
      : "Personal"
}
function ScopePicker({
  items,
  value,
  onChange,
}: {
  items: string[]
  value: string
  onChange: (v: string) => void
}) {
  const { t } = useTranslations()
  return (
    <Tabs
      value={value}
      onValueChange={(next) => {
        if (typeof next === "string") onChange(next)
      }}
      variant="segmented"
    >
      <Tabs.List aria-label={t("Speaker library")}>
        {items.map((key) => (
          <Tabs.Trigger key={key} value={key}>
            {t(scopeLabel(key))}
          </Tabs.Trigger>
        ))}
      </Tabs.List>
    </Tabs>
  )
}

export function OptionRow({
  label,
  description,
  children,
}: {
  label: string
  description?: string
  children: (id: string) => ReactNode
}) {
  const id = useId()
  return (
    <Frame.Row>
      <Frame.Content>
        <Frame.Title as="p">
          <label className="cursor-pointer" htmlFor={id}>
            {label}
          </label>
        </Frame.Title>
        {description && (
          <Frame.Description className="overflow-visible! text-clip! whitespace-normal!">
            {description}
          </Frame.Description>
        )}
      </Frame.Content>
      <Frame.Actions>{children(id)}</Frame.Actions>
    </Frame.Row>
  )
}

export function useVoiceOptions(
  initial?: Options,
  /**
   * The library made for this recording, such as the Bundestag's. Recognition
   * with it is on until the user changes an option.
   */
  preferredScope?: string
) {
  const { t } = useTranslations()
  const { policy } = usePolicy()
  const defaults: Options = {
    scope: "",
    recognize: false,
    review: true,
    auto: false,
    save: false,
  }
  const [chosen, set] = useState<Options | undefined>(initial)
  const reset = () => set(initial)
  const all = scopes(policy)
  const state: Options =
    chosen ??
    (preferredScope && all.includes(preferredScope)
      ? { ...defaults, recognize: true, auto: true }
      : defaults)
  if (!policy || !all.length)
    return {
      reset,
      controls: null,
      options: undefined,
      recognition: undefined,
      toggle: () => undefined,
      ready: Boolean(policy),
    }
  const match = policy.platform.recognition && policy.workspace.recognition
  const canStore = (scope: string) =>
    policy.platform.storage && (scope === "personal" || policy.manage)
  const recognize = state.recognize && match
  // Without recognition the library is only a place to store voiceprints.
  const storable = all.filter(canStore)
  const items = recognize || !storable.length ? all : storable
  const scope =
    [state.scope, preferredScope ?? ""].find((s) => items.includes(s)) ??
    items[0]
  const store = canStore(scope)
  const save = state.save && store
  const options =
    recognize || save
      ? {
          scope,
          recognize,
          // Voices that are not assigned automatically always get a suggestion.
          review: recognize,
          auto: recognize && state.auto,
          save,
        }
      : undefined
  return {
    reset,
    ready: true,
    options,
    /** Whether known voices can be recognized, and whether they will be. */
    recognition: match ? { on: recognize } : undefined,
    /** Turns all of it on or off at once; clear matches are then applied. */
    toggle: (on: boolean) =>
      set({
        ...state,
        recognize: on && match,
        auto: on || state.auto,
        save: on && state.save,
      }),
    // Rows for the Frame.Panel that also holds the other processing options.
    controls: (match || storable.length > 0) && (
      <>
        {match && (
          <OptionRow
            label={t("Recognize known speakers")}
            description={t(
              "Compares voices with the speaker library and suggests names."
            )}
          >
            {(id) => (
              <Switch
                id={id}
                checked={recognize}
                onCheckedChange={(recognize) => set({ ...state, recognize })}
              />
            )}
          </OptionRow>
        )}
        {recognize && (
          <OptionRow
            label={t("Apply clear matches automatically")}
            description={t("Uncertain matches stay suggestions.")}
          >
            {(id) => (
              <Switch
                id={id}
                checked={state.auto}
                onCheckedChange={(auto) => set({ ...state, auto })}
              />
            )}
          </OptionRow>
        )}
        {store && (
          <OptionRow
            label={t("Store new voiceprints")}
            description={t(
              "Encrypted, for every voice with enough speech. Add names later in the transcript."
            )}
          >
            {(id) => (
              <Switch
                id={id}
                checked={save}
                onCheckedChange={(save) => set({ ...state, save })}
              />
            )}
          </OptionRow>
        )}
        {options && items.length > 1 && (
          <OptionRow label={t("Speaker library")}>
            {(id) => (
              <Select
                items={items.map((value) => ({
                  value,
                  label: t(scopeLabel(value)),
                }))}
                value={scope}
                onValueChange={(next) => {
                  if (typeof next === "string")
                    set({ ...state, scope: next, save: save && canStore(next) })
                }}
              >
                <Select.Trigger id={id} size="sm">
                  <Select.Value />
                </Select.Trigger>
                <Select.Content>
                  {items.map((value) => (
                    <Select.Item key={value} value={value}>
                      {t(scopeLabel(value))}
                    </Select.Item>
                  ))}
                </Select.Content>
              </Select>
            )}
          </OptionRow>
        )}
      </>
    ),
  }
}

export function VoiceDirectory({
  onLive,
  onVideo,
  endpoints,
}: {
  endpoints: Endpoint[]
  onLive: () => void
  onVideo: () => void
}) {
  const { t, locale } = useTranslations()
  const [creating, setCreating] = useState(false)
  const [newest, setNewest] = useState(false)
  const [revision, reload] = useState(0)
  const refreshList = useCallback(() => reload((n) => n + 1), [])
  const { policy, error } = usePolicy()
  // The library is part of the URL; "Open profile" on a transcript speaker
  // also sets the profile.
  const router = useRouter()
  const params = useSearchParams()
  const linkedProfile = params.get("profile") ?? undefined
  const selected = params.get("scope") ?? ""
  const linkedScope = selected
  const setSelected = (next: string) =>
    router.replace("/speaker-library?scope=" + next, { scroll: false })
  const [filter, setFilter] = useState("")
  const [search, setSearch] = useState("")
  const [result, setResult] = useState<Directory & { key: string }>()
  const [failed, setFailed] = useState(false)
  const [loadingMore, setLoadingMore] = useState(false)
  const sentinel = useRef<HTMLDivElement>(null)
  const items = scopes(policy)
  const scope = items.includes(selected) ? selected : items[0]
  const path = "/api/v1/speaker-library"
  const key = [scope, search, newest ? "newest" : "name"].join("\n")
  const query = search.toLocaleLowerCase(locale)
  function url(offset: number, limit: number) {
    const params = new URLSearchParams({
      scope,
      offset: String(offset),
      limit: String(limit),
      sort: newest ? "newest" : "name",
    })
    if (search) params.set("q", search)
    return path + "?" + params
  }
  // Searching runs on the server; wait until typing pauses.
  useEffect(() => {
    const timer = setTimeout(() => setSearch(filter.trim()), 250)
    return () => clearTimeout(timer)
  }, [filter])
  const loadedRef = useRef<{ key: string; count: number }>(undefined)
  useEffect(() => {
    if (!scope) return
    let active = true
    // A refresh keeps what was already scrolled into view.
    const previous = loadedRef.current
    const limit =
      previous?.key === key
        ? Math.min(MAX_PAGE, Math.max(PAGE, previous.count))
        : PAGE
    api
      .get<Directory>(url(0, limit))
      .then((data) => {
        if (!active) return
        setResult({ ...data, key })
        setFailed(false)
      })
      .catch(() => {
        if (active) setFailed(true)
      })
    return () => {
      active = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, revision])
  const directory =
    result && result.key === key && result.profiles ? result : undefined
  useEffect(() => {
    loadedRef.current = directory
      ? { key: directory.key, count: directory.profiles.length }
      : loadedRef.current
  }, [directory])
  const hasMore = Boolean(
    directory && directory.profiles.length < directory.total
  )
  async function loadMore() {
    if (!directory || loadingMore) return
    setLoadingMore(true)
    try {
      const page = await api.get<Directory>(
        url(directory.profiles.length, PAGE)
      )
      setResult((prev) => {
        if (!prev || prev.key !== key) return prev
        const seen = new Set(prev.profiles.map((p) => p.id))
        return {
          ...prev,
          total: page.total,
          withAudio: page.withAudio,
          profiles: [
            ...prev.profiles,
            ...page.profiles.filter((p) => !seen.has(p.id)),
          ],
        }
      })
    } catch {
      setFailed(true)
    } finally {
      setLoadingMore(false)
    }
  }
  const loadMoreRef = useRef(loadMore)
  useEffect(() => {
    loadMoreRef.current = loadMore
  })
  useEffect(() => {
    const node = sentinel.current
    if (!node || !hasMore) return
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) void loadMoreRef.current()
      },
      { rootMargin: "480px" }
    )
    observer.observe(node)
    return () => observer.disconnect()
  }, [hasMore, directory?.profiles.length])
  async function remove(id: string) {
    try {
      await api.delete(path + "/" + id + "?scope=" + scope)
      setResult(
        (prev) =>
          prev && { ...prev, pending: prev.pending.filter((s) => s.id !== id) }
      )
      reload((n) => n + 1)
    } catch {
      toast.add({
        title: t("Speaker library unavailable."),
        type: "destructive",
      })
    }
  }
  const [rematching, setRematching] = useState(false)
  // Compares the user's earlier transcripts with the library as it is now.
  const rematch = async () => {
    setRematching(true)
    try {
      const result = await api.post<{ sessions: number; matched: number }>(
        "/api/v1/speaker-library/rematch",
        {}
      )
      toast.add({
        title: t("Transcripts compared"),
        description: t("{value0} voices recognized in {value1} transcripts.", {
          value0: result.matched,
          value1: result.sessions,
        }),
      })
    } catch {
      toast.add({
        title: t("Speaker library unavailable."),
        type: "destructive",
      })
    } finally {
      setRematching(false)
    }
  }
  const hasResults =
    directory &&
    (directory.total > 0 || (!query && directory.pending.length > 0))
  const unavailable = error || failed
  return (
    <ScrollArea
      className="w-full min-w-0 flex-1"
      contentClassName="flex min-h-full w-full min-w-0 flex-col gap-4 p-4 sm:p-6"
    >
      <section
        aria-labelledby="voice-title"
        className="@container mx-auto flex w-full max-w-7xl flex-col gap-6"
      >
        <SectionHeading
          id="voice-title"
          count={directory?.total}
          title={t("Speaker library")}
          description={t("Manage voiceprints for future recordings.")}
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <HelpLink article="user/transcripts" />
              {scope && policy?.platform.recognition && (
                <Button
                  variant="secondary"
                  disabled={rematching}
                  onClick={() => void rematch()}
                  title={t(
                    "Compare your earlier transcripts with the library again"
                  )}
                >
                  <RefreshCw data-icon="inline-start" />
                  {t("Compare transcripts")}
                </Button>
              )}
              {scope && (
                <Button variant="secondary" onClick={onVideo}>
                  <Upload data-icon="inline-start" />
                  {t("Add recording")}
                </Button>
              )}
              {directory?.manage && (
                <Button
                  data-justy="speaker-new"
                  onClick={() => setCreating(true)}
                >
                  <UserPlus data-icon="inline-start" />
                  {t("New speaker")}
                </Button>
              )}
            </div>
          }
        />
        {scope && (
          <div className="flex flex-wrap items-center gap-3">
            <Input.Group className="w-full sm:w-80">
              <Input.Addon>
                <Search aria-hidden="true" />
              </Input.Addon>
              <Input
                aria-label={t("Search speakers")}
                placeholder={t("Search speakers")}
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
              />
            </Input.Group>
            {items.length > 1 && (
              <ScopePicker
                items={items}
                value={scope}
                onChange={(key) => {
                  setSelected(key)
                  setFilter("")
                }}
              />
            )}
            {Boolean(directory?.total || newest) && (
              <Button
                variant="secondary"
                size="sm"
                className="sm:ml-auto"
                onClick={() => setNewest(!newest)}
              >
                {newest ? <CalendarDays /> : <ArrowDownAZ />}
                {t(newest ? "Newest first" : "By name")}
              </Button>
            )}
          </div>
        )}
        {unavailable ? (
          <div role="alert" className="flex items-center gap-3 text-sm">
            {t("Speaker library unavailable.")}
            {!error && (
              <Button
                variant="secondary"
                onClick={() => {
                  setFailed(false)
                  reload((n) => n + 1)
                }}
              >
                {t("Retry")}
              </Button>
            )}
          </div>
        ) : !policy || (scope && !directory) ? (
          <p role="status" className="text-sm text-muted-foreground">
            {t("Loading…")}
          </p>
        ) : !hasResults ? (
          <Card className="border-dashed">
            <Card.Content className="flex min-h-64 flex-col items-center justify-center gap-4 text-center">
              <JustySlot mood={query ? "searching" : "default"} size={64} />
              <div className="flex flex-col gap-1">
                <p className="font-medium">
                  {t(
                    !scope
                      ? "Speaker libraries are disabled for this workspace."
                      : query
                        ? "No speakers found"
                        : "No voiceprints yet"
                  )}
                </p>
                {scope && (
                  <p className="max-w-sm text-sm text-muted-foreground">
                    {t(
                      query
                        ? "Try a different name or clear the search."
                        : "Choose Pyannote and enable voiceprint storage when creating a recording. Name speakers in the transcript."
                    )}
                  </p>
                )}
              </div>
              {scope &&
                (query ? (
                  <Button variant="secondary" onClick={() => setFilter("")}>
                    {t("Clear filters")}
                  </Button>
                ) : (
                  <Button variant="secondary" onClick={onLive}>
                    <Mic data-icon="inline-start" />
                    {t("New live session")}
                  </Button>
                ))}
            </Card.Content>
          </Card>
        ) : null}
        {scope === "bundestag" &&
          (directory?.manage && policy?.platform.storage ? (
            <BundestagImport endpoints={endpoints} onImported={refreshList} />
          ) : (
            directory && (
              <p className="text-sm text-muted-foreground">
                {t(
                  "The Bundestag library is shared by all workspaces and maintained by platform admins. You can link transcript speakers to its profiles."
                )}
              </p>
            )
          ))}
        {directory && policy && (
          <ProfilePanel
            key={scope}
            data={directory}
            scope={scope}
            items={items.filter((s) => s === "personal" || policy.manage)}
            endpoints={endpoints}
            minimum={policy.platform.minimum}
            storage={policy.platform.storage}
            query={query}
            creating={creating}
            initialProfile={scope === linkedScope ? linkedProfile : undefined}
            closeCreate={() => setCreating(false)}
            refresh={() => reload((n) => n + 1)}
            remove={remove}
          />
        )}
        {hasMore && (
          <div ref={sentinel} className="flex justify-center py-2">
            <Button
              variant="secondary"
              disabled={loadingMore}
              onClick={() => void loadMore()}
            >
              {loadingMore && <Spinner data-icon="inline-start" />}
              {t(loadingMore ? "Loading…" : "Load more")}
            </Button>
          </div>
        )}
      </section>
    </ScrollArea>
  )
}
