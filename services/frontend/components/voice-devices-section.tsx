"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import {
  AudioLines,
  Check,
  Copy,
  Plus,
  Settings2,
  Speaker,
  Trash2,
} from "lucide-react"

import { ConfirmActionDialog } from "@/components/confirm-action-dialog"
import { HelpLink } from "@/components/help-link"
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
import { Select } from "@/components/panelui/select"
import { Switch } from "@/components/panelui/switch"
import { Textarea } from "@/components/panelui/textarea"
import { Skeleton } from "@/components/ui/skeleton"
import { toast } from "@/components/ui/toast"
import { api } from "@/lib/api"
import { languageItemsFor } from "@/lib/transcription-languages"
import type { Endpoint, Organization } from "@/lib/types"

type VoiceDevice = {
  id: string
  name: string
  model: string
  softwareVersion: string
  chatEndpointId: string | null
  transcriptionEndpointId: string | null
  speechEndpointId: string | null
  voice: string
  language: string
  instructions: string
  verifyWakeWord: boolean
  followUp: boolean
  speakReminders: boolean
  lastSeenAt: string | null
  createdAt: string
}

type KnownVoice = {
  id: string
  name: string
  /** False while it has heard too little of the voice to recognise it. */
  ready: boolean
  createdAt: string
}

type EndpointField =
  "chatEndpointId" | "transcriptionEndpointId" | "speechEndpointId"

const AUTOMATIC = "automatic"

const endpointFields: {
  key: EndpointField
  label: string
  suits: (endpoint: Endpoint) => boolean
}[] = [
  {
    key: "chatEndpointId",
    label: "Answers",
    suits: (endpoint) => endpoint.capabilities.chat === true,
  },
  {
    key: "transcriptionEndpointId",
    label: "Speech recognition",
    suits: (endpoint) =>
      Boolean(
        endpoint.capabilities.transcription ||
        endpoint.capabilities["chunked-transcription"] ||
        endpoint.capabilities["realtime-transcription"]
      ),
  },
  {
    key: "speechEndpointId",
    label: "Speech output",
    suits: (endpoint) =>
      ["openai", "openai-compatible"].includes(endpoint.providerType) &&
      (endpoint.capabilities.tts === true || Boolean(endpoint.speechModel)),
  },
]

/** Smart speakers and other voice devices paired with this account. */
export function VoiceDevicesSection({
  organization,
}: {
  organization?: Organization
}) {
  const { t, locale } = useTranslations()
  const dateFormatter = useMemo(
    () =>
      new Intl.DateTimeFormat(locale, {
        dateStyle: "medium",
        timeStyle: "short",
      }),
    [locale]
  )
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [devices, setDevices] = useState<VoiceDevice[]>([])
  const [endpoints, setEndpoints] = useState<Endpoint[]>([])
  const [adding, setAdding] = useState(false)
  const [withToken, setWithToken] = useState(false)
  const [name, setName] = useState("")
  const [code, setCode] = useState("")
  const [secret, setSecret] = useState("")
  const [copied, setCopied] = useState(false)
  const [editing, setEditing] = useState<VoiceDevice | null>(null)
  const [removing, setRemoving] = useState<VoiceDevice | null>(null)
  const [voices, setVoices] = useState<KnownVoice[]>([])
  const [forgetting, setForgetting] = useState<KnownVoice | null>(null)
  const [busy, setBusy] = useState(false)

  const showError = useCallback(
    (caught: unknown, fallback: string) =>
      toast.add({
        title: t(caught instanceof Error ? caught.message : fallback),
        type: "destructive",
        priority: "high",
        timeout: 10000,
      }),
    [t]
  )

  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    void Promise.all([
      api.get<VoiceDevice[]>("/api/v1/voice-devices", { signal }),
      api.get<{ endpoints: Endpoint[] }>("/api/v1/endpoints", { signal }),
      api.get<KnownVoice[]>("/api/v1/voice-profiles", { signal }),
    ])
      .then(([loaded, available, known]) => {
        setDevices(loaded)
        setVoices(known)
        setEndpoints(available.endpoints.filter((item) => item.enabled))
      })
      .catch((caught) => {
        if (signal.aborted) return
        setFailed(true)
        showError(caught, "Voice devices could not be loaded.")
      })
      .finally(() => {
        if (!signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [attempt, showError])

  function closeAddDialog(open: boolean) {
    if (open || busy) return
    setAdding(false)
    setWithToken(false)
    setName("")
    setCode("")
    setSecret("")
    setCopied(false)
  }

  async function addDevice(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    try {
      const result = await api.post<{ device: VoiceDevice; secret?: string }>(
        "/api/v1/voice-devices",
        { name: name.trim(), code: withToken ? "" : code.trim() }
      )
      setDevices((current) => [...current, result.device])
      if (result.secret) {
        setSecret(result.secret)
      } else {
        setAdding(false)
        setName("")
        setCode("")
        toast.add({ title: t("Voice device connected."), type: "success" })
      }
    } catch (caught) {
      showError(caught, "The voice device could not be added.")
    } finally {
      setBusy(false)
    }
  }

  async function saveDevice(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!editing) return
    setBusy(true)
    try {
      const saved = await api.patch<VoiceDevice>(
        `/api/v1/voice-devices/${editing.id}`,
        {
          ...editing,
          chatEndpointId: editing.chatEndpointId ?? "",
          transcriptionEndpointId: editing.transcriptionEndpointId ?? "",
          speechEndpointId: editing.speechEndpointId ?? "",
        }
      )
      setDevices((current) =>
        current.map((item) => (item.id === saved.id ? saved : item))
      )
      setEditing(null)
      toast.add({ title: t("Voice device saved."), type: "success" })
    } catch (caught) {
      showError(caught, "The voice device could not be saved.")
    } finally {
      setBusy(false)
    }
  }

  async function removeDevice(device: VoiceDevice) {
    setBusy(true)
    try {
      await api.delete(`/api/v1/voice-devices/${device.id}`)
      setDevices((current) => current.filter((item) => item.id !== device.id))
      setRemoving(null)
      toast.add({ title: t("Voice device removed."), type: "success" })
    } catch (caught) {
      showError(caught, "The voice device could not be removed.")
    } finally {
      setBusy(false)
    }
  }

  async function forgetVoice(voice: KnownVoice) {
    setBusy(true)
    try {
      await api.delete(`/api/v1/voice-profiles/${voice.id}`)
      setVoices((current) => current.filter((item) => item.id !== voice.id))
      setForgetting(null)
      toast.add({ title: t("Voice deleted."), type: "success" })
    } catch (caught) {
      showError(caught, "The voice could not be deleted.")
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <Card size="sm">
        <CardHeader>
          <div className="flex items-center justify-between gap-3">
            <CardTitle>{t("Voice devices")}</CardTitle>
            <HelpLink article="user/voice-devices" />
          </div>
          <CardDescription>
            {t(
              "Talk to JustAI through a smart speaker. A device answers as you, in the workspace it was added in, and its chats appear in your history."
            )}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="flex items-center gap-3 py-2">
              <Skeleton className="size-10 rounded-xl" />
              <Skeleton className="h-4 w-40" />
            </div>
          ) : failed ? (
            <div className="flex flex-wrap items-center justify-between gap-3 py-2">
              <p className="text-sm text-muted-foreground">
                {t("Voice devices could not be loaded.")}
              </p>
              <Button
                onClick={() => {
                  setFailed(false)
                  setLoading(true)
                  setAttempt((value) => value + 1)
                }}
                size="sm"
                variant="outline"
              >
                {t("Try again")}
              </Button>
            </div>
          ) : devices.length === 0 ? (
            <p className="py-2 text-sm text-muted-foreground">
              {t("You have no voice devices in this workspace yet.")}
            </p>
          ) : (
            <ul className="divide-y divide-border">
              {devices.map((device) => (
                <li
                  className="flex flex-wrap items-center gap-3 py-3 first:pt-0 last:pb-0"
                  key={device.id}
                >
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-muted text-muted-foreground">
                    <Speaker aria-hidden="true" className="size-5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <p className="truncate text-sm font-medium">
                        {device.name}
                      </p>
                      {!device.lastSeenAt && (
                        <Badge variant="secondary">
                          {t("Not connected yet")}
                        </Badge>
                      )}
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {[
                        [device.model, device.softwareVersion]
                          .filter(Boolean)
                          .join(" "),
                        device.lastSeenAt &&
                          t("Last used {value0}", {
                            value0: dateFormatter.format(
                              new Date(device.lastSeenAt)
                            ),
                          }),
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                  </div>
                  <div className="flex shrink-0 gap-1">
                    <Button
                      aria-label={t("Settings")}
                      className="max-sm:px-2"
                      onClick={() => setEditing(device)}
                      size="sm"
                      variant="ghost"
                    >
                      <Settings2 aria-hidden="true" className="size-3.5" />
                      <span className="max-sm:hidden">{t("Settings")}</span>
                    </Button>
                    <Button
                      aria-label={t("Remove {value0}", { value0: device.name })}
                      className="text-destructive hover:not-disabled:text-destructive"
                      onClick={() => setRemoving(device)}
                      size="icon-sm"
                      variant="ghost"
                    >
                      <Trash2 aria-hidden="true" />
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
        <CardFooter className="justify-end border-t pt-3">
          <Button
            disabled={loading || failed || !organization}
            onClick={() => setAdding(true)}
            size="sm"
          >
            <Plus data-icon="inline-start" />
            {t("Add device")}
          </Button>
        </CardFooter>
      </Card>

      {(devices.length > 0 || voices.length > 0) && (
        <Card size="sm">
          <CardHeader>
            <div className="flex items-center justify-between gap-3">
              <CardTitle>{t("Known voices")}</CardTitle>
              <HelpLink anchor="voices" article="user/voice-devices" />
            </div>
            <CardDescription>
              {t(
                "Voice devices can tell who is speaking and keep people’s chats apart. JustAI keeps an encrypted voiceprint for this, no recordings."
              )}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {voices.length === 0 ? (
              <p className="py-2 text-sm text-muted-foreground">
                {t(
                  "No voice is known yet. Say “Learn my voice” to a device to start."
                )}
              </p>
            ) : (
              <ul className="divide-y divide-border">
                {voices.map((voice) => (
                  <li
                    className="flex items-center gap-3 py-3 first:pt-0 last:pb-0"
                    key={voice.id}
                  >
                    <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-muted text-muted-foreground">
                      <AudioLines aria-hidden="true" className="size-5" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <p className="truncate text-sm font-medium">
                          {voice.name}
                        </p>
                        {!voice.ready && (
                          <Badge variant="secondary">
                            {t("Not finished yet")}
                          </Badge>
                        )}
                      </div>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {t("Learnt on {value0}", {
                          value0: dateFormatter.format(
                            new Date(voice.createdAt)
                          ),
                        })}
                      </p>
                    </div>
                    <Button
                      aria-label={t("Delete the voice of {value0}", {
                        value0: voice.name,
                      })}
                      className="text-destructive hover:not-disabled:text-destructive"
                      onClick={() => setForgetting(voice)}
                      size="icon-sm"
                      variant="ghost"
                    >
                      <Trash2 aria-hidden="true" />
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      )}

      <Dialog onOpenChange={closeAddDialog} open={adding}>
        <Dialog.Content>
          {secret ? (
            <>
              <Dialog.Header>
                <Dialog.Title>{t("Copy the device token")}</Dialog.Title>
                <Dialog.Description>
                  {t(
                    "This is the only time the token is shown. Enter it on the device."
                  )}
                </Dialog.Description>
              </Dialog.Header>
              <Dialog.Body>
                <div className="flex items-center gap-2 rounded-lg bg-muted/40 py-1 pr-1 pl-3">
                  <code className="min-w-0 flex-1 text-sm break-all">
                    {secret}
                  </code>
                  <Button
                    aria-label={t("Copy token")}
                    onClick={() =>
                      void navigator.clipboard.writeText(secret).then(
                        () => setCopied(true),
                        () =>
                          toast.add({
                            title: t(
                              "Copying failed. Select the text and copy it manually."
                            ),
                            type: "destructive",
                          })
                      )
                    }
                    size="icon-sm"
                    variant="ghost"
                  >
                    {copied ? (
                      <Check aria-hidden="true" />
                    ) : (
                      <Copy aria-hidden="true" />
                    )}
                  </Button>
                </div>
              </Dialog.Body>
              <Dialog.Footer>
                <Button onClick={() => closeAddDialog(false)}>
                  {t("Done")}
                </Button>
              </Dialog.Footer>
            </>
          ) : (
            <form
              className="contents"
              onSubmit={(event) => void addDevice(event)}
            >
              <Dialog.Header>
                <Dialog.Title>{t("Add voice device")}</Dialog.Title>
                <Dialog.Description>
                  {t(
                    withToken
                      ? "For devices that cannot show a code. You get a token to enter on the device."
                      : "The device shows a code when it is ready to be connected. Only enter codes from a device in front of you."
                  )}
                </Dialog.Description>
              </Dialog.Header>
              <Dialog.Body className="flex flex-col gap-4">
                {!withToken && (
                  <label className="flex flex-col gap-1.5 text-sm font-medium">
                    {t("Code on the device")}
                    <Input
                      autoCapitalize="characters"
                      autoComplete="off"
                      autoFocus
                      className="font-mono tracking-widest uppercase"
                      maxLength={12}
                      onChange={(event) => setCode(event.target.value)}
                      placeholder="ABCD-2345"
                      value={code}
                    />
                  </label>
                )}
                <label className="flex flex-col gap-1.5 text-sm font-medium">
                  {t("Name")}
                  <Input
                    maxLength={80}
                    onChange={(event) => setName(event.target.value)}
                    placeholder={t("For example Kitchen")}
                    value={name}
                  />
                </label>
                <Button
                  className="-ml-2 self-start"
                  onClick={() => setWithToken((value) => !value)}
                  size="sm"
                  type="button"
                  variant="ghost"
                >
                  {t(withToken ? "Use a code instead" : "Use a token instead")}
                </Button>
              </Dialog.Body>
              <Dialog.Footer>
                <Button
                  disabled={busy}
                  onClick={() => closeAddDialog(false)}
                  type="button"
                  variant="outline"
                >
                  {t("Cancel")}
                </Button>
                <Button
                  disabled={
                    busy || !name.trim() || (!withToken && !code.trim())
                  }
                  type="submit"
                >
                  {t(withToken ? "Create token" : "Connect")}
                </Button>
              </Dialog.Footer>
            </form>
          )}
        </Dialog.Content>
      </Dialog>

      <Dialog
        onOpenChange={(open) => {
          if (!open && !busy) setEditing(null)
        }}
        open={Boolean(editing)}
      >
        <Dialog.Content>
          {editing && (
            <form
              className="contents"
              onSubmit={(event) => void saveDevice(event)}
            >
              <Dialog.Header>
                <Dialog.Title>{t("Voice device settings")}</Dialog.Title>
                <Dialog.Description>
                  {t(
                    "Changes apply from the next time you talk to the device."
                  )}
                </Dialog.Description>
              </Dialog.Header>
              <Dialog.Body className="flex flex-col gap-4">
                <label className="flex flex-col gap-1.5 text-sm font-medium">
                  {t("Name")}
                  <Input
                    maxLength={80}
                    onChange={(event) =>
                      setEditing({ ...editing, name: event.target.value })
                    }
                    value={editing.name}
                  />
                </label>
                {endpointFields.map((field) => {
                  const items = [
                    { value: AUTOMATIC, label: t("Automatic") },
                    ...endpoints.filter(field.suits).map((endpoint) => ({
                      value: endpoint.id,
                      label: endpoint.name,
                    })),
                  ]
                  return (
                    <div
                      className="flex flex-col gap-1.5 text-sm font-medium"
                      key={field.key}
                    >
                      {t(field.label)}
                      <Select
                        items={items}
                        onValueChange={(value) =>
                          setEditing({
                            ...editing,
                            [field.key]: value === AUTOMATIC ? null : value,
                          })
                        }
                        value={editing[field.key] ?? AUTOMATIC}
                      >
                        <Select.Trigger aria-label={t(field.label)}>
                          <Select.Value />
                        </Select.Trigger>
                        <Select.Content>
                          {items.map((item) => (
                            <Select.Item key={item.value} value={item.value}>
                              {item.label}
                            </Select.Item>
                          ))}
                        </Select.Content>
                      </Select>
                    </div>
                  )
                })}
                <div className="grid gap-4 sm:grid-cols-2">
                  <label className="flex flex-col gap-1.5 text-sm font-medium">
                    {t("Speaking voice")}
                    <Input
                      maxLength={100}
                      onChange={(event) =>
                        setEditing({ ...editing, voice: event.target.value })
                      }
                      placeholder="alloy"
                      value={editing.voice}
                    />
                  </label>
                  <div className="flex flex-col gap-1.5 text-sm font-medium">
                    {t("Spoken language")}
                    <Select
                      items={languageItemsFor(editing.language).map((item) => ({
                        value: item.value,
                        label: t(item.label),
                      }))}
                      onValueChange={(value) =>
                        setEditing({ ...editing, language: value ?? "auto" })
                      }
                      value={editing.language}
                    >
                      <Select.Trigger aria-label={t("Spoken language")}>
                        <Select.Value />
                      </Select.Trigger>
                      <Select.Content>
                        {languageItemsFor(editing.language).map((item) => (
                          <Select.Item key={item.value} value={item.value}>
                            {t(item.label)}
                          </Select.Item>
                        ))}
                      </Select.Content>
                    </Select>
                  </div>
                </div>
                <label className="flex flex-col gap-1.5 text-sm font-medium">
                  {t("Instructions")}
                  <Textarea
                    maxLength={2000}
                    onChange={(event) =>
                      setEditing({
                        ...editing,
                        instructions: event.target.value,
                      })
                    }
                    placeholder={t("For example: We live in Hamburg.")}
                    rows={3}
                    value={editing.instructions}
                  />
                </label>
                {(
                  [
                    [
                      "verifyWakeWord",
                      "Check the wake word twice",
                      "JustAI listens to the wake word again and ignores conversations that only sounded like it.",
                    ],
                    [
                      "followUp",
                      "Keep listening after an answer",
                      "Ask a follow-up question without saying the wake word again.",
                    ],
                    [
                      "speakReminders",
                      "Speak reminders",
                      "The device announces your reminders when they are due, until somebody confirms them.",
                    ],
                  ] as const
                ).map(([key, label, description]) => (
                  <div className="flex items-start gap-3" key={key}>
                    <Switch
                      aria-label={t(label)}
                      checked={editing[key]}
                      onCheckedChange={(checked) =>
                        setEditing({ ...editing, [key]: checked })
                      }
                    />
                    <div>
                      <p className="text-sm font-medium">{t(label)}</p>
                      <p className="text-xs text-muted-foreground">
                        {t(description)}
                      </p>
                    </div>
                  </div>
                ))}
              </Dialog.Body>
              <Dialog.Footer>
                <Button
                  disabled={busy}
                  onClick={() => setEditing(null)}
                  type="button"
                  variant="outline"
                >
                  {t("Cancel")}
                </Button>
                <Button disabled={busy || !editing.name.trim()} type="submit">
                  {t("Save")}
                </Button>
              </Dialog.Footer>
            </form>
          )}
        </Dialog.Content>
      </Dialog>

      <ConfirmActionDialog
        confirmLabel={t("Remove")}
        description={t(
          "“{value0}” can no longer talk to JustAI until you add it again. Its chats are kept.",
          { value0: removing?.name ?? "" }
        )}
        destructive
        onConfirm={() => {
          if (removing) void removeDevice(removing)
        }}
        onOpenChange={(open) => {
          if (!open && !busy) setRemoving(null)
        }}
        open={Boolean(removing)}
        pending={busy}
        title={t("Remove voice device?")}
      />

      <ConfirmActionDialog
        confirmLabel={t("Delete")}
        description={t(
          "Your voice devices no longer recognise {value0}. The voice can be learnt again at any time.",
          { value0: forgetting?.name ?? "" }
        )}
        destructive
        onConfirm={() => {
          if (forgetting) void forgetVoice(forgetting)
        }}
        onOpenChange={(open) => {
          if (!open && !busy) setForgetting(null)
        }}
        open={Boolean(forgetting)}
        pending={busy}
        title={t("Delete voice?")}
      />
    </>
  )
}
