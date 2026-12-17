"use client"

import Link from "next/link"
import { createContext, useContext, useEffect, useState } from "react"
import {
  ArrowUpRight,
  AudioLines,
  BadgeCheck,
  Check,
  Layers,
  Filter,
  Link2,
  Link2Off,
  UserPlus,
} from "lucide-react"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import { Badge } from "@/components/panelui/badge"
import { Button } from "@/components/panelui/button"
import { Spinner } from "@/components/panelui/spinner"
import { useTranslations } from "@/components/locale-provider"
import { toast } from "@/components/ui/toast"
import { Face, type Profile } from "@/components/speaker-profiles"
import { VoiceWaveform } from "@/components/voice-waveform"
import { VoiceSelect } from "@/components/voice-select"
import { scopeLabel, scopes, usePolicy } from "@/components/voice-controls"
import { api } from "@/lib/api"
import type { TranscriptionSpeaker } from "@/lib/types"

type SpeakerProfileRef = NonNullable<TranscriptionSpeaker["profile"]>

/** What the transcript knows about its speakers, for every card in it. */
export type SpeakerCardContextValue = {
  sessionId: string
  readOnly: boolean
  stats: Map<string, { count: number; speakingMs: number }>
  onProfileChange: (speakerId: string, profile?: SpeakerProfileRef) => void
  onSpeakerChange: (
    speakerId: string,
    change: Partial<TranscriptionSpeaker>
  ) => void
  onShowContributions: (speakerId: string) => void
}
export const SpeakerCardContext = createContext<SpeakerCardContextValue | null>(
  null
)

const ROLE = /präsident|minister|kanzler|staatssekretär|president|chancellor/i

/**
 * "Bodo Ramelow (Vizepräsident)" → name and role, "Felix Döring (SPD)" → name
 * and party. The backend matches names the same way.
 */
export function splitSpeakerName(value: string) {
  const match = /^(.*?)\s*\(([^()]*)\)\s*$/.exec(value.trim())
  if (!match || !match[1]) return { name: value.trim(), role: "", party: "" }
  const extra = match[2].trim()
  return ROLE.test(extra)
    ? { name: match[1], role: extra, party: "" }
    : { name: match[1], role: "", party: extra }
}

/**
 * Whether the recognized voice agrees with the speaker's name, which may come
 * from the protocol, a video caption, an announcement or a person: they agree
 * when both point to the same library profile.
 */
export function voiceCheck(
  speaker: TranscriptionSpeaker
): "agrees" | "conflict" | undefined {
  if (!speaker.voice || !speaker.displayName?.trim()) return undefined
  return speaker.profile?.id === speaker.voice.profileId ? "agrees" : "conflict"
}

/** Names compared the way the backend does: without "(Party)", any case. */
export function sameSpeakerName(a: string, b: string) {
  const key = (value: string) => splitSpeakerName(value).name.toLowerCase()
  return key(a) !== "" && key(a) === key(b)
}

/**
 * How the speaker's name stands against every source: the recognized voice
 * and the names from the protocol, captions and announcements. "agrees" needs
 * two signals that agree with the name, "conflict" one that does not.
 */
export function nameCheck(
  speaker: TranscriptionSpeaker
): "agrees" | "conflict" | undefined {
  const name = speaker.displayName?.trim()
  if (!name) return undefined
  const voice = voiceCheck(speaker)
  const sources = speaker.sources ?? []
  if (
    voice === "conflict" ||
    sources.some((s) => !sameSpeakerName(s.name, name))
  )
    return "conflict"
  return sources.length + (voice === "agrees" ? 1 : 0) >= 2
    ? "agrees"
    : undefined
}

function duration(ms: number) {
  const total = Math.round(ms / 1000)
  const minutes = Math.floor(total / 60)
  return minutes ? `${minutes} min ${total % 60} s` : `${total} s`
}

/** A compact mark for speaker lists; the card explains it. */
export function VoiceCheckBadge({
  speaker,
}: {
  speaker: TranscriptionSpeaker
}) {
  const { locale } = useTranslations()
  const l = (de: string, en: string) => (locale.startsWith("de") ? de : en)
  const voice = voiceCheck(speaker)
  const names = nameCheck(speaker)
  if (!voice && !names) return null
  const title = [
    ...(speaker.voice
      ? [
          `${l("Stimme", "Voice")}: ${speaker.voice.name} (${speaker.voice.score.toFixed(2)})`,
        ]
      : []),
    ...(speaker.sources ?? []).map(
      (s) => `${sourceLabel(s.source, l)}: ${s.name}`
    ),
  ].join(" · ")
  const Icon = voice ? AudioLines : Layers
  const conflict = names === "conflict"
  return (
    <Badge
      className="shrink-0 text-[9px]"
      size="sm"
      variant={conflict ? "warning" : "success"}
      title={title}
    >
      <Icon className="size-2.5" />{" "}
      {conflict
        ? voice === "conflict"
          ? l("Stimme prüfen", "Check voice")
          : l("Quellen prüfen", "Check sources")
        : voice === "agrees"
          ? l("Stimme passt", "Voice agrees")
          : l("Quellen einig", "Sources agree")}
    </Badge>
  )
}

function sourceLabel(source: string, l: (de: string, en: string) => string) {
  switch (source) {
    case "protocol":
      return l("Plenarprotokoll", "Plenary protocol")
    case "caption":
      return l("Videoeinblendung", "Video caption")
    default:
      return l("Ankündigung", "Announcement")
  }
}

export function SpeakerProfileCard({
  speaker,
  name,
  children,
}: {
  speaker: TranscriptionSpeaker
  name: string
  children: React.ReactElement
}) {
  const context = useContext(SpeakerCardContext)
  const [open, setOpen] = useState(false)
  if (!context) return children
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger render={children} />
      <PopoverContent
        align="start"
        className="w-80 gap-0 overflow-hidden rounded-xl p-0 text-sm"
      >
        {open && (
          <CardBody
            context={context}
            speaker={speaker}
            name={name}
            close={() => setOpen(false)}
          />
        )}
      </PopoverContent>
    </Popover>
  )
}

function CardBody({
  context,
  speaker,
  name,
  close,
}: {
  context: SpeakerCardContextValue
  speaker: TranscriptionSpeaker
  name: string
  close: () => void
}) {
  const { t, locale } = useTranslations()
  const l = (de: string, en: string) => (locale.startsWith("de") ? de : en)
  const ref = speaker.profile
  const { policy } = usePolicy()
  const [profile, setProfile] = useState<Profile & { key: string }>()
  const [failed, setFailed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [names, setNames] = useState<{ id: string; name: string }[]>()
  const writable = scopes(policy).filter(
    (s) => s === "personal" || policy?.manage
  )
  const [chosenScope, setScope] = useState("")
  const scope = writable.includes(chosenScope) ? chosenScope : writable[0]
  const key = ref ? ref.id + ref.scope : ""

  useEffect(() => {
    if (!ref) return
    let active = true
    api
      .get<{ profile: Profile }>(
        `/api/v1/speaker-profiles/${ref.id}?scope=${ref.scope}`
      )
      .then((value) => {
        if (active) setProfile({ ...value.profile, key })
      })
      .catch(() => {
        if (active) setFailed(true)
      })
    return () => {
      active = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
  useEffect(() => {
    if (ref || context.readOnly || !scope) return
    let active = true
    api
      .get<{ id: string; name: string; demo: boolean }[]>(
        "/api/v1/speaker-profiles?scope=" + scope
      )
      .then((value) => {
        if (active) setNames(value.filter((p) => !p.demo))
      })
      .catch(() => undefined)
    return () => {
      active = false
    }
  }, [ref, context.readOnly, scope])

  const path = `/api/v1/transcription/sessions/${context.sessionId}/speakers/${speaker.id}/profile`
  async function run(action: () => Promise<SpeakerProfileRef | undefined>) {
    setBusy(true)
    try {
      context.onProfileChange(speaker.id, await action())
    } catch {
      toast.add({
        title: l("Zuordnung fehlgeschlagen", "Could not update the link"),
        type: "destructive",
      })
    } finally {
      setBusy(false)
    }
  }
  const link = (body: object) =>
    run(() => api.post<SpeakerProfileRef>(path, body))
  const check = voiceCheck(speaker)
  const voice = speaker.voice
  // Take a source's name; the profile resolves by name again.
  const adoptName = async (value: string) => {
    setBusy(true)
    try {
      await api.patch(
        `/api/v1/transcription/sessions/${context.sessionId}/speakers/${speaker.id}`,
        { displayName: value }
      )
      context.onSpeakerChange(speaker.id, {
        displayName: value,
        nameSource: "manual",
        profile: undefined,
      })
    } catch {
      toast.add({
        title: l(
          "Name konnte nicht übernommen werden",
          "Could not apply the name"
        ),
        type: "destructive",
      })
    } finally {
      setBusy(false)
    }
  }
  // Take the voice's name and confirm its profile in one step.
  const adoptVoice = async () => {
    if (!voice) return
    setBusy(true)
    try {
      await api.patch(
        `/api/v1/transcription/sessions/${context.sessionId}/speakers/${speaker.id}`,
        { displayName: voice.name }
      )
      context.onSpeakerChange(speaker.id, {
        displayName: voice.name,
        nameSource: "manual",
        profile: undefined,
      })
      context.onProfileChange(
        speaker.id,
        await api.post<SpeakerProfileRef>(path, {
          scope: voice.scope,
          profileId: voice.profileId,
        })
      )
    } catch {
      toast.add({
        title: l(
          "Name konnte nicht übernommen werden",
          "Could not apply the name"
        ),
        type: "destructive",
      })
    } finally {
      setBusy(false)
    }
  }
  const parts = splitSpeakerName(name)
  const stats = context.stats.get(speaker.id)
  const loaded = profile?.key === key ? profile : undefined
  const role = loaded
    ? [loaded.details.role, loaded.details.organization]
        .filter(Boolean)
        .join(" · ")
    : [parts.role, parts.party].filter(Boolean).join(" · ")

  return (
    <>
      <div className="flex items-center gap-3 p-4">
        {loaded ? (
          <Face person={loaded} />
        ) : (
          <span className="grid size-10 shrink-0 place-items-center rounded-full bg-muted text-xs font-semibold text-muted-foreground">
            {parts.name
              .split(/\s+/)
              .slice(0, 2)
              .map((p) => p[0])
              .join("")}
          </span>
        )}
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">{loaded?.name ?? parts.name}</p>
          {role && (
            <p className="truncate text-xs text-muted-foreground">{role}</p>
          )}
        </div>
      </div>
      <div className="flex flex-col gap-3 px-4 pb-4">
        <p className="flex flex-wrap items-center gap-x-1.5 text-xs text-muted-foreground">
          {ref ? (
            <span className="inline-flex items-center gap-1 text-foreground">
              {ref.confirmed ? (
                <BadgeCheck className="size-3.5 text-primary" />
              ) : (
                <Link2 className="size-3.5" />
              )}
              {ref.confirmed
                ? l("Bestätigt", "Confirmed")
                : l("Über den Namen erkannt", "Matched by name")}
            </span>
          ) : (
            <span>
              {l("Nicht in der Sprecherbibliothek", "Not in the library")}
            </span>
          )}
          {ref && <span>· {t(scopeLabel(ref.scope))}</span>}
        </p>
        {check === "agrees" && voice && (
          <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <AudioLines className="size-3.5 text-success" />
            {l(
              `Die Stimme bestätigt den Namen (Ähnlichkeit ${voice.score.toFixed(2)}).`,
              `The voice confirms the name (similarity ${voice.score.toFixed(2)}).`
            )}
          </p>
        )}
        {check === "conflict" && voice && (
          <div className="flex flex-col gap-2 rounded-lg border border-warning/40 bg-warning/10 p-3 text-xs">
            <p className="flex items-start gap-1.5">
              <AudioLines className="mt-0.5 size-3.5 shrink-0 text-warning" />
              <span>
                {l(
                  `Die Stimme passt eher zu ${voice.name} (Ähnlichkeit ${voice.score.toFixed(2)}).`,
                  `The voice sounds like ${voice.name} (similarity ${voice.score.toFixed(2)}).`
                )}
              </span>
            </p>
            <p className="text-muted-foreground">
              {l("Name stammt aus", "Name from")}:{" "}
              {speaker.nameSource === "manual"
                ? l("manueller Eingabe", "manual entry")
                : speaker.suggestionEvidence ||
                  l("automatischer Erkennung", "automatic naming")}
            </p>
            {!context.readOnly && (
              <Button
                size="sm"
                variant="secondary"
                disabled={busy}
                onClick={() => void adoptVoice()}
              >
                {l(`${voice.name} übernehmen`, `Use ${voice.name}`)}
              </Button>
            )}
          </div>
        )}
        {!!speaker.sources?.length && (
          <div className="flex flex-col gap-1.5">
            <p className="text-[11px] font-medium text-muted-foreground">
              {l("Quellen", "Sources")}
            </p>
            <ul className="flex flex-col gap-1">
              {speaker.sources.map((source) => {
                const agrees = sameSpeakerName(source.name, name)
                return (
                  <li
                    key={source.source}
                    className="flex items-center gap-2 rounded-lg bg-muted/50 px-2.5 py-1.5 text-xs"
                    title={source.evidence || undefined}
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block text-[11px] text-muted-foreground">
                        {sourceLabel(source.source, l)}
                        {source.confidence
                          ? ` · ${Math.round(source.confidence * 100)} %`
                          : ""}
                      </span>
                      <span className="block truncate">{source.name}</span>
                    </span>
                    {agrees ? (
                      <Check
                        aria-label={l("Stimmt überein", "Agrees")}
                        className="size-3.5 shrink-0 text-success"
                      />
                    ) : (
                      !context.readOnly && (
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={busy}
                          onClick={() => void adoptName(source.name)}
                        >
                          {l("Übernehmen", "Use")}
                        </Button>
                      )
                    )}
                  </li>
                )
              })}
            </ul>
          </div>
        )}
        {ref && !loaded && !failed && <Spinner />}
        {failed && (
          <p className="text-xs text-destructive">
            {t("Speaker library unavailable.")}
          </p>
        )}
        {loaded && loaded.clips.length > 0 && (
          <VoiceWaveform
            id={loaded.clips[0]}
            scope={ref!.scope}
            label={loaded.name}
          />
        )}
        {stats && (
          <dl className="grid grid-cols-2 gap-2">
            {[
              [l("In dieser Aufnahme", "In this recording"), stats.count],
              [l("Redezeit", "Speaking time"), duration(stats.speakingMs)],
            ].map(([label, value]) => (
              <div key={label} className="rounded-lg bg-muted/60 px-3 py-2">
                <dt className="text-[11px] text-muted-foreground">{label}</dt>
                <dd className="font-medium tabular-nums">
                  {typeof value === "number"
                    ? l(
                        `${value} ${value === 1 ? "Beitrag" : "Beiträge"}`,
                        `${value} ${value === 1 ? "turn" : "turns"}`
                      )
                    : value}
                </dd>
              </div>
            ))}
          </dl>
        )}
        {!ref && !context.readOnly && scope && (
          <div className="flex flex-col gap-2 border-t pt-3">
            {writable.length > 1 && (
              <VoiceSelect
                label={t("Speaker library")}
                items={writable.map((s) => ({
                  value: s,
                  label: t(scopeLabel(s)),
                }))}
                value={scope}
                onChange={setScope}
              />
            )}
            {(scope !== "bundestag" || policy?.platformAdmin) && (
              <Button
                size="sm"
                disabled={busy}
                onClick={() =>
                  void link({
                    scope,
                    name: parts.name,
                    details: { role: parts.role, organization: parts.party },
                  })
                }
              >
                <UserPlus data-icon="inline-start" />
                {l("Zur Sprecherbibliothek hinzufügen", "Add to library")}
              </Button>
            )}
            {!!names?.length && (
              <VoiceSelect
                label={l(
                  "Mit vorhandenem Profil verknüpfen",
                  "Link to an existing profile"
                )}
                items={names.map((p) => ({ value: p.id, label: p.name }))}
                value=""
                onChange={(profileId) => void link({ scope, profileId })}
              />
            )}
          </div>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-1 border-t bg-muted/30 px-2 py-2">
        <Button
          size="sm"
          variant="ghost"
          onClick={() => {
            context.onShowContributions(speaker.id)
            close()
          }}
        >
          <Filter data-icon="inline-start" />
          {l("Nur diese Beiträge", "Only these turns")}
        </Button>
        {ref && !context.readOnly && (
          <Button
            size="sm"
            variant="ghost"
            disabled={busy}
            onClick={() =>
              ref.confirmed
                ? void run(() => api.delete(path).then(() => undefined))
                : void link({ scope: ref.scope, profileId: ref.id })
            }
          >
            {ref.confirmed ? (
              <Link2Off data-icon="inline-start" />
            ) : (
              <BadgeCheck data-icon="inline-start" />
            )}
            {ref.confirmed
              ? l("Zuordnung lösen", "Unlink")
              : l("Bestätigen", "Confirm")}
          </Button>
        )}
        {ref && (
          <Button
            size="sm"
            variant="ghost"
            className="ml-auto"
            render={
              <Link
                href={`/speaker-library?profile=${ref.id}&scope=${ref.scope}`}
              />
            }
            nativeButton={false}
          >
            {l("Profil öffnen", "Open profile")}
            <ArrowUpRight data-icon="inline-end" />
          </Button>
        )}
      </div>
    </>
  )
}
