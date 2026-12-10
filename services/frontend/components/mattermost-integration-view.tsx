"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import { MessagesSquare, Pencil, Plus, Trash2 } from "lucide-react"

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
import { Dialog } from "@/components/panelui/dialog"
import { Input } from "@/components/panelui/input"
import { Skeleton } from "@/components/ui/skeleton"
import { toast } from "@/components/ui/toast"
import { api } from "@/lib/api"

export type MattermostConnection = {
  id: string
  baseUrl: string
  host: string
  label: string
  accountUsername: string
  accountName?: string
  lastUsedAt?: string
  createdAt: string
}

type MattermostConnectionsResponse = {
  connections: MattermostConnection[]
  max: number
}

function useShowError() {
  const { t } = useTranslations()
  return useCallback(
    (caught: unknown, fallback: string) =>
      toast.add({
        title: caught instanceof Error ? caught.message : t(fallback),
        type: "destructive",
        priority: "high",
        timeout: 10000,
      }),
    [t]
  )
}

/** Connect a Mattermost account, or rename one and replace its token. */
function MattermostConnectionDialog({
  open,
  connection,
  onOpenChange,
  onSaved,
}: {
  open: boolean
  connection: MattermostConnection | null
  onOpenChange: (open: boolean) => void
  onSaved: (connection: MattermostConnection) => void
}) {
  const { t } = useTranslations()
  const showError = useShowError()
  const editing = Boolean(connection)
  // Remounted for every open, so the fields start from the connection.
  const [baseUrl, setBaseUrl] = useState("")
  const [token, setToken] = useState("")
  const [label, setLabel] = useState(connection?.label ?? "")
  const [saving, setSaving] = useState(false)

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSaving(true)
    try {
      const result = connection
        ? await api.patch<{ connection: MattermostConnection }>(
            `/api/v1/mattermost/connections/${connection.id}`,
            {
              label: label.trim(),
              ...(token.trim() ? { token: token.trim() } : {}),
            }
          )
        : await api.post<{ connection: MattermostConnection }>(
            "/api/v1/mattermost/connections",
            {
              baseUrl: baseUrl.trim(),
              token: token.trim(),
              label: label.trim(),
            }
          )
      onSaved(result.connection)
      toast.add({
        title: editing
          ? t("Mattermost connection saved.")
          : t("Connected as {value0}.", {
              value0: `@${result.connection.accountUsername}`,
            }),
        type: "success",
      })
      setSaving(false)
      onOpenChange(false)
    } catch (caught) {
      showError(caught, "The Mattermost connection could not be saved.")
      setSaving(false)
    }
  }

  const canSave =
    !saving && (editing || (Boolean(baseUrl.trim()) && Boolean(token.trim())))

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
                ? t("Edit Mattermost connection")
                : t("Connect a Mattermost account")}
            </Dialog.Title>
            <Dialog.Description>
              {t(
                "The token is checked with the server and stored encrypted. The chat posts as this account, and only after you approve each message."
              )}
            </Dialog.Description>
          </Dialog.Header>
          <Dialog.Body className="flex flex-col gap-4">
            {editing && connection ? (
              <p className="text-sm text-muted-foreground">
                {connection.host} · @{connection.accountUsername}
              </p>
            ) : (
              <label className="flex flex-col gap-1.5 text-sm font-medium">
                {t("Server address")}
                <Input
                  autoFocus
                  inputMode="url"
                  maxLength={512}
                  onChange={(event) => setBaseUrl(event.target.value)}
                  placeholder="https://chat.example.com"
                  value={baseUrl}
                />
              </label>
            )}
            <label className="flex flex-col gap-1.5 text-sm font-medium">
              {editing ? t("New access token (optional)") : t("Access token")}
              <Input
                autoComplete="off"
                maxLength={512}
                onChange={(event) => setToken(event.target.value)}
                type="password"
                value={token}
              />
              <span className="text-xs font-normal text-muted-foreground">
                {editing
                  ? t(
                      "Leave empty to keep the current token. A new token must belong to the same account."
                    )
                  : t(
                      "Create a personal access token in Mattermost under Profile → Security → Personal access tokens, or use a bot account's token. If the option is missing, a system admin has to enable personal access tokens."
                    )}
              </span>
            </label>
            <label className="flex flex-col gap-1.5 text-sm font-medium">
              {t("Name (optional)")}
              <Input
                maxLength={80}
                onChange={(event) => setLabel(event.target.value)}
                placeholder={t("For example Team chat")}
                value={label}
              />
            </label>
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

function MattermostConnectionRow({
  connection,
  onEdit,
  onRemove,
}: {
  connection: MattermostConnection
  onEdit: () => void
  onRemove: () => void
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
  return (
    <li className="flex flex-wrap items-start gap-3 py-3 first:pt-0 last:pb-0">
      <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-muted text-muted-foreground">
        <MessagesSquare aria-hidden="true" className="size-5" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium">{connection.label}</p>
        <p className="mt-1 text-xs text-muted-foreground">
          {[
            connection.host,
            `@${connection.accountUsername}`,
            connection.lastUsedAt
              ? t("Last used {value0}", {
                  value0: dateFormatter.format(new Date(connection.lastUsedAt)),
                })
              : t("Never used"),
          ].join(" · ")}
        </p>
      </div>
      <div className="flex shrink-0 gap-1">
        <Button onClick={onEdit} size="sm" variant="ghost">
          <Pencil aria-hidden="true" className="size-3.5" />
          {t("Edit")}
        </Button>
        <Button
          className="text-destructive hover:not-disabled:text-destructive"
          onClick={onRemove}
          size="sm"
          variant="ghost"
        >
          <Trash2 aria-hidden="true" className="size-3.5" />
          {t("Remove")}
        </Button>
      </div>
    </li>
  )
}

/**
 * Settings → Tools & integrations → Mattermost: the person's own accounts the
 * chat may post with, each message after their approval.
 */
export function MattermostIntegrationView({
  organizationId,
}: {
  organizationId?: string
}) {
  const { t, locale } = useTranslations()
  const showError = useShowError()
  const [loading, setLoading] = useState(true)
  const [data, setData] = useState<MattermostConnectionsResponse>({
    connections: [],
    max: 5,
  })
  const [dialogOpen, setDialogOpen] = useState(false)
  const [dialogKey, setDialogKey] = useState(0)
  const [editing, setEditing] = useState<MattermostConnection | null>(null)
  const [removing, setRemoving] = useState<MattermostConnection | null>(null)
  const [removePending, setRemovePending] = useState(false)

  useEffect(() => {
    let cancelled = false
    void api
      .get<MattermostConnectionsResponse>("/api/v1/mattermost/connections")
      .then((result) => {
        if (!cancelled) setData(result)
      })
      .catch((caught) => {
        if (!cancelled)
          showError(caught, "Mattermost connections could not be loaded.")
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [showError, organizationId])

  function upsert(connection: MattermostConnection) {
    setData((current) => ({
      ...current,
      connections: current.connections.some(
        (item) => item.id === connection.id
      )
        ? current.connections.map((item) =>
            item.id === connection.id ? connection : item
          )
        : [...current.connections, connection],
    }))
  }

  function openDialog(connection: MattermostConnection | null) {
    setEditing(connection)
    setDialogKey((value) => value + 1)
    setDialogOpen(true)
  }

  async function confirmRemove(connection: MattermostConnection) {
    setRemovePending(true)
    try {
      await api.delete(`/api/v1/mattermost/connections/${connection.id}`)
      setData((current) => ({
        ...current,
        connections: current.connections.filter(
          (item) => item.id !== connection.id
        ),
      }))
      setRemoving(null)
      toast.add({ title: t("Mattermost connection removed."), type: "success" })
    } catch (caught) {
      showError(caught, "The Mattermost connection could not be removed.")
    } finally {
      setRemovePending(false)
    }
  }

  const atLimit = data.connections.length >= data.max

  return (
    <div className="flex flex-col gap-5">
      <Card size="sm">
        <CardHeader>
          <div className="flex items-center justify-between gap-3">
            <CardTitle>{t("My Mattermost accounts")}</CardTitle>
            {!loading && (
              <Badge variant="secondary">
                {data.connections.length.toLocaleString(locale)}
              </Badge>
            )}
          </div>
          <CardDescription>
            {t(
              "Connect Mattermost and ask the chat to post a message for you: to a channel, as a direct message or as a reply in a thread. You see every message and approve it in the chat before it is sent."
            )}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="flex items-center gap-3 py-2">
              <Skeleton className="size-10 rounded-xl" />
              <div className="flex-1 space-y-2">
                <Skeleton className="h-4 w-32" />
                <Skeleton className="h-3 w-44" />
              </div>
            </div>
          ) : data.connections.length === 0 ? (
            <p className="py-2 text-sm text-muted-foreground">
              {t("No Mattermost account is connected yet.")}
            </p>
          ) : (
            <ul className="divide-y divide-border">
              {data.connections.map((connection) => (
                <MattermostConnectionRow
                  connection={connection}
                  key={connection.id}
                  onEdit={() => openDialog(connection)}
                  onRemove={() => setRemoving(connection)}
                />
              ))}
            </ul>
          )}
        </CardContent>
        <CardFooter className="justify-end border-t pt-3">
          <Button
            disabled={loading || !organizationId || atLimit}
            onClick={() => openDialog(null)}
            size="sm"
          >
            <Plus data-icon="inline-start" />
            {t("Connect account")}
          </Button>
        </CardFooter>
      </Card>
      <MattermostConnectionDialog
        connection={editing}
        key={dialogKey}
        onOpenChange={setDialogOpen}
        onSaved={upsert}
        open={dialogOpen}
      />
      <ConfirmActionDialog
        confirmLabel={t("Remove")}
        description={t(
          "The chat can no longer post as “{value0}”. The token is deleted from JustAI; revoke it in Mattermost too if you no longer need it.",
          { value0: removing?.label ?? "" }
        )}
        destructive
        onConfirm={() => {
          if (removing) void confirmRemove(removing)
        }}
        onOpenChange={(open) => {
          if (!open && !removePending) setRemoving(null)
        }}
        open={Boolean(removing)}
        pending={removePending}
        title={t("Remove Mattermost connection?")}
      />
    </div>
  )
}
