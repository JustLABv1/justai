"use client"

import { Tabs } from "./panelui/tabs"
import { VoiceWaveform } from "./voice-waveform"
import { SpeakerHistory } from "./speaker-history"
import { type CSSProperties, useEffect, useRef, useState } from "react"
import Link from "next/link"
import {
  AudioLines,
  FileText,
  Mic,
  Square,
  Upload,
  ChevronRight,
  ChevronLeft,
  UserRound,
  Pencil,
  ArrowUpRight,
  Settings2,
  Trash2,
  History,
} from "lucide-react"
import { useTranslations } from "./locale-provider"
import { Button } from "./panelui/button"
import { Input } from "./panelui/input"
import { Card } from "./panelui/card"
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogHeader,
  DialogDescription,
} from "./panelui/dialog"
import { AlertDialog } from "./panelui/alert-dialog"
import { Soundwave } from "./panelui/soundwave"
import { VoiceSelect } from "./voice-select"
import { toast } from "./ui/toast"
import { api } from "@/lib/api"
import type { Endpoint } from "@/lib/types"

type Details = Partial<
  Record<
    | "first"
    | "last"
    | "role"
    | "organization"
    | "tags"
    | "aliases"
    | "notes"
    | "photo",
    string
  >
>
export type Profile = {
  id: string
  name: string
  details: Details
  demo: boolean
  /** Playable sample ids, newest first. */
  clips: string[]
  /** Count of the caller's own linked transcripts. */
  links: number
  created: string
}
type Detail = {
  id: string
  profile: Profile
  links: { id: string; title: string; video: boolean }[]
  samples: Sample[]
}
export type Sample = {
  id: string
  profileId: string | null
  source: string
  date: string
  quality: string
  seconds: number
  recognized: boolean
  audio: boolean
}
/** One loaded stretch of a library; profiles with audio come first. */
export type Directory = {
  profiles: Profile[]
  total: number
  withAudio: number
  pending: Sample[]
  manage: boolean
}
const base = "/api/v1/speaker-profiles"
function useText() {
  const { locale } = useTranslations()
  return (de: string, en: string) => (locale.startsWith("de") ? de : en)
}
function notice(title: string, fail = false) {
  toast.add({
    title,
    type: fail ? "destructive" : "success",
    timeout: fail ? 9000 : 4500,
  })
}

export function accent(person?: Profile) {
  const hash = Array.from(person?.id ?? "").reduce(
    (n, c) => (n * 31 + c.charCodeAt(0)) >>> 0,
    0
  )
  return { "--voice": "var(--chart-" + ((hash % 5) + 1) + ")" } as CSSProperties
}

function VoiceCard({
  profile,
  clips,
  scope,
  open,
}: {
  profile: Profile
  clips: string[]
  scope: string
  open: () => void
}) {
  const l = useText()
  const [index, setIndex] = useState(0)
  const current = index % clips.length
  const clip = clips[current]
  return (
    <Card style={accent(profile)} className="min-w-0 overflow-hidden">
      <div className="flex items-center gap-2 px-5 pt-5">
        <Identity person={profile} open={open} />
        {clips.length > 1 && (
          <div className="flex shrink-0 items-center gap-1">
            <Button
              size="sm"
              variant="ghost"
              aria-label={l("Vorherige Probe", "Previous sample")}
              onClick={() =>
                setIndex((current + clips.length - 1) % clips.length)
              }
            >
              <ChevronLeft />
            </Button>
            <span className="text-xs text-muted-foreground tabular-nums">
              {current + 1} / {clips.length}
            </span>
            <Button
              size="sm"
              variant="ghost"
              aria-label={l("Nächste Probe", "Next sample")}
              onClick={() => setIndex((current + 1) % clips.length)}
            >
              <ChevronRight />
            </Button>
          </div>
        )}
      </div>
      <div className="p-5">
        <VoiceWaveform
          key={clip}
          id={clip}
          scope={scope}
          label={profile.name + " · " + (current + 1)}
        />
      </div>
    </Card>
  )
}

function Identity({ person, open }: { person: Profile; open: () => void }) {
  return (
    <Button
      variant="ghost"
      type="button"
      onClick={open}
      className="group static flex h-auto min-w-0 flex-1 items-center justify-start gap-3 rounded-lg p-0 text-left hover:not-disabled:bg-transparent focus-visible:ring-2"
    >
      <Face person={person} />
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2">
          <span className="truncate text-sm font-semibold group-hover:text-primary">
            {person.name}
          </span>
          {person.demo && (
            <span className="shrink-0 rounded-md bg-foreground/5 px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
              Demo
            </span>
          )}
        </span>
        <span className="mt-0.5 block truncate text-xs text-muted-foreground">
          {[person.details.role, person.details.organization]
            .filter(Boolean)
            .join(" · ") || person.details.tags}
        </span>
      </span>
    </Button>
  )
}

function AddSample({
  visible,
  profile,
  scope,
  endpoints,
  minimum,
  refresh,
}: {
  visible: boolean
  profile: string
  scope: string
  endpoints: Endpoint[]
  minimum: number
  refresh: () => void
}) {
  const l = useText()
  const choices = endpoints.filter(
    (e) => e.enabled && e.providerType === "pyannote"
  )
  const [chosen, setEndpoint] = useState("")
  const endpoint =
    choices.find((e) => e.id === chosen)?.id ?? choices[0]?.id ?? ""
  const [streamSource, setStreamSource] = useState<MediaStream | null>(null)
  const recording = !!streamSource
  const audioFile = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [file, setFile] = useState<File>()
  const [take, setTake] = useState(0)
  const recorder = useRef<MediaRecorder | null>(null)
  const active = useRef(false)
  const visibleRef = useRef(visible)
  useEffect(() => {
    visibleRef.current = visible
    const r = recorder.current
    if (!visible && r?.state === "recording") r.stop()
  }, [visible])
  useEffect(() => {
    active.current = true
    return () => {
      active.current = false
      const r = recorder.current
      if (r) {
        r.onstop = null
        r.stream.getTracks().forEach((t) => t.stop())
      }
    }
  }, [])
  async function record() {
    if (recording) {
      recorder.current?.stop()
      return
    }
    let stream: MediaStream | undefined
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      if (!active.current || !visibleRef.current) {
        stream.getTracks().forEach((t) => t.stop())
        return
      }
      const r = new MediaRecorder(stream)
      const chunks: Blob[] = []
      recorder.current = r
      r.ondataavailable = (e) => chunks.push(e.data)
      r.onstop = () => {
        r.stream.getTracks().forEach((t) => t.stop())
        setStreamSource(null)
        setTake((n) => n + 1)
        setFile(new File(chunks, "sample", { type: r.mimeType }))
      }
      r.start()
      setStreamSource(stream)
    } catch {
      stream?.getTracks().forEach((t) => t.stop())
      notice(l("Mikrofon nicht verfügbar", "Microphone unavailable"), true)
    }
  }
  async function upload() {
    if (!file || !endpoint) return
    const form = new FormData()
    form.append("endpointId", endpoint)
    form.append("audio", file)
    setBusy(true)
    try {
      await api.upload(base + "/" + profile + "/samples?scope=" + scope, form)
      setFile(undefined)
      refresh()
      notice(l("Stimmprobe gespeichert", "Voice sample saved"))
    } catch (e) {
      notice(
        e instanceof Error
          ? e.message
          : l("Upload fehlgeschlagen", "Upload failed"),
        true
      )
    } finally {
      setBusy(false)
    }
  }
  if (!choices.length)
    return (
      <p className="text-sm text-muted-foreground">
        {l(
          "Für neue Proben ist ein aktiver Pyannote-Endpunkt erforderlich.",
          "New samples require an active Pyannote endpoint."
        )}
      </p>
    )
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3">
        <Button
          type="button"
          disabled={busy || recording}
          onClick={() => audioFile.current?.click()}
          variant="ghost"
          className="flex min-h-28 cursor-pointer flex-col items-center justify-center gap-2 rounded-xl bg-muted/60 p-3 text-center font-medium whitespace-normal transition-colors focus-within:ring-2 hover:bg-muted has-disabled:pointer-events-none has-disabled:opacity-50"
        >
          <span className="grid size-10 place-items-center rounded-full bg-background text-[color:var(--voice)] shadow-xs">
            <Upload className="size-5" />
          </span>
          {l("Datei hochladen", "Upload file")}
        </Button>
        <input
          ref={audioFile}
          hidden
          type="file"
          className="sr-only"
          accept="audio/*"
          disabled={busy || recording}
          onChange={(e) => {
            setTake((n) => n + 1)
            setFile(e.target.files?.[0])
            e.target.value = ""
          }}
        />

        <Button
          variant="ghost"
          type="button"
          className="flex min-h-28 flex-col items-center justify-center gap-2 rounded-xl bg-muted/60 p-3 font-medium transition-colors hover:bg-muted focus-visible:ring-2 disabled:opacity-50"
          disabled={busy}
          onClick={() => void record()}
        >
          <span className="grid size-10 place-items-center rounded-full bg-[var(--voice)] text-white shadow-xs">
            {recording ? (
              <Square
                className="size-4 motion-safe:animate-pulse"
                fill="currentColor"
              />
            ) : (
              <Mic className="size-5" />
            )}
          </span>
          {recording
            ? l("Aufnahme stoppen", "Stop recording")
            : l("Stimme aufnehmen", "Record voice")}
        </Button>
      </div>
      {streamSource && (
        <Soundwave
          variant="bars"
          mode="scrolling"
          centered
          height={42}
          state="listening"
          source={streamSource}
          label={l("Mikrofonpegel", "Microphone level")}
          className="w-full text-[color:var(--voice)]"
        />
      )}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
        <span>
          {l("Eine Stimme", "One voice")} · {l("mind.", "min.")} {minimum} s ·
          max. 25 MB
        </span>
        <label className="flex min-w-0 items-center gap-1">
          {l("Analyse über", "Analyze via")}
          {choices.length === 1 ? (
            <strong className="truncate font-medium text-foreground">
              {choices[0].name}
            </strong>
          ) : (
            <VoiceSelect
              label="Pyannote"
              items={choices.map((e) => ({ label: e.name, value: e.id }))}
              value={endpoint}
              onChange={setEndpoint}
            />
          )}
        </label>
      </div>
      {file && !recording && (
        <>
          {file.size <= 25 * 1024 * 1024 && (
            <VoiceWaveform
              key={take}
              id={profile}
              scope={scope}
              label={file.name}
              file={file}
            />
          )}
          <p className="text-xs text-muted-foreground">
            {l(
              "Zur Analyse wird die Aufnahme an den gewählten Endpunkt gesendet.",
              "Audio will be sent to the selected endpoint for analysis."
            )}
          </p>
          <Button
            disabled={busy || file.size > 25 * 1024 * 1024 || !endpoint}
            onClick={() => void upload()}
          >
            {busy
              ? l("Wird analysiert…", "Analyzing…")
              : file.size > 25 * 1024 * 1024
                ? l("Datei zu groß", "File too large")
                : l("Analysieren und speichern", "Analyze and save")}
          </Button>
        </>
      )}
    </div>
  )
}

async function photo(file: File) {
  const image = await createImageBitmap(file)
  const canvas = document.createElement("canvas")
  canvas.width = canvas.height = 192
  const side = Math.min(image.width, image.height)
  canvas
    .getContext("2d")!
    .drawImage(
      image,
      (image.width - side) / 2,
      (image.height - side) / 2,
      side,
      side,
      0,
      0,
      192,
      192
    )
  image.close()
  return canvas.toDataURL("image/jpeg", 0.85)
}
export function Face({
  person,
  large = false,
}: {
  person: Profile
  large?: boolean
}) {
  const initials = person.name
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0])
    .join("")
  return (
    <span
      aria-hidden
      className={`flex shrink-0 items-center justify-center rounded-full bg-cover font-semibold ${large ? "size-16 text-xl" : "size-11 text-sm"}`}
      style={{
        ...accent(person),
        backgroundColor: "color-mix(in srgb,var(--voice) 14%,transparent)",
        color: "color-mix(in srgb,var(--voice) 65%,var(--foreground))",
        backgroundImage: person.details.photo
          ? "url(" + person.details.photo + ")"
          : undefined,
      }}
    >
      {!person.details.photo && (initials || <UserRound />)}
    </span>
  )
}
const blank: Profile = {
  id: "",
  name: "",
  demo: false,
  details: {},
  clips: [],
  links: 0,
  created: "",
}
export function ProfilePanel({
  data,
  scope,
  items,
  endpoints,
  minimum,
  storage,
  query,
  creating,
  initialProfile,
  closeCreate,
  refresh,
  remove,
}: {
  data: Directory
  scope: string
  items: string[]
  endpoints: Endpoint[]
  minimum: number
  storage: boolean
  query: string
  creating: boolean
  initialProfile?: string
  closeCreate: () => void
  refresh: () => void
  remove: (id: string) => Promise<void>
}) {
  const l = useText()
  const { t, locale } = useTranslations()
  const [selected, select] = useState(initialProfile ?? "")
  const [tab, setTab] = useState("audio")
  const [draft, setDraft] = useState<Profile>()
  const [busy, setBusy] = useState(false)
  const photoFile = useRef<HTMLInputElement>(null)
  const [confirm, ask] = useState<{
    title: string
    description: string
    run: () => Promise<void>
    danger: boolean
  }>()
  const [target, setTarget] = useState("")
  const listed = data.profiles.find((p) => p.id === selected)
  const edit = draft ?? (creating ? blank : undefined)
  const [detail, setDetail] = useState<Detail>()
  const [detailRevision, reloadDetail] = useState(0)
  const [names, setNames] =
    useState<{ id: string; name: string; demo: boolean }[]>()
  // The list carries only counts; the dialog fetches what it shows.
  useEffect(() => {
    if (!selected) return
    let active = true
    api
      .get<Omit<Detail, "id">>(base + "/" + selected + "?scope=" + scope)
      .then((value) => {
        if (active) setDetail({ ...value, id: selected })
      })
      .catch(() => {
        if (active)
          notice(l("Profil nicht verfügbar", "Profile unavailable"), true)
      })
    return () => {
      active = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected, scope, detailRevision])
  useEffect(() => {
    if (tab !== "profile" || !selected || !data.manage || names) return
    let active = true
    api
      .get<typeof names>(base + "?scope=" + scope)
      .then((value) => {
        if (active) setNames(value)
      })
      .catch(() => undefined)
    return () => {
      active = false
    }
  }, [tab, selected, scope, data.manage, names])
  const loaded = detail?.id === selected ? detail : undefined
  // A profile opened by link may not be on a loaded page yet.
  const person = listed ?? loaded?.profile
  const samples = loaded?.samples ?? []
  const pending = data.pending
  const voices = data.profiles.filter((p) => p.clips.length > 0)
  const others = data.profiles.filter((p) => p.clips.length === 0)
  function close() {
    setTab("audio")
    setDetail(undefined)
    setNames(undefined)
    select("")
    setDraft(undefined)
    closeCreate()
    setTarget("")
  }
  async function change(body?: object) {
    setBusy(true)
    try {
      const url = base + (selected ? "/" + selected : "") + "?scope=" + scope
      if (!body) await api.delete(url)
      else if (selected) await api.patch(url, body)
      else await api.post(url, body)
      close()
      refresh()
      notice(body ? t("Saved") : l("Profil gelöscht", "Profile deleted"))
    } catch {
      notice(
        l(
          "Änderung fehlgeschlagen. Prüfe Namen und Berechtigungen.",
          "Change failed. Check the name and permissions."
        ),
        true
      )
    } finally {
      setBusy(false)
    }
  }
  function sampleRow(s: Sample) {
    return (
      <div
        style={accent(person)}
        className="my-2 flex flex-wrap items-center gap-2 rounded-xl bg-muted/50 p-4"
        key={s.id}
      >
        <div className="min-w-36 flex-1">
          <p className="text-sm font-medium">
            {s.source || new Date(s.date).toLocaleDateString(locale)} ·{" "}
            {Math.round(s.seconds)} s
          </p>
          <p className="text-xs text-muted-foreground">
            {s.quality === "demo"
              ? l("Synthetische Hörprobe", "Synthetic audio")
              : s.quality === "good"
                ? l("Gute Hörprobe", "Good preview")
                : s.quality === "short"
                  ? l("Kurze Hörprobe", "Short preview")
                  : l("Keine Qualitätsdaten", "Quality unavailable")}
          </p>
        </div>
        {s.audio && (
          <div className="order-last w-full">
            <VoiceWaveform
              id={s.id}
              scope={scope}
              label={s.source || person?.name || l("Hörprobe", "Sample")}
            />
          </div>
        )}
        {data.manage && (
          <Button
            size="sm"
            variant="ghost"
            onClick={() =>
              ask({
                title: t("Delete"),
                description: t("Permanently delete this voiceprint?"),
                danger: true,
                run: async () => {
                  await remove(s.id)
                  reloadDetail((n) => n + 1)
                },
              })
            }
          >
            {t("Delete")}
          </Button>
        )}
      </div>
    )
  }
  return (
    <>
      {data.profiles.length > 0 && (
        <div className="flex flex-col gap-6" data-justy="speaker-open">
          {voices.length > 0 && (
            <section className="space-y-3">
              <h2 className="flex items-center gap-2 text-sm font-semibold">
                <AudioLines className="size-4 text-primary" />
                {l("Mit Hörproben", "With audio")}
                <span className="font-normal text-muted-foreground">
                  {data.withAudio}
                </span>
              </h2>
              <div className="grid gap-4 @min-[760px]:grid-cols-2">
                {voices.map((p) => (
                  <VoiceCard
                    key={p.id}
                    profile={p}
                    clips={p.clips}
                    scope={scope}
                    open={() => select(p.id)}
                  />
                ))}
              </div>
            </section>
          )}
          {others.length > 0 && (
            <section className="space-y-3">
              <h2 className="flex items-center gap-2 text-sm font-semibold">
                <UserRound className="size-4 text-muted-foreground" />
                {l("Ohne Hörprobe", "Without audio")}
                <span className="font-normal text-muted-foreground">
                  {data.total - data.withAudio}
                </span>
              </h2>
              <div className="grid gap-3 @min-[680px]:grid-cols-2 @min-[1080px]:grid-cols-3">
                {others.map((p) => (
                  <Card
                    key={p.id}
                    className="relative min-w-0 transition-colors hover:bg-muted/70"
                  >
                    <div className="flex items-center gap-2 p-4 [&_button]:after:absolute [&_button]:after:inset-0">
                      <Identity person={p} open={() => select(p.id)} />
                      {p.links > 0 && (
                        <span
                          title={l("Transkripte", "Transcripts")}
                          className="flex items-center gap-1.5 text-xs text-muted-foreground tabular-nums"
                        >
                          <FileText className="size-3.5" />
                          {p.links}
                        </span>
                      )}
                      <ChevronRight className="size-3.5 text-muted-foreground" />
                    </div>
                  </Card>
                ))}
              </div>
            </section>
          )}
        </div>
      )}
      {!!pending.length && !query && (
        <details>
          <summary className="cursor-pointer text-sm">
            {l("Noch nicht zugeordnet", "Unassigned")} ({pending.length})
          </summary>
          <p className="text-sm text-muted-foreground">
            {l(
              "Vergib im Quelltranskript einen Namen und bestätige die Probe.",
              "Name and confirm a sample in its source transcript."
            )}
          </p>
          {pending.map(sampleRow)}
        </details>
      )}
      <Dialog
        open={Boolean(person || edit)}
        onOpenChange={(open) => {
          if (!open && !busy) close()
        }}
      >
        <DialogContent
          variant="plain"
          size="lg"
          blur
          style={accent(person ?? edit)}
          className={edit ? "sm:max-w-xl" : "sm:max-w-2xl"}
        >
          {edit ? (
            <DialogHeader>
              <DialogTitle className="text-lg font-semibold">
                {selected
                  ? l("Profil bearbeiten", "Edit profile")
                  : l("Sprecher anlegen", "New speaker")}
              </DialogTitle>
              <DialogDescription>{t("Speaker library")}</DialogDescription>
            </DialogHeader>
          ) : (
            person && (
              <DialogHeader className="flex-row items-center gap-4 px-5 py-6 pr-12 sm:px-6 sm:pr-14">
                <Face person={person} large />
                <div className="min-w-0 flex-1">
                  <DialogTitle className="text-lg leading-tight font-semibold break-words sm:text-xl">
                    {person.name}
                  </DialogTitle>
                  <DialogDescription className="mt-1 text-sm">
                    {person.demo
                      ? l(
                          "Synthetische Demo · Kein Stimmabgleich",
                          "Synthetic demo · Matching disabled"
                        )
                      : [person.details.role, person.details.organization]
                          .filter(Boolean)
                          .join(" · ") || t("Speaker library")}
                  </DialogDescription>
                </div>
                {data.manage && (
                  <Button
                    size="sm"
                    variant="secondary"
                    aria-label={t("Edit")}
                    onClick={() => setDraft(person)}
                  >
                    <Pencil />
                    <span className="hidden sm:inline">{t("Edit")}</span>
                  </Button>
                )}
              </DialogHeader>
            )
          )}
          {edit ? (
            <>
              <Dialog.Body>
                <div className="flex items-center gap-3">
                  <Face person={edit} />
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => photoFile.current?.click()}
                  >
                    {l("Profilbild wählen", "Choose photo")}
                  </Button>
                  <input
                    ref={photoFile}
                    hidden
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="sr-only"
                    onChange={async (e) => {
                      const f = e.target.files?.[0]
                      if (!f) return
                      try {
                        const url = await photo(f)
                        setDraft({
                          ...edit,
                          details: { ...edit.details, photo: url },
                        })
                      } catch {
                        notice(l("Bild ungültig", "Invalid image"), true)
                      }
                    }}
                  />
                  {edit.details.photo && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() =>
                        setDraft({
                          ...edit,
                          details: { ...edit.details, photo: "" },
                        })
                      }
                    >
                      {t("Delete")}
                    </Button>
                  )}
                </div>
                <label>
                  {l("Anzeigename", "Display name")}
                  <Input
                    data-justy="speaker-name"
                    value={edit.name}
                    onChange={(e) =>
                      setDraft({ ...edit, name: e.target.value })
                    }
                  />
                </label>
                <div className="grid gap-3 sm:grid-cols-2">
                  {(
                    [
                      ["first", l("Vorname", "First name")],
                      ["last", l("Nachname", "Last name")],
                      [
                        "organization",
                        l("Organisation / Partei", "Organization / party"),
                      ],
                      ["role", l("Funktion", "Role")],
                      ["aliases", l("Alternative Namen", "Aliases")],
                      ["tags", "Tags"],
                      ["notes", l("Notizen", "Notes")],
                    ] as const
                  ).map(([key, label]) => (
                    <label
                      key={key}
                      className={key === "notes" ? "sm:col-span-2" : ""}
                    >
                      {label}
                      <Input
                        value={edit.details[key] ?? ""}
                        onChange={(e) =>
                          setDraft({
                            ...edit,
                            details: { ...edit.details, [key]: e.target.value },
                          })
                        }
                      />
                    </label>
                  ))}
                </div>
              </Dialog.Body>
              <Dialog.Footer>
                <Button
                  variant="ghost"
                  onClick={() => {
                    setDraft(undefined)
                    closeCreate()
                  }}
                >
                  {t("Cancel")}
                </Button>
                <Button
                  data-justy="speaker-save"
                  disabled={busy || !edit.name.trim()}
                  onClick={() =>
                    void change({ name: edit.name, details: edit.details })
                  }
                >
                  {t("Save")}
                </Button>
              </Dialog.Footer>
            </>
          ) : (
            person && (
              <Tabs
                key={person.id}
                value={tab}
                onValueChange={(value) => {
                  if (typeof value !== "string") return
                  document
                    .querySelectorAll<HTMLAudioElement>(
                      '[role="dialog"] audio[data-voice-preview]'
                    )
                    .forEach((node) => node.pause())
                  setTab(value)
                }}
                variant="underline"
                className="min-h-0 min-w-0 gap-0"
              >
                <Tabs.List className="px-5 sm:px-6">
                  <Tabs.Trigger value="audio">
                    <AudioLines />
                    {l("Hörproben", "Audio")}
                    <Tabs.Badge>
                      {loaded ? samples.length : person.clips.length}
                    </Tabs.Badge>
                  </Tabs.Trigger>
                  <Tabs.Trigger value="links">
                    <FileText />
                    {l("Transkripte", "Transcripts")}
                    <Tabs.Badge>{person.links}</Tabs.Badge>
                  </Tabs.Trigger>
                  <Tabs.Trigger value="history">
                    <History />
                    {l("Historie", "History")}
                  </Tabs.Trigger>
                  <Tabs.Trigger value="profile">
                    <Settings2 />
                    {l("Profil", "Profile")}
                  </Tabs.Trigger>
                </Tabs.List>
                <Tabs.Content
                  keepMounted
                  value="audio"
                  className="max-h-[min(52dvh,30rem)] space-y-4 overflow-y-auto p-5 sm:p-6"
                >
                  {!loaded ? (
                    <p role="status" className="text-sm text-muted-foreground">
                      {t("Loading…")}
                    </p>
                  ) : samples.length > 0 ? (
                    <div>{samples.map(sampleRow)}</div>
                  ) : (
                    <div>
                      <h3 className="font-medium">
                        {l("Noch keine Hörprobe", "No audio samples yet")}
                      </h3>
                      {data.manage && storage && !person.demo && (
                        <p className="mt-1 text-sm text-muted-foreground">
                          {l(
                            "Füge eine klare Aufnahme hinzu, damit JustAI die Stimme wiedererkennen kann.",
                            "Add a clear recording so JustAI can recognize this voice."
                          )}
                        </p>
                      )}
                    </div>
                  )}
                  {data.manage && storage && !person.demo && (
                    <div data-justy="speaker-sample">
                      <AddSample
                        visible={tab === "audio"}
                        profile={selected}
                        scope={scope}
                        minimum={minimum}
                        endpoints={endpoints}
                        refresh={() => {
                          refresh()
                          reloadDetail((n) => n + 1)
                        }}
                      />
                    </div>
                  )}
                </Tabs.Content>
                <Tabs.Content
                  value="history"
                  className="max-h-[min(52dvh,30rem)] overflow-y-auto p-5 sm:p-6"
                >
                  {!person.demo ? (
                    <SpeakerHistory profileId={person.id} scope={scope} />
                  ) : (
                    <p className="text-sm text-muted-foreground">
                      {l(
                        "Beispielprofile haben keine Historie.",
                        "Example profiles have no history."
                      )}
                    </p>
                  )}
                </Tabs.Content>
                <Tabs.Content
                  value="links"
                  className="max-h-[min(52dvh,30rem)] overflow-y-auto p-3 sm:p-4"
                >
                  {!loaded && (
                    <p role="status" className="p-3 text-muted-foreground">
                      {t("Loading…")}
                    </p>
                  )}
                  {loaded && !loaded.links.length && (
                    <p className="p-3 text-muted-foreground">
                      {l(
                        "Keine verknüpften Transkripte",
                        "No linked transcripts"
                      )}
                    </p>
                  )}
                  {loaded?.links.map((link) => (
                    <Link
                      className="group flex items-center gap-3 rounded-xl px-3 py-3 transition-colors hover:bg-muted focus-visible:ring-2"
                      key={link.id}
                      href={
                        (link.video
                          ? "/video-transcription/"
                          : "/live-transcription/") + link.id
                      }
                    >
                      <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-muted text-muted-foreground">
                        <FileText className="size-4" />
                      </span>
                      <span className="min-w-0 flex-1 text-sm leading-snug break-words">
                        {link.title}
                      </span>
                      <ArrowUpRight className="size-4 shrink-0 text-muted-foreground group-hover:text-primary" />
                    </Link>
                  ))}
                </Tabs.Content>
                <Tabs.Content
                  value="profile"
                  className="max-h-[min(52dvh,30rem)] space-y-5 overflow-y-auto p-5 sm:p-6"
                >
                  <dl className="grid gap-3 text-sm">
                    {[
                      [
                        l("Name", "Name"),
                        [person.details.first, person.details.last]
                          .filter(Boolean)
                          .join(" ") || person.name,
                      ],
                      [l("Weitere Namen", "Aliases"), person.details.aliases],
                      ["Tags", person.details.tags],
                      [l("Notizen", "Notes"), person.details.notes],
                      [
                        l("Stimmabgleich", "Voice matching"),
                        person.demo
                          ? l("Deaktiviert", "Disabled")
                          : String(samples.filter((s) => s.recognized).length) +
                            " " +
                            l("verwendbare Proben", "eligible samples"),
                      ],
                    ].map(
                      ([label, value]) =>
                        value && (
                          <div
                            key={label}
                            className="grid gap-1 sm:grid-cols-[9rem_1fr]"
                          >
                            <dt className="text-muted-foreground">{label}</dt>
                            <dd className="min-w-0 break-words">{value}</dd>
                          </div>
                        )
                    )}
                  </dl>
                  {data.manage && (
                    <div className="border-t pt-4">
                      <h3 className="font-medium">
                        {l("Profil verwalten", "Manage profile")}
                      </h3>
                      <div className="mt-3 flex flex-wrap gap-2">
                        {!person.demo &&
                          items
                            .filter((s) => s !== scope)
                            .map((s) => (
                              <Button
                                variant="secondary"
                                key={s}
                                onClick={() =>
                                  ask({
                                    title: l("Verschieben", "Move"),
                                    description: l(
                                      "Profil samt Notizen und Proben verschieben? In gemeinsamen Bibliotheken werden sie für alle Mitglieder sichtbar.",
                                      "Move profile including notes and samples? Shared libraries make them visible to all members."
                                    ),
                                    danger: false,
                                    run: () => change({ destination: s }),
                                  })
                                }
                              >
                                {l("Verschieben", "Move")} ·{" "}
                                {s === "personal"
                                  ? t("Personal")
                                  : s === "workspace"
                                    ? "Workspace"
                                    : "Bundestag"}
                              </Button>
                            ))}
                        <Button
                          variant="ghost"
                          className="order-last text-destructive"
                          disabled={busy}
                          onClick={() =>
                            ask({
                              title: t("Delete"),
                              description: l(
                                "Profil und alle Proben endgültig löschen?",
                                "Delete profile and all samples permanently?"
                              ),
                              danger: true,
                              run: () => change(),
                            })
                          }
                        >
                          <Trash2 />
                          {t("Delete")}
                        </Button>
                        <div className="flex w-full flex-wrap gap-2">
                          <VoiceSelect
                            label={l("Zielprofil auswählen", "Choose target")}
                            items={(names ?? [])
                              .filter(
                                (p) =>
                                  p.id !== selected && p.demo === person.demo
                              )
                              .map((p) => ({ value: p.id, label: p.name }))}
                            value={target}
                            onChange={setTarget}
                          />
                          <Button
                            disabled={!target || busy}
                            variant="secondary"
                            onClick={() =>
                              ask({
                                title: l("Zusammenführen", "Merge"),
                                description: l(
                                  "Proben und Transkriptverweise ins Zielprofil übernehmen? Die übrigen Daten des aktuellen Profils werden gelöscht.",
                                  "Move samples and links to the target? Remaining details of this profile will be deleted."
                                ),
                                danger: true,
                                run: () => change({ target }),
                              })
                            }
                          >
                            {l("Zusammenführen", "Merge")}
                          </Button>
                        </div>
                      </div>
                    </div>
                  )}
                </Tabs.Content>
              </Tabs>
            )
          )}
        </DialogContent>
      </Dialog>
      <AlertDialog
        open={!!confirm}
        onOpenChange={(open) => {
          if (!open) ask(undefined)
        }}
      >
        <AlertDialog.Content tone={confirm?.danger ? "destructive" : "neutral"}>
          <AlertDialog.Title>{confirm?.title}</AlertDialog.Title>
          <AlertDialog.Description>
            {confirm?.description}
          </AlertDialog.Description>
          <AlertDialog.Footer>
            <AlertDialog.Cancel>{t("Cancel")}</AlertDialog.Cancel>
            <AlertDialog.Action onClick={() => confirm?.run()}>
              {confirm?.title}
            </AlertDialog.Action>
          </AlertDialog.Footer>
        </AlertDialog.Content>
      </AlertDialog>
    </>
  )
}
