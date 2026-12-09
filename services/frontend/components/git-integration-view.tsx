"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import {
  GitBranch,
  History,
  Lock,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
  Users,
} from "lucide-react"

import { ConfirmActionDialog } from "@/components/confirm-action-dialog"
import { useTranslations } from "@/components/locale-provider"
import { Badge } from "@/components/panelui/badge"
import { Button } from "@/components/panelui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/panelui/card"
import { Checkbox } from "@/components/panelui/checkbox"
import { Dialog } from "@/components/panelui/dialog"
import { Input } from "@/components/panelui/input"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/panelui/select"
import { Skeleton } from "@/components/ui/skeleton"
import { toast } from "@/components/ui/toast"
import { api } from "@/lib/api"
import { cn } from "@/lib/utils"

type GitProvider = "github" | "gitlab"
type GitScope = "personal" | "workspace"

export type GitConnection = {
  id: string
  scope: GitScope
  provider: GitProvider
  baseUrl: string
  host: string
  label: string
  accountLogin: string
  accountName?: string
  repositories: string[]
  /** Personal connections only: the chat may make changes after approval. */
  allowWrites: boolean
  lastUsedAt?: string
  createdAt: string
  canManage: boolean
}

type GitConnectionsResponse = {
  personal: GitConnection[]
  workspace: GitConnection[]
  canManageWorkspace: boolean
}

type DiscoveredRepository = {
  name: string
  description?: string
  private: boolean
}

type GitConnectionUse = {
  userName: string
  tool: string
  repository?: string
  usedAt: string
}

const providerLabels: Record<GitProvider, string> = {
  github: "GitHub",
  gitlab: "GitLab",
}

const tokenHints: Record<GitScope, Record<GitProvider, string>> = {
  personal: {
    github:
      "Create a fine-grained token under GitHub → Settings → Developer settings with read-only access to Contents, Issues, Pull requests and Metadata for the repositories you want to use.",
    gitlab:
      "Create a personal access token under GitLab → Preferences → Access tokens with the read_api scope.",
  },
  workspace: {
    github:
      "Use a fine-grained token limited to the repositories you share, with read-only access to Contents, Issues, Pull requests and Metadata.",
    gitlab:
      "Use a project or group access token with the Reporter role and the read_api scope.",
  },
}

const writeTokenHints: Record<GitProvider, string> = {
  github:
    "The token needs read and write access to Contents, Issues and Pull requests.",
  gitlab: "The token needs the api scope and at least the Developer role.",
}

const repositoryPattern = /^[^\s/]+(\/[^\s/]+)+$/

function useGitConnections() {
  const { t } = useTranslations()
  const [loading, setLoading] = useState(true)
  const [data, setData] = useState<GitConnectionsResponse>({
    personal: [],
    workspace: [],
    canManageWorkspace: false,
  })
  const showError = useCallback(
    (caught: unknown, fallback: string) =>
      toast.add({
        title: caught instanceof Error ? caught.message : t(fallback),
        type: "destructive",
        priority: "high",
        timeout: 10000,
      }),
    [t]
  )
  useEffect(() => {
    let cancelled = false
    void api
      .get<GitConnectionsResponse>("/api/v1/git/connections")
      .then((result) => {
        if (!cancelled) setData(result)
      })
      .catch((caught) => {
        if (!cancelled)
          showError(caught, "Git connections could not be loaded.")
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [showError])

  const upsert = useCallback((connection: GitConnection) => {
    setData((current) => {
      const key = connection.scope === "workspace" ? "workspace" : "personal"
      const exists = current[key].some((item) => item.id === connection.id)
      return {
        ...current,
        [key]: exists
          ? current[key].map((item) =>
              item.id === connection.id ? connection : item
            )
          : [...current[key], connection],
      }
    })
  }, [])

  const remove = useCallback((connection: GitConnection) => {
    setData((current) => ({
      ...current,
      personal: current.personal.filter((item) => item.id !== connection.id),
      workspace: current.workspace.filter((item) => item.id !== connection.id),
    }))
  }, [])

  return { loading, data, upsert, remove, showError }
}

/** Choose repositories from what a token can see, or type them in. */
function RepositoryPicker({
  available,
  selected,
  onSelectedChange,
}: {
  available: DiscoveredRepository[]
  selected: string[]
  onSelectedChange: (next: string[]) => void
}) {
  const { t } = useTranslations()
  const [filter, setFilter] = useState("")
  const [manual, setManual] = useState("")
  const selectedSet = new Set(selected)
  const names = [
    ...new Set([
      ...available.map((item) => item.name.toLowerCase()),
      ...selected,
    ]),
  ]
  const details = new Map(
    available.map((item) => [item.name.toLowerCase(), item])
  )
  const visible = names
    .filter((name) => name.includes(filter.trim().toLowerCase()))
    .sort()

  function toggle(name: string, checked: boolean) {
    onSelectedChange(
      checked
        ? [...selected, name].sort()
        : selected.filter((item) => item !== name)
    )
  }

  function addManual() {
    const name = manual
      .trim()
      .replace(/\.git$/, "")
      .toLowerCase()
    if (!repositoryPattern.test(name)) return
    if (!selectedSet.has(name)) onSelectedChange([...selected, name].sort())
    setManual("")
  }

  return (
    <div className="flex flex-col gap-2">
      {names.length > 8 && (
        <Input
          aria-label={t("Filter repositories")}
          onChange={(event) => setFilter(event.target.value)}
          placeholder={t("Filter repositories")}
          value={filter}
        />
      )}
      {names.length > 0 && (
        <ul className="max-h-60 divide-y divide-border overflow-y-auto rounded-lg border">
          {visible.map((name) => {
            const item = details.get(name)
            const checked = selectedSet.has(name)
            return (
              <li key={name}>
                <label
                  className={cn(
                    "flex cursor-pointer items-start gap-3 px-3 py-2 text-sm",
                    checked && "bg-primary/5"
                  )}
                >
                  <Checkbox
                    checked={checked}
                    className="mt-0.5"
                    onCheckedChange={(next) => toggle(name, Boolean(next))}
                  />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1.5 font-medium">
                      <span className="truncate">{name}</span>
                      {item?.private && (
                        <Lock
                          aria-label={t("Private")}
                          className="size-3 shrink-0 text-muted-foreground"
                        />
                      )}
                    </span>
                    {item?.description && (
                      <span className="block truncate text-xs text-muted-foreground">
                        {item.description}
                      </span>
                    )}
                  </span>
                </label>
              </li>
            )
          })}
        </ul>
      )}
      <div className="flex gap-2">
        <Input
          aria-label={t("Add a repository by name")}
          onChange={(event) => setManual(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault()
              addManual()
            }
          }}
          placeholder={t("owner/name or group/project")}
          value={manual}
        />
        <Button
          disabled={!repositoryPattern.test(manual.trim())}
          onClick={addManual}
          type="button"
          variant="outline"
        >
          {t("Add")}
        </Button>
      </div>
      <p className="text-xs font-normal text-muted-foreground">
        {t("{value0} selected", { value0: selected.length })}
      </p>
    </div>
  )
}

/** Create or edit a personal or workspace Git connection. */
function GitConnectionDialog({
  open,
  scope,
  connection,
  onOpenChange,
  onSaved,
}: {
  open: boolean
  scope: GitScope
  connection: GitConnection | null
  onOpenChange: (open: boolean) => void
  onSaved: (connection: GitConnection) => void
}) {
  const { t } = useTranslations()
  const editing = Boolean(connection)
  // The dialog is remounted for every open (see useConnectionActions), so
  // its fields start from the connection being edited.
  const [provider, setProvider] = useState<GitProvider>(
    connection?.provider ?? "github"
  )
  const [baseUrl, setBaseUrl] = useState(
    connection?.provider === "gitlab" ? connection.baseUrl : ""
  )
  const [token, setToken] = useState("")
  const [label, setLabel] = useState(connection?.label ?? "")
  const [restricted, setRestricted] = useState(
    scope === "workspace" || Boolean(connection?.repositories.length)
  )
  const [repositories, setRepositories] = useState<string[]>(
    connection?.repositories ?? []
  )
  const [allowWrites, setAllowWrites] = useState(
    connection?.allowWrites ?? false
  )
  const [available, setAvailable] = useState<DiscoveredRepository[]>([])
  const [discovering, setDiscovering] = useState(false)
  const [saving, setSaving] = useState(false)

  function fail(caught: unknown, fallback: string) {
    toast.add({
      title: caught instanceof Error ? caught.message : t(fallback),
      type: "destructive",
      priority: "high",
      timeout: 10000,
    })
  }

  async function discover() {
    setDiscovering(true)
    try {
      const result = await api.post<{
        repositories: DiscoveredRepository[]
      }>(
        "/api/v1/git/connections/discover",
        connection && !token.trim()
          ? { connectionId: connection.id }
          : {
              provider,
              baseUrl: provider === "gitlab" ? baseUrl.trim() : "",
              token: token.trim(),
            }
      )
      setAvailable(result.repositories)
      if (result.repositories.length === 0)
        toast.add({
          title: t("The token cannot see any repositories."),
          type: "warning",
        })
    } catch (caught) {
      fail(caught, "The repositories could not be loaded.")
    } finally {
      setDiscovering(false)
    }
  }

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSaving(true)
    try {
      const chosen = restricted ? repositories : []
      const result = connection
        ? await api.patch<{ connection: GitConnection }>(
            `/api/v1/git/connections/${connection.id}`,
            {
              label: label.trim(),
              repositories: chosen,
              ...(scope === "personal" ? { allowWrites } : {}),
              ...(token.trim() ? { token: token.trim() } : {}),
            }
          )
        : await api.post<{ connection: GitConnection }>(
            "/api/v1/git/connections",
            {
              scope,
              provider,
              baseUrl: provider === "gitlab" ? baseUrl.trim() : "",
              token: token.trim(),
              label: label.trim(),
              repositories: chosen,
              allowWrites: scope === "personal" && allowWrites,
            }
          )
      onSaved(result.connection)
      toast.add({
        title: editing
          ? t("Git connection saved.")
          : t("Connected as {value0}.", {
              value0: result.connection.accountLogin,
            }),
        type: "success",
      })
      setSaving(false)
      onOpenChange(false)
    } catch (caught) {
      fail(caught, "The Git connection could not be saved.")
      setSaving(false)
    }
  }

  const canDiscover = connection ? true : Boolean(token.trim())
  const repositoriesMissing = restricted && repositories.length === 0
  const canSave =
    !saving && (editing || Boolean(token.trim())) && !repositoriesMissing

  return (
    <Dialog
      onOpenChange={(next) => {
        if (!saving) onOpenChange(next)
      }}
      open={open}
    >
      <Dialog.Content>
        <form onSubmit={(event) => void save(event)}>
          <Dialog.Header>
            <Dialog.Title>
              {editing
                ? t("Edit Git connection")
                : scope === "workspace"
                  ? t("Share a Git connection")
                  : t("Connect a Git account")}
            </Dialog.Title>
            <Dialog.Description>
              {scope === "workspace"
                ? t(
                    "Every member can then ask the chat about the repositories you choose here, and only about those. Members never see the token."
                  )
                : t(
                    "The token is checked with the host and stored encrypted. The chat only reads, unless you allow changes below."
                  )}
            </Dialog.Description>
          </Dialog.Header>
          <Dialog.Body className="flex flex-col gap-4">
            {!editing && (
              <>
                <div className="flex flex-col gap-1.5 text-sm font-medium">
                  <span id="git-provider">{t("Provider")}</span>
                  <Select
                    onValueChange={(value) => {
                      if (value === "github" || value === "gitlab") {
                        setProvider(value)
                        setAvailable([])
                      }
                    }}
                    value={provider}
                  >
                    <SelectTrigger aria-labelledby="git-provider">
                      <SelectValue>{providerLabels[provider]}</SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      <SelectGroup>
                        <SelectItem value="github">GitHub</SelectItem>
                        <SelectItem value="gitlab">GitLab</SelectItem>
                      </SelectGroup>
                    </SelectContent>
                  </Select>
                </div>
                {provider === "gitlab" && (
                  <label className="flex flex-col gap-1.5 text-sm font-medium">
                    {t("GitLab address")}
                    <Input
                      inputMode="url"
                      onChange={(event) => setBaseUrl(event.target.value)}
                      placeholder="https://gitlab.com"
                      value={baseUrl}
                    />
                    <span className="text-xs font-normal text-muted-foreground">
                      {t(
                        "Leave empty for gitlab.com. For your own GitLab enter its https address."
                      )}
                    </span>
                  </label>
                )}
              </>
            )}
            {editing && connection && (
              <p className="text-sm text-muted-foreground">
                {providerLabels[connection.provider]} · {connection.host} · @
                {connection.accountLogin}
              </p>
            )}
            <label className="flex flex-col gap-1.5 text-sm font-medium">
              {editing ? t("New access token (optional)") : t("Access token")}
              <Input
                autoComplete="off"
                autoFocus={!editing}
                maxLength={1024}
                onChange={(event) => setToken(event.target.value)}
                type="password"
                value={token}
              />
              <span className="text-xs font-normal text-muted-foreground">
                {editing
                  ? t("Leave empty to keep the current token.")
                  : t(tokenHints[scope][provider])}
              </span>
            </label>
            <label className="flex flex-col gap-1.5 text-sm font-medium">
              {t("Name (optional)")}
              <Input
                maxLength={80}
                onChange={(event) => setLabel(event.target.value)}
                placeholder={t("For example Company GitLab")}
                value={label}
              />
            </label>
            <div className="flex flex-col gap-2 text-sm font-medium">
              <div className="flex items-center justify-between gap-3">
                <span>{t("Repositories")}</span>
                <Button
                  disabled={!canDiscover || discovering}
                  onClick={() => void discover()}
                  size="sm"
                  type="button"
                  variant="ghost"
                >
                  <RefreshCw
                    aria-hidden="true"
                    className={cn("size-3.5", discovering && "animate-spin")}
                  />
                  {discovering ? t("Loading…") : t("Load from token")}
                </Button>
              </div>
              {scope === "personal" && (
                <label className="flex items-center gap-2 font-normal">
                  <Checkbox
                    checked={restricted}
                    onCheckedChange={(next) => setRestricted(Boolean(next))}
                  />
                  {t("Only use this token for selected repositories")}
                </label>
              )}
              {restricted ? (
                <RepositoryPicker
                  available={available}
                  onSelectedChange={setRepositories}
                  selected={repositories}
                />
              ) : (
                <p className="text-xs font-normal text-muted-foreground">
                  {t("The chat can read every repository the token can see.")}
                </p>
              )}
              {scope === "workspace" && (
                <p className="text-xs font-normal text-muted-foreground">
                  {t(
                    "Only the repositories selected here are shared, even if the token can see more."
                  )}
                </p>
              )}
            </div>
            {scope === "personal" ? (
              <label className="flex items-start gap-2 text-sm">
                <Checkbox
                  checked={allowWrites}
                  className="mt-0.5"
                  onCheckedChange={(next) => setAllowWrites(Boolean(next))}
                />
                <span className="flex flex-col gap-0.5">
                  <span className="font-medium">{t("Allow changes")}</span>
                  <span className="text-xs text-muted-foreground">
                    {t(
                      "The chat may create and update issues, comment, create branches, commit files and open pull or merge requests. You approve every change in the chat first. It never merges, deletes or commits to the default branch."
                    )}
                  </span>
                  {allowWrites && (
                    <span className="text-xs text-muted-foreground">
                      {t(writeTokenHints[provider])}
                    </span>
                  )}
                </span>
              </label>
            ) : (
              <p className="text-xs text-muted-foreground">
                {t(
                  "Shared connections only read. Members make changes with their own Git account."
                )}
              </p>
            )}
          </Dialog.Body>
          <Dialog.Footer>
            <Button
              disabled={saving}
              onClick={() => onOpenChange(false)}
              type="button"
              variant="outline"
            >
              {t("Cancel")}
            </Button>
            <Button disabled={!canSave} type="submit">
              {saving ? t("Checking…") : editing ? t("Save") : t("Connect")}
            </Button>
          </Dialog.Footer>
        </form>
      </Dialog.Content>
    </Dialog>
  )
}

/** Who used a shared connection recently. */
function GitUsageDialog({
  connection,
  onOpenChange,
}: {
  connection: GitConnection | null
  onOpenChange: (open: boolean) => void
}) {
  const { t, locale } = useTranslations()
  const [uses, setUses] = useState<GitConnectionUse[] | null>(null)
  const [retentionDays, setRetentionDays] = useState(90)
  const formatter = useMemo(
    () =>
      new Intl.DateTimeFormat(locale, {
        dateStyle: "medium",
        timeStyle: "short",
      }),
    [locale]
  )
  useEffect(() => {
    if (!connection) return
    let cancelled = false
    void api
      .get<{ uses: GitConnectionUse[]; retentionDays: number }>(
        `/api/v1/git/connections/${connection.id}/usage`
      )
      .then((result) => {
        if (cancelled) return
        setUses(result.uses)
        setRetentionDays(result.retentionDays)
      })
      .catch(() => {
        if (!cancelled) setUses([])
      })
    return () => {
      cancelled = true
    }
  }, [connection])

  return (
    <Dialog onOpenChange={onOpenChange} open={Boolean(connection)}>
      <Dialog.Content>
        <Dialog.Header>
          <Dialog.Title>
            {t("Usage of {value0}", { value0: connection?.label ?? "" })}
          </Dialog.Title>
          <Dialog.Description>
            {t("Who used this shared connection. Kept for {value0} days.", {
              value0: retentionDays,
            })}
          </Dialog.Description>
        </Dialog.Header>
        <Dialog.Body>
          {uses === null ? (
            <Skeleton className="h-16 w-full" />
          ) : uses.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              {t("Nobody has used it yet.")}
            </p>
          ) : (
            <ul className="max-h-80 divide-y divide-border overflow-y-auto text-sm">
              {uses.map((use, index) => (
                <li className="flex flex-col py-2" key={index}>
                  <span className="font-medium">
                    {use.userName || t("Deleted user")}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {[
                      formatter.format(new Date(use.usedAt)),
                      use.tool,
                      use.repository,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Dialog.Body>
      </Dialog.Content>
    </Dialog>
  )
}

function ConnectionRow({
  connection,
  onEdit,
  onRemove,
  onUsage,
}: {
  connection: GitConnection
  onEdit?: () => void
  onRemove?: () => void
  onUsage?: () => void
}) {
  const { t, locale } = useTranslations()
  const dateFormatter = useMemo(
    () =>
      new Intl.DateTimeFormat(locale, {
        month: "short",
        day: "numeric",
        year: "numeric",
      }),
    [locale]
  )
  const shown = connection.repositories.slice(0, 6)
  return (
    <li className="flex flex-wrap items-start gap-3 py-3 first:pt-0 last:pb-0">
      <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-muted text-muted-foreground">
        {connection.scope === "workspace" ? (
          <Users aria-hidden="true" className="size-5" />
        ) : (
          <GitBranch aria-hidden="true" className="size-5" />
        )}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <p className="truncate text-sm font-medium">{connection.label}</p>
          <Badge className="h-5 text-[11px]" variant="secondary">
            {providerLabels[connection.provider]}
          </Badge>
          {connection.allowWrites && (
            <Badge className="h-5 text-[11px]" variant="warning">
              {t("Changes allowed")}
            </Badge>
          )}
        </div>
        <p className="mt-1 text-xs text-muted-foreground">
          {[
            connection.host,
            `@${connection.accountLogin}`,
            connection.lastUsedAt
              ? t("Last used {value0}", {
                  value0: dateFormatter.format(new Date(connection.lastUsedAt)),
                })
              : t("Never used"),
          ].join(" · ")}
        </p>
        <div className="mt-1.5 flex flex-wrap gap-1">
          {connection.repositories.length === 0 ? (
            <span className="text-xs text-muted-foreground">
              {t("All repositories the token can see")}
            </span>
          ) : (
            <>
              {shown.map((repository) => (
                <code
                  className="rounded bg-muted px-1.5 py-0.5 text-[11px]"
                  key={repository}
                >
                  {repository}
                </code>
              ))}
              {connection.repositories.length > shown.length && (
                <span className="text-xs text-muted-foreground">
                  {t("+{value0} more", {
                    value0: connection.repositories.length - shown.length,
                  })}
                </span>
              )}
            </>
          )}
        </div>
      </div>
      {(onEdit || onRemove || onUsage) && (
        <div className="flex shrink-0 gap-1">
          {onUsage && (
            <Button onClick={onUsage} size="sm" variant="ghost">
              <History aria-hidden="true" className="size-3.5" />
              {t("Usage")}
            </Button>
          )}
          {onEdit && (
            <Button onClick={onEdit} size="sm" variant="ghost">
              <Pencil aria-hidden="true" className="size-3.5" />
              {t("Edit")}
            </Button>
          )}
          {onRemove && (
            <Button
              className="text-destructive hover:not-disabled:text-destructive"
              onClick={onRemove}
              size="sm"
              variant="ghost"
            >
              <Trash2 aria-hidden="true" className="size-3.5" />
              {t("Remove")}
            </Button>
          )}
        </div>
      )}
    </li>
  )
}

function ConnectionList({
  loading,
  connections,
  empty,
  renderRow,
}: {
  loading: boolean
  connections: GitConnection[]
  empty: string
  renderRow: (connection: GitConnection) => React.ReactNode
}) {
  if (loading)
    return (
      <div className="flex items-center gap-3 py-2">
        <Skeleton className="size-10 rounded-xl" />
        <div className="flex-1 space-y-2">
          <Skeleton className="h-4 w-32" />
          <Skeleton className="h-3 w-44" />
        </div>
      </div>
    )
  if (connections.length === 0)
    return <p className="py-2 text-sm text-muted-foreground">{empty}</p>
  return (
    <ul className="divide-y divide-border">{connections.map(renderRow)}</ul>
  )
}

/** Shared state for editing, removing and viewing usage of connections. */
function useConnectionActions(
  upsert: (connection: GitConnection) => void,
  remove: (connection: GitConnection) => void,
  showError: (caught: unknown, fallback: string) => void
) {
  const { t } = useTranslations()
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editing, setEditing] = useState<GitConnection | null>(null)
  const [removing, setRemoving] = useState<GitConnection | null>(null)
  const [removePending, setRemovePending] = useState(false)
  const [usage, setUsage] = useState<GitConnection | null>(null)
  const [dialogKey, setDialogKey] = useState(0)

  async function confirmRemove(connection: GitConnection) {
    setRemovePending(true)
    try {
      await api.delete(`/api/v1/git/connections/${connection.id}`)
      remove(connection)
      setRemoving(null)
      toast.add({ title: t("Git connection removed."), type: "success" })
    } catch (caught) {
      showError(caught, "The Git connection could not be removed.")
    } finally {
      setRemovePending(false)
    }
  }

  function dialogs(scope: GitScope) {
    return (
      <>
        <GitConnectionDialog
          connection={editing}
          key={dialogKey}
          onOpenChange={setDialogOpen}
          onSaved={upsert}
          open={dialogOpen}
          scope={editing?.scope ?? scope}
        />
        <GitUsageDialog
          connection={usage}
          key={usage?.id ?? "none"}
          onOpenChange={(open) => {
            if (!open) setUsage(null)
          }}
        />
        <ConfirmActionDialog
          confirmLabel={t("Remove")}
          description={
            removing?.scope === "workspace"
              ? t(
                  "Nobody in the workspace can read the repositories of “{value0}” through it any more. The token is deleted from JustAI; revoke it at the provider too if you no longer need it.",
                  { value0: removing?.label ?? "" }
                )
              : t(
                  "The chat can no longer read “{value0}”. The token is deleted from JustAI; revoke it at the provider too if you no longer need it.",
                  { value0: removing?.label ?? "" }
                )
          }
          destructive
          onConfirm={() => {
            if (removing) void confirmRemove(removing)
          }}
          onOpenChange={(open) => {
            if (!open && !removePending) setRemoving(null)
          }}
          open={Boolean(removing)}
          pending={removePending}
          title={t("Remove Git connection?")}
        />
      </>
    )
  }

  return {
    openCreate: () => {
      setEditing(null)
      setDialogKey((value) => value + 1)
      setDialogOpen(true)
    },
    openEdit: (connection: GitConnection) => {
      setEditing(connection)
      setDialogKey((value) => value + 1)
      setDialogOpen(true)
    },
    setRemoving,
    setUsage,
    dialogs,
  }
}

/**
 * Settings → Tools & integrations → Git: the person's own accounts, and the
 * connections the workspace shares with every member.
 */
export function GitIntegrationView({
  organizationId,
}: {
  organizationId?: string
}) {
  const { t, locale } = useTranslations()
  const { loading, data, upsert, remove, showError } = useGitConnections()
  const personalActions = useConnectionActions(upsert, remove, showError)
  const sharedActions = useConnectionActions(upsert, remove, showError)
  const manage = data.canManageWorkspace

  return (
    <div className="flex flex-col gap-5">
      <Card size="sm">
        <CardHeader>
          <div className="flex items-center justify-between gap-3">
            <CardTitle>{t("My Git accounts")}</CardTitle>
            {!loading && (
              <Badge variant="secondary">
                {data.personal.length.toLocaleString(locale)}
              </Badge>
            )}
          </div>
          <CardDescription>
            {t(
              "Connect GitHub or GitLab, including a self-hosted GitLab, and ask the chat about your repositories, issues, pull requests, commits and code. The chat only reads, unless you allow changes for an account."
            )}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ConnectionList
            connections={data.personal}
            empty={t("No Git account is connected yet.")}
            loading={loading}
            renderRow={(connection) => (
              <ConnectionRow
                connection={connection}
                key={connection.id}
                onEdit={() => personalActions.openEdit(connection)}
                onRemove={() => personalActions.setRemoving(connection)}
              />
            )}
          />
        </CardContent>
        <CardFooter className="justify-end border-t pt-3">
          <Button
            disabled={loading || !organizationId}
            onClick={personalActions.openCreate}
            size="sm"
          >
            <Plus data-icon="inline-start" />
            {t("Connect account")}
          </Button>
        </CardFooter>
      </Card>

      <Card size="sm">
        <CardHeader>
          <div className="flex items-center justify-between gap-3">
            <CardTitle>{t("Shared with the workspace")}</CardTitle>
            {!loading && (
              <Badge variant="secondary">
                {data.workspace.length.toLocaleString(locale)}
              </Badge>
            )}
          </div>
          <CardDescription>
            {manage
              ? t(
                  "Share read access to selected repositories with everyone in this workspace, for example with a project access token. The chat can only read the repositories listed on a connection, members never see the token, and every use is logged."
                )
              : t(
                  "Workspace admins share these repositories with everyone in the workspace. You can use them in the chat without your own token."
                )}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ConnectionList
            connections={data.workspace}
            empty={
              manage
                ? t("No Git connection is shared with this workspace yet.")
                : t(
                    "No Git connection is shared with this workspace yet. Workspace owners and admins can share one."
                  )
            }
            loading={loading}
            renderRow={(connection) => (
              <ConnectionRow
                connection={connection}
                key={connection.id}
                onEdit={
                  connection.canManage
                    ? () => sharedActions.openEdit(connection)
                    : undefined
                }
                onRemove={
                  connection.canManage
                    ? () => sharedActions.setRemoving(connection)
                    : undefined
                }
                onUsage={
                  connection.canManage
                    ? () => sharedActions.setUsage(connection)
                    : undefined
                }
              />
            )}
          />
        </CardContent>
        {manage && (
          <CardFooter className="justify-end border-t pt-3">
            <Button
              disabled={loading}
              onClick={sharedActions.openCreate}
              size="sm"
            >
              <Plus data-icon="inline-start" />
              {t("Share connection")}
            </Button>
          </CardFooter>
        )}
      </Card>
      {personalActions.dialogs("personal")}
      {sharedActions.dialogs("workspace")}
    </div>
  )
}
