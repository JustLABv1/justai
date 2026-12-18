"use client"

import Link from "next/link"
import { createContext, useContext, useEffect, useState } from "react"
import {
  ArrowUpRight,
  AudioLines,
  BadgeCheck,
  ChevronDown,
  Layers,
  Filter,
  Link2,
  Link2Off,
  Sparkles,
  UserPlus,
} from "lucide-react"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import { Badge } from "@/components/panelui/badge"
import { Button } from "@/components/panelui/button"
import { Menu } from "@/components/panelui/menu"
import { Spinner } from "@/components/panelui/spinner"
import { useTranslations } from "@/components/locale-provider"
import { toast } from "@/components/ui/toast"
import { accent, Face, type Profile } from "@/components/speaker-profiles"
import { VoiceWaveform } from "@/components/voice-waveform"
import { scopeLabel, scopes, usePolicy } from "@/components/voice-controls"
import { CaptionEvidence } from "@/components/caption-evidence"
import { SpeakerNameFlow } from "@/components/speaker-name-flow"
import { api } from "@/lib/api"
import {
  nameCheck,
  nameSuggested,
  speakerSources,
  splitSpeakerName,
  voiceCheck,
} from "@/lib/speaker-names"
import type { TranscriptionSpeaker } from "@/lib/types"

type SpeakerProfileRef = NonNullable<TranscriptionSpeaker["profile"]>

/** What the transcript knows about its speakers, for every card in it. */
export type SpeakerCardContextValue = {
  sessionId: string
  readOnly: boolean
  /** A Bundestag sitting, whose names can come from the plenary protocol. */
  sitting: boolean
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
  const suggested = nameSuggested(speaker)
  if (!names && voice !== "agrees" && !suggested) return null
  const title = [
    ...(speaker.voice
      ? [
          `${l("Stimme", "Voice")}: ${speaker.voice.name} (${speaker.voice.score.toFixed(2)})`,
        ]
      : []),
    ...speakerSources(speaker).map(
      (s) => `${sourceLabel(s.source, l)}: ${s.name}`
    ),
  ].join(" · ")
  if (suggested)
    return (
      <Badge
        className="shrink-0 text-[9px]"
        size="sm"
        variant="info"
        title={title}
      >
        <Sparkles className="size-2.5" />{" "}
        {l("Namensvorschlag", "Name suggestion")}
      </Badge>
    )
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
      return l("Bild", "Picture")
    default:
      return l("Transkript", "Transcript")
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
        className="max-h-(--available-height) w-[min(23rem,calc(100vw-1rem))] gap-0 overflow-x-hidden overflow-y-auto rounded-xl p-0 text-sm"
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
  const [names, setNames] = useState<
    { scope: string; id: string; name: string }[]
  >([])
  const writable = scopes(policy).filter(
    (s) => s === "personal" || policy?.manage
  )
  const addable = writable.filter(
    (s) => s !== "bundestag" || policy?.platformAdmin
  )
  const linkScopes = ref || context.readOnly ? "" : writable.join(",")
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
    if (!linkScopes) return
    let active = true
    void Promise.all(
      linkScopes.split(",").map((scope) =>
        api
          .get<{ id: string; name: string; demo: boolean }[]>(
            "/api/v1/speaker-profiles?scope=" + scope
          )
          .then((value) =>
            value
              .filter((p) => !p.demo)
              .map((p) => ({ scope, id: p.id, name: p.name }))
          )
          .catch(() => [])
      )
    ).then((value) => {
      if (active) setNames(value.flat())
    })
    return () => {
      active = false
    }
  }, [linkScopes])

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
        suggestedName: "",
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
  // Keep the name although a source disagrees. Saving it as a person's choice
  // ends the question and protects it from later sources.
  const confirmName = async () => {
    const displayName = speaker.displayName?.trim()
    if (!displayName) return
    setBusy(true)
    try {
      await api.patch(
        `/api/v1/transcription/sessions/${context.sessionId}/speakers/${speaker.id}`,
        { displayName }
      )
      context.onSpeakerChange(speaker.id, {
        nameSource: "manual",
        suggestedName: "",
      })
    } catch {
      toast.add({
        title: l(
          "Name konnte nicht bestätigt werden",
          "Could not confirm the name"
        ),
        type: "destructive",
      })
    } finally {
      setBusy(false)
    }
  }
  // Leave the speaker without a name; what the sources gave stays visible.
  const discardSuggestion = async () => {
    setBusy(true)
    try {
      await api.delete(
        `/api/v1/transcription/sessions/${context.sessionId}/speakers/${speaker.id}/suggestion`
      )
      context.onSpeakerChange(speaker.id, {
        suggestedName: "",
        suggestionConfidence: 0,
        suggestionEvidence: "",
      })
    } catch {
      toast.add({
        title: t("The suggestion could not be saved."),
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
        suggestedName: "",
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
            <p className="line-clamp-2 text-xs text-muted-foreground">{role}</p>
          )}
        </div>
        {ref && (
          <Button
            size="sm"
            variant="secondary"
            aria-label={l("Profil öffnen", "Open profile")}
            title={l("Profil öffnen", "Open profile")}
            render={
              <Link
                href={`/speaker-library?profile=${ref.id}&scope=${ref.scope}`}
              />
            }
            nativeButton={false}
          >
            {l("Profil", "Profile")}
            <ArrowUpRight data-icon="inline-end" />
          </Button>
        )}
      </div>
      <div className="flex flex-col gap-3 px-4 pb-4">
        <div className="flex flex-wrap items-center gap-x-1.5 text-xs text-muted-foreground">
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
          {!ref &&
            !context.readOnly &&
            (addable.length > 0 || names.length > 0) && (
              <Menu>
                <Menu.Trigger
                  disabled={busy}
                  render={
                    <Button
                      size="sm"
                      variant="ghost"
                      className="ml-auto h-7 gap-1 px-2 text-xs text-primary hover:not-disabled:bg-primary/10 hover:not-disabled:text-primary"
                    />
                  }
                >
                  <UserPlus className="size-3.5" />
                  {l("Hinzufügen", "Add")}
                  <ChevronDown className="size-3" />
                </Menu.Trigger>
                <Menu.Content align="end">
                  {addable.length > 0 && (
                    <Menu.Group>
                      <Menu.GroupLabel>
                        {l("Neues Profil anlegen", "Create a new profile")}
                      </Menu.GroupLabel>
                      {addable.map((scope) => (
                        <Menu.Item
                          key={scope}
                          onClick={() =>
                            void link({
                              scope,
                              name: parts.name,
                              details: {
                                role: parts.role,
                                organization: parts.party,
                              },
                            })
                          }
                        >
                          {t(scopeLabel(scope))}
                        </Menu.Item>
                      ))}
                    </Menu.Group>
                  )}
                  {addable.length > 0 && names.length > 0 && <Menu.Separator />}
                  {names.length > 0 && (
                    <Menu.Sub>
                      <Menu.SubTrigger>
                        {l("Vorhandenes Profil", "Existing profile")}
                      </Menu.SubTrigger>
                      <Menu.SubContent className="max-h-[min(20rem,var(--available-height))]">
                        {writable
                          .filter((scope) =>
                            names.some((p) => p.scope === scope)
                          )
                          .map((scope) => (
                            <Menu.Group key={scope}>
                              <Menu.GroupLabel>
                                {t(scopeLabel(scope))}
                              </Menu.GroupLabel>
                              {names
                                .filter((p) => p.scope === scope)
                                .map((p) => (
                                  <Menu.Item
                                    key={p.id}
                                    onClick={() =>
                                      void link({ scope, profileId: p.id })
                                    }
                                  >
                                    {p.name}
                                  </Menu.Item>
                                ))}
                            </Menu.Group>
                          ))}
                      </Menu.SubContent>
                    </Menu.Sub>
                  )}
                </Menu.Content>
              </Menu>
            )}
        </div>
        <SpeakerNameFlow
          speaker={speaker}
          sitting={context.sitting}
          busy={busy}
          picture={
            context.readOnly
              ? undefined
              : (source) => (
                  <CaptionEvidence
                    key={speaker.id + source.name}
                    lazy={source.state === "match"}
                    name={source.name!}
                    sessionId={context.sessionId}
                    speakerId={speaker.id}
                  />
                )
          }
          onDiscard={
            context.readOnly || !speaker.suggestedName
              ? undefined
              : () => void discardSuggestion()
          }
          onConfirm={context.readOnly ? undefined : () => void confirmName()}
          onUse={
            context.readOnly
              ? undefined
              : (source) =>
                  void (source.key === "voice"
                    ? adoptVoice()
                    : adoptName(source.name!))
          }
        />
        {ref && !loaded && !failed && <Spinner />}
        {failed && (
          <p className="text-xs text-destructive">
            {t("Speaker library unavailable.")}
          </p>
        )}
        {loaded && loaded.clips.length > 0 && (
          <div style={accent(loaded)}>
            <VoiceWaveform
              id={loaded.clips[0]}
              scope={ref!.scope}
              label={loaded.name}
            />
          </div>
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
      </div>
      <div className="flex flex-wrap gap-2 border-t bg-muted/30 px-4 py-3">
        <Button
          size="sm"
          variant="ghost"
          className="flex-1 bg-primary/10 px-2 text-primary hover:not-disabled:bg-primary/20 hover:not-disabled:text-primary"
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
            className={
              ref.confirmed
                ? "flex-1 bg-destructive/10 px-2 text-destructive hover:not-disabled:bg-destructive/20 hover:not-disabled:text-destructive"
                : "flex-1 bg-success/10 px-2 text-success-foreground hover:not-disabled:bg-success/20 hover:not-disabled:text-success-foreground"
            }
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
              : l("Profil bestätigen", "Confirm profile")}
          </Button>
        )}
      </div>
    </>
  )
}
