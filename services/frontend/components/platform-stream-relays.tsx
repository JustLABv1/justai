"use client"

import { MoreHorizontal, Pencil, Plus, TestTube2, Trash2 } from "lucide-react"
import { type FormEvent, useEffect, useState } from "react"

import { ConfirmActionDialog } from "@/components/confirm-action-dialog"
import { useTranslations } from "@/components/locale-provider"
import { Badge } from "@/components/panelui/badge"
import { Button } from "@/components/panelui/button"
import { Field } from "@/components/panelui/field"
import { Frame } from "@/components/panelui/frame"
import { Input } from "@/components/panelui/input"
import { Menu } from "@/components/panelui/menu"
import { Sheet } from "@/components/panelui/sheet"
import { Spinner } from "@/components/panelui/spinner"
import { Switch } from "@/components/panelui/switch"
import {
  StreamRelaySources,
  useStreamRelayHealth,
} from "@/components/stream-relay-sources"
import { api } from "@/lib/api"
import { notifyError, notifySuccess } from "@/lib/feedback"

type ConfiguredRelay = { name: string; url: string }

type StreamRelay = {
  id: string
  name: string
  url: string
  enabled: boolean
  tokenSet: boolean
  shadowed: boolean
  lastTestedAt?: string
  lastError?: string
}

type StreamRelays = {
  configured: ConfiguredRelay[]
  relays: StreamRelay[]
  max: number
}

type Form = { name: string; url: string; token: string; enabled: boolean }

const emptyForm: Form = { name: "", url: "", token: "", enabled: true }

/** The relay's name, or its host when it has none. */
function relayLabel(relay: { name: string; url: string }) {
  if (relay.name.trim()) return relay.name
  try {
    return new URL(relay.url).host
  } catch {
    return relay.url
  }
}

/**
 * Stream relays: the ones from the server configuration read-only, plus the ones
 * a platform admin adds here.
 */
export function PlatformStreamRelays() {
  const { t, locale } = useTranslations()
  const [data, setData] = useState<StreamRelays | null>(null)
  const [editing, setEditing] = useState<StreamRelay | "new" | null>(null)
  const [form, setForm] = useState<Form>(emptyForm)
  const [saving, setSaving] = useState(false)
  const [testingId, setTestingId] = useState("")
  const [removeTarget, setRemoveTarget] = useState<StreamRelay | null>(null)
  const [removing, setRemoving] = useState(false)
  const healthOf = useStreamRelayHealth(data)

  useEffect(() => {
    let cancelled = false
    void api
      .get<StreamRelays>("/api/v1/admin/stream-relays")
      .then((result) => {
        if (!cancelled) setData(result)
      })
      .catch((caught) =>
        notifyError(
          t("Stream relays could not be loaded."),
          caught,
          t("Try again.")
        )
      )
    return () => {
      cancelled = true
    }
  }, [t])

  const openNew = () => {
    setForm(emptyForm)
    setEditing("new")
  }
  const openEdit = (relay: StreamRelay) => {
    setForm({
      name: relay.name,
      url: relay.url,
      token: "",
      enabled: relay.enabled,
    })
    setEditing(relay)
  }

  const save = async (event: FormEvent) => {
    event.preventDefault()
    if (!editing) return
    setSaving(true)
    try {
      const body = {
        name: form.name,
        url: form.url,
        token: form.token || undefined,
        enabled: form.enabled,
      }
      const result =
        editing === "new"
          ? await api.post<StreamRelays>("/api/v1/admin/stream-relays", body)
          : await api.put<StreamRelays>(
              `/api/v1/admin/stream-relays/${editing.id}`,
              body
            )
      setData(result)
      setEditing(null)
      notifySuccess(t("Stream relay saved."))
    } catch (caught) {
      notifyError(
        t("The stream relay could not be saved."),
        caught,
        t("Check the values and try again.")
      )
    } finally {
      setSaving(false)
    }
  }

  const test = async (relay: StreamRelay) => {
    setTestingId(relay.id)
    const update = (change: Partial<StreamRelay>) =>
      setData((current) =>
        current
          ? {
              ...current,
              relays: current.relays.map((item) =>
                item.id === relay.id ? { ...item, ...change } : item
              ),
            }
          : current
      )
    try {
      const result = await api.post<{ sources: number }>(
        `/api/v1/admin/stream-relays/${relay.id}/test`
      )
      update({ lastTestedAt: new Date().toISOString(), lastError: "" })
      notifySuccess(
        t("{value0} is reachable and offers {value1} sources.", {
          value0: relayLabel(relay),
          value1: result.sources,
        })
      )
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : String(caught)
      update({ lastTestedAt: new Date().toISOString(), lastError: message })
      notifyError(t("The connection test failed."), caught, message)
    } finally {
      setTestingId("")
    }
  }

  const remove = async (relay: StreamRelay) => {
    setRemoving(true)
    try {
      setData(
        await api.delete<StreamRelays>(
          `/api/v1/admin/stream-relays/${relay.id}`
        )
      )
      setRemoveTarget(null)
      notifySuccess(t("Stream relay deleted."))
    } catch (caught) {
      notifyError(
        t("The stream relay could not be deleted."),
        caught,
        t("Try again.")
      )
    } finally {
      setRemoving(false)
    }
  }

  const time = new Intl.DateTimeFormat(locale, {
    dateStyle: "short",
    timeStyle: "short",
  })
  const inUse = data
    ? data.configured.length +
      data.relays.filter((relay) => relay.enabled && !relay.shadowed).length
    : 0

  return (
    <Frame>
      <Frame.Header>
        <Frame.Title>{t("Stream relays")}</Frame.Title>
        <Frame.Description>
          {t(
            "Record livestreams and Bundestag speeches through a relay outside your network. Sources of every relay appear when a live transcription is created."
          )}
        </Frame.Description>
        <Frame.Action>
          <Button
            disabled={!data || inUse >= data.max}
            onClick={openNew}
            size="sm"
            variant="outline"
          >
            <Plus data-icon="inline-start" />
            {t("Add relay")}
          </Button>
        </Frame.Action>
      </Frame.Header>
      <Frame.Panel>
        {!data ? (
          <p className="flex items-center gap-2 p-4 text-sm text-muted-foreground">
            <Spinner /> {t("Loading…")}
          </p>
        ) : data.configured.length + data.relays.length === 0 ? (
          <p className="p-4 text-sm text-muted-foreground">
            {t("No stream relay is set up.")}
          </p>
        ) : (
          <>
            {data.configured.map((relay) => (
              <Frame.Row key={relay.url} className="gap-5 py-4">
                <Frame.Content>
                  <Frame.Title as="p">{relay.name}</Frame.Title>
                  <Frame.Description title={relay.url}>
                    {relay.url}
                  </Frame.Description>
                  <StreamRelaySources relay={healthOf(relay.url)} />
                </Frame.Content>
                <Frame.Actions className="self-start">
                  <Badge variant="outline">{t("Server configuration")}</Badge>
                </Frame.Actions>
              </Frame.Row>
            ))}
            {data.relays.map((relay) => (
              <Frame.Row key={relay.id} className="gap-5 py-4">
                <Frame.Content>
                  <Frame.Title as="p">{relayLabel(relay)}</Frame.Title>
                  <Frame.Description title={relay.url}>
                    {relay.url}
                  </Frame.Description>
                  <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                    <Badge
                      variant={
                        relay.shadowed
                          ? "warning"
                          : relay.lastError
                            ? "destructive"
                            : relay.enabled
                              ? "success"
                              : "secondary"
                      }
                    >
                      {t(
                        relay.shadowed
                          ? "Set in the server configuration"
                          : relay.lastError
                            ? "Test failed"
                            : relay.enabled
                              ? "Enabled"
                              : "Disabled"
                      )}
                    </Badge>
                    {relay.lastTestedAt && !relay.lastError ? (
                      <span>
                        {t("Last tested")}{" "}
                        {time.format(new Date(relay.lastTestedAt))}
                      </span>
                    ) : null}
                  </div>
                  {relay.lastError ? (
                    <p className="mt-1 text-xs break-words text-destructive">
                      {relay.lastError}
                    </p>
                  ) : null}
                  {relay.enabled && !relay.shadowed ? (
                    <StreamRelaySources relay={healthOf(relay.url)} />
                  ) : null}
                </Frame.Content>
                <Frame.Actions className="self-start">
                  {testingId === relay.id && (
                    <Spinner
                      className="size-4 text-muted-foreground"
                      aria-label={t("Test connection")}
                    />
                  )}
                  <Menu>
                    <Menu.Trigger
                      render={
                        <Button
                          size="icon-sm"
                          variant="ghost"
                          aria-label={t("Actions for {value0}", {
                            value0: relayLabel(relay),
                          })}
                        />
                      }
                    >
                      <MoreHorizontal />
                    </Menu.Trigger>
                    <Menu.Content align="end">
                      <Menu.Item onClick={() => openEdit(relay)}>
                        <Pencil />
                        {t("Edit")}
                      </Menu.Item>
                      <Menu.Item
                        disabled={Boolean(testingId)}
                        onClick={() => void test(relay)}
                      >
                        <TestTube2 />
                        {t("Test connection")}
                      </Menu.Item>
                      <Menu.Separator />
                      <Menu.Item
                        variant="destructive"
                        onClick={() => setRemoveTarget(relay)}
                      >
                        <Trash2 />
                        {t("Delete relay")}
                      </Menu.Item>
                    </Menu.Content>
                  </Menu>
                </Frame.Actions>
              </Frame.Row>
            ))}
          </>
        )}
      </Frame.Panel>
      {data ? (
        <Frame.Footer>
          <span className="text-xs text-muted-foreground">
            {t(
              "{value0} of at most {value1} relays in use. Relays from the server configuration take precedence.",
              { value0: inUse, value1: data.max }
            )}
          </span>
        </Frame.Footer>
      ) : null}

      <Sheet
        side="right"
        open={editing !== null}
        dismissible={!saving}
        onOpenChange={(open) => {
          if (!saving && !open) setEditing(null)
        }}
      >
        <Sheet.Content className="w-[min(36rem,calc(100vw-2*var(--sheet-gap)))]!">
          <Sheet.Header>
            <Sheet.Title>
              {t(editing === "new" ? "Add stream relay" : "Edit stream relay")}
            </Sheet.Title>
            <Sheet.Description>
              {t(
                "Use the relay's HTTPS address without a path and the token it was started with."
              )}
            </Sheet.Description>
          </Sheet.Header>
          <form
            className="flex min-h-0 flex-1 flex-col"
            onSubmit={(event) => void save(event)}
          >
            <Sheet.Body className="flex flex-col gap-4">
              <Field disabled={saving}>
                <Field.Label>{t("Name")}</Field.Label>
                <Input
                  maxLength={80}
                  onChange={(event) =>
                    setForm({ ...form, name: event.target.value })
                  }
                  placeholder={t("Shown in the source picker")}
                  value={form.name}
                />
              </Field>
              <Field disabled={saving}>
                <Field.Label>{t("Address")}</Field.Label>
                <Input
                  autoComplete="off"
                  onChange={(event) =>
                    setForm({ ...form, url: event.target.value })
                  }
                  placeholder="https://relay.example.org"
                  required
                  type="url"
                  value={form.url}
                />
              </Field>
              <Field disabled={saving}>
                <Field.Label>{t("Relay token")}</Field.Label>
                <Input
                  autoComplete="new-password"
                  onChange={(event) =>
                    setForm({ ...form, token: event.target.value })
                  }
                  placeholder={
                    editing !== "new" ? t("Leave blank to preserve") : ""
                  }
                  required={editing === "new"}
                  type="password"
                  value={form.token}
                />
                <Field.Description>
                  {t("At least 32 characters. It is stored encrypted.")}
                </Field.Description>
              </Field>
              <label className="flex items-center justify-between gap-4 text-sm">
                {t("Use this relay")}
                <Switch
                  checked={form.enabled}
                  disabled={saving}
                  onCheckedChange={(checked) =>
                    setForm({ ...form, enabled: checked })
                  }
                  size="sm"
                />
              </label>
            </Sheet.Body>
            <Sheet.Footer className="sm:flex-row sm:justify-end">
              <Button
                disabled={saving}
                onClick={() => setEditing(null)}
                type="button"
                variant="outline"
              >
                {t("Cancel")}
              </Button>
              <Button disabled={saving} loading={saving} type="submit">
                {t(saving ? "Saving…" : "Save")}
              </Button>
            </Sheet.Footer>
          </form>
        </Sheet.Content>
      </Sheet>
      <ConfirmActionDialog
        open={Boolean(removeTarget)}
        title={t("Delete {value0}?", {
          value0: removeTarget ? relayLabel(removeTarget) : "",
        })}
        description={t(
          "Live transcriptions that record from this relay stop receiving audio."
        )}
        confirmLabel={t("Delete relay")}
        pending={removing}
        onOpenChange={(open) => !open && setRemoveTarget(null)}
        onConfirm={() => {
          if (removeTarget) return remove(removeTarget)
        }}
      />
    </Frame>
  )
}
