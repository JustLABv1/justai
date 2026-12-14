"use client"

import { type RefObject, useEffect, useState } from "react"
import {
  Ellipsis,
  FlagTriangleLeft,
  History,
  Type,
  FlagTriangleRight,
  LifeBuoy,
  ListX,
  RotateCcw,
  ShieldCheck,
  SquareStop,
  Trash2,
  UserRoundPen,
  Users,
  Wrench,
} from "lucide-react"
import { Button } from "@/components/panelui/button"
import { Checkbox } from "@/components/panelui/checkbox"
import { Input } from "@/components/panelui/input"
import { Spinner } from "@/components/panelui/spinner"
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
} from "@/components/panelui/dialog"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/panelui/select"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { useTranslations } from "@/components/locale-provider"
import { api } from "@/lib/api"
import type {
  TopicDetectionMode,
  TranscriptionSpeaker,
  TranscriptionTopic,
} from "@/lib/types"

// Controls for owners, editors and workspace admins with support access to put a
// transcription right by hand: where an item ran, who spoke, doubled lines and
// whatever got stuck. Each change is written to the transcription's log.

function clock(ms: number) {
  const total = Math.max(0, Math.floor(ms / 1000))
  const hours = Math.floor(total / 3600)
  const minutes = Math.floor((total % 3600) / 60)
  const seconds = total % 60
  const pad = (value: number) => String(value).padStart(2, "0")
  return hours > 0
    ? `${hours}:${pad(minutes)}:${pad(seconds)}`
    : `${minutes}:${pad(seconds)}`
}

function topicName(topic: TranscriptionTopic) {
  return topic.label ? `${topic.label} · ${topic.title}` : topic.title
}

function errorText(caught: unknown, fallback: string) {
  return caught instanceof Error && caught.message ? caught.message : fallback
}

export async function reloadTopics(sessionId: string) {
  const result = await api.get<{ topics: TranscriptionTopic[] }>(
    `/api/v1/transcription/sessions/${sessionId}/topics`
  )
  return result.topics
}

/** The item running at a line, if any. */
export function topicAt(topics: TranscriptionTopic[], offsetMs: number) {
  return topics.find(
    (topic) =>
      topic.startedOffsetMs !== undefined &&
      topic.detectedBy !== "missed" &&
      topic.startedOffsetMs <= offsetMs &&
      (topic.endedOffsetMs === undefined || topic.endedOffsetMs > offsetMs)
  )
}

/** "…" beside a transcript line: move an agenda item to it, or give it a speaker. */
export type LineMenuTarget = {
  anchor: HTMLElement
  startOffsetMs: number
  endOffsetMs: number
  speakerKey: string
}

/**
 * The correction menu of a transcript line. One menu serves every line: a line's
 * button only says where it opens, so long transcripts don't carry a menu per line.
 */
export function LineCorrectionMenu({
  sessionId,
  topics,
  openerRef,
  onTopics,
  onSpeakerFromHere,
  onError,
}: {
  sessionId: string
  topics: TranscriptionTopic[]
  /** Filled with the function a line's button calls to open the menu there. */
  openerRef: RefObject<((target: LineMenuTarget) => void) | null>
  onTopics: (topics: TranscriptionTopic[]) => void
  onSpeakerFromHere: (target: LineMenuTarget) => void
  onError: (message: string) => void
}) {
  const { t } = useTranslations()
  // The open line lives here, not in the transcript, so opening the menu does not
  // render every line again.
  const [target, setTarget] = useState<LineMenuTarget | null>(null)
  useEffect(() => {
    openerRef.current = setTarget
    return () => {
      openerRef.current = null
    }
  }, [openerRef])
  const onClose = () => setTarget(null)
  const running = target ? topicAt(topics, target.startOffsetMs) : null
  const move = async (topicId: string, body: Record<string, number>) => {
    onClose()
    try {
      await api.post(`/api/v1/transcription/topics/${topicId}/range`, body)
      onTopics(await reloadTopics(sessionId))
      onError("")
    } catch (caught) {
      onError(errorText(caught, t("The topic could not be moved.")))
    }
  }
  return (
    <DropdownMenu
      onOpenChange={(next) => !next && onClose()}
      open={target !== null}
    >
      {target ? (
        <DropdownMenuContent
          align="end"
          anchor={target.anchor}
          className="w-max min-w-56"
        >
          {topics.length > 0 ? (
            <DropdownMenuGroup>
              <DropdownMenuLabel>{t("Agenda")}</DropdownMenuLabel>
              <DropdownMenuSub>
                <DropdownMenuSubTrigger>
                  <FlagTriangleRight /> {t("Topic begins here")}
                </DropdownMenuSubTrigger>
                <DropdownMenuSubContent className="max-h-80 max-w-96 overflow-y-auto">
                  {topics.map((topic) => (
                    <DropdownMenuItem
                      key={topic.id}
                      onClick={() =>
                        void move(topic.id, { startMs: target.startOffsetMs })
                      }
                    >
                      <span className="truncate">{topicName(topic)}</span>
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuSubContent>
              </DropdownMenuSub>
              {running ? (
                <DropdownMenuItem
                  onClick={() =>
                    void move(running.id, { endMs: target.endOffsetMs })
                  }
                >
                  <FlagTriangleLeft />
                  {t("“{value0}” ends here", {
                    value0: running.label || running.title,
                  })}
                </DropdownMenuItem>
              ) : null}
            </DropdownMenuGroup>
          ) : null}
          {topics.length > 0 ? <DropdownMenuSeparator /> : null}
          <DropdownMenuItem
            onClick={() => {
              onClose()
              onSpeakerFromHere(target)
            }}
          >
            <UserRoundPen /> {t("Speaker from here…")}
          </DropdownMenuItem>
        </DropdownMenuContent>
      ) : null}
    </DropdownMenu>
  )
}

const NEW_SPEAKER = "__new__"

/** Speaker choice with "New speaker…", for assigning and splitting lines. */
export function SpeakerChoice({
  speakers,
  value,
  onValueChange,
  newName,
  onNewName,
  label,
}: {
  speakers: TranscriptionSpeaker[]
  value: string
  onValueChange: (value: string) => void
  newName: string
  onNewName: (name: string) => void
  label: string
}) {
  const { t } = useTranslations()
  const name = (speaker: TranscriptionSpeaker) =>
    speaker.displayName || speaker.label
  const items = [
    ...speakers.map((speaker) => ({ value: speaker.id, label: name(speaker) })),
    { value: NEW_SPEAKER, label: t("New speaker…") },
  ]
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Select
        items={items}
        onValueChange={(next) => onValueChange((next as string | null) ?? "")}
        value={value}
      >
        <SelectTrigger aria-label={label} className="h-8 w-48 text-xs">
          <SelectValue placeholder={label} />
        </SelectTrigger>
        <SelectContent>
          {items.map((item) => (
            <SelectItem key={item.value} value={item.value}>
              {item.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {value === NEW_SPEAKER ? (
        <Input
          aria-label={t("Name of the new speaker")}
          className="h-8 w-48 text-xs"
          maxLength={120}
          onChange={(event) => onNewName(event.target.value)}
          placeholder={t("Name of the new speaker")}
          value={newName}
        />
      ) : null}
    </div>
  )
}

/** The request body naming an existing or a new speaker. */
export function speakerTarget(value: string, newName: string) {
  if (value === NEW_SPEAKER) {
    const name = newName.trim()
    return name ? { newSpeakerName: name } : null
  }
  return value ? { speakerId: value } : null
}

/** "From here on it was …": one speaker for every line of a stretch. */
export function SpeakerRangeDialog({
  open,
  onOpenChange,
  sessionId,
  fromMs,
  currentSpeaker,
  speakers,
  untilMs,
  onDone,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  sessionId: string
  fromMs: number
  currentSpeaker?: TranscriptionSpeaker
  speakers: TranscriptionSpeaker[]
  /** The end of the item the line belongs to, offered as the end of the stretch. */
  untilMs?: number
  onDone: () => void
}) {
  const { t } = useTranslations()
  // Mounted per opening, so every opening starts fresh.
  const [speaker, setSpeaker] = useState("")
  const [newName, setNewName] = useState("")
  const [toTopicEnd, setToTopicEnd] = useState(untilMs !== undefined)
  const [onlyCurrent, setOnlyCurrent] = useState(Boolean(currentSpeaker))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const [result, setResult] = useState<number | null>(null)
  const target = speakerTarget(speaker, newName)
  const currentName = currentSpeaker
    ? currentSpeaker.displayName || currentSpeaker.label
    : ""
  const apply = async () => {
    if (!target) return
    setBusy(true)
    try {
      const response = await api.post<{ assigned: number }>(
        `/api/v1/transcription/sessions/${sessionId}/segments/assign-speaker`,
        {
          ...target,
          fromMs,
          toMs: toTopicEnd ? untilMs : undefined,
          onlySpeakerId: onlyCurrent ? currentSpeaker?.id : undefined,
        }
      )
      setResult(response.assigned)
      onDone()
    } catch (caught) {
      setError(errorText(caught, t("Speaker assignment failed.")))
    } finally {
      setBusy(false)
    }
  }
  return (
    <Dialog onOpenChange={(next) => !busy && onOpenChange(next)} open={open}>
      <DialogContent>
        <DialogHeader
          description={t(
            "Gives every line from {value0} on to one speaker, for a name that stuck to the following lines.",
            { value0: clock(fromMs) }
          )}
          title={t("Speaker from here")}
        />
        <DialogBody className="flex flex-col gap-3 text-sm">
          <SpeakerChoice
            label={t("Who spoke")}
            newName={newName}
            onNewName={setNewName}
            onValueChange={setSpeaker}
            speakers={speakers}
            value={speaker}
          />
          {untilMs !== undefined ? (
            <label className="flex items-center gap-2">
              <Checkbox
                checked={toTopicEnd}
                onCheckedChange={(next) => setToTopicEnd(Boolean(next))}
              />
              {t("Only up to the end of this topic ({value0})", {
                value0: clock(untilMs),
              })}
            </label>
          ) : null}
          {currentSpeaker ? (
            <label className="flex items-center gap-2">
              <Checkbox
                checked={onlyCurrent}
                onCheckedChange={(next) => setOnlyCurrent(Boolean(next))}
              />
              {t("Only lines now given to {value0}", { value0: currentName })}
            </label>
          ) : null}
          {result !== null ? (
            <p className="text-success-foreground" role="status">
              {t("{value0} lines changed.", { value0: result })}
            </p>
          ) : null}
          {error ? (
            <p className="text-destructive" role="alert">
              {error}
            </p>
          ) : null}
        </DialogBody>
        <DialogFooter>
          <Button
            disabled={busy}
            onClick={() => onOpenChange(false)}
            variant="secondary"
          >
            {result !== null ? t("Close") : t("Cancel")}
          </Button>
          <Button disabled={busy || !target} onClick={() => void apply()}>
            {busy ? (
              <Spinner data-icon="inline-start" />
            ) : (
              <Users data-icon="inline-start" />
            )}
            {t("Assign speaker")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/** Separates an item's speakers again, told how many people spoke. */
export function TopicSpeakersDialog({
  topic,
  open,
  onOpenChange,
  minSpeakers,
  maxSpeakers,
  onStarted,
}: {
  topic: TranscriptionTopic
  open: boolean
  onOpenChange: (open: boolean) => void
  minSpeakers?: number
  maxSpeakers?: number
  onStarted: () => void
}) {
  const { t } = useTranslations()
  // Mounted per opening, so every opening starts from the stored hint.
  const [low, setLow] = useState(minSpeakers ? String(minSpeakers) : "")
  const [high, setHigh] = useState(maxSpeakers ? String(maxSpeakers) : "")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const parse = (value: string) => {
    const number = Number.parseInt(value, 10)
    return Number.isFinite(number) ? number : undefined
  }
  const minimum = parse(low)
  const maximum = parse(high)
  const valid =
    (minimum !== undefined || maximum !== undefined) &&
    (minimum === undefined || (minimum >= 1 && minimum <= 64)) &&
    (maximum === undefined || (maximum >= 1 && maximum <= 64)) &&
    (minimum === undefined || maximum === undefined || minimum <= maximum)
  const start = async () => {
    setBusy(true)
    try {
      await api.post(`/api/v1/transcription/topics/${topic.id}/speakers`, {
        minSpeakers: minimum,
        maxSpeakers: maximum,
      })
      onStarted()
      onOpenChange(false)
    } catch (caught) {
      setError(
        errorText(caught, t("The speaker separation could not be started."))
      )
    } finally {
      setBusy(false)
    }
  }
  return (
    <Dialog onOpenChange={(next) => !busy && onOpenChange(next)} open={open}>
      <DialogContent>
        <DialogHeader
          description={t(
            "Separates the speakers of “{value0}” again. Say how many people spoke when the last run found too few or too many. Names you gave by hand are kept.",
            { value0: topic.title }
          )}
          title={t("Separate speakers again")}
        />
        <DialogBody className="flex flex-wrap items-end gap-3 text-sm">
          <label className="flex flex-col gap-1">
            <span className="text-xs text-muted-foreground">
              {t("At least")}
            </span>
            <Input
              className="h-8 w-24"
              inputMode="numeric"
              max={64}
              min={1}
              onChange={(event) => setLow(event.target.value)}
              type="number"
              value={low}
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-xs text-muted-foreground">
              {t("At most")}
            </span>
            <Input
              className="h-8 w-24"
              inputMode="numeric"
              max={64}
              min={1}
              onChange={(event) => setHigh(event.target.value)}
              type="number"
              value={high}
            />
          </label>
          <span className="pb-1.5 text-xs text-muted-foreground">
            {t("speakers")}
          </span>
          {error ? (
            <p className="w-full text-destructive" role="alert">
              {error}
            </p>
          ) : null}
        </DialogBody>
        <DialogFooter>
          <Button
            disabled={busy}
            onClick={() => onOpenChange(false)}
            variant="secondary"
          >
            {t("Cancel")}
          </Button>
          <Button disabled={busy || !valid} onClick={() => void start()}>
            {busy ? (
              <Spinner data-icon="inline-start" />
            ) : (
              <Users data-icon="inline-start" />
            )}
            {t("Separate speakers")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

type CallCandidate = {
  startMs: number
  text: string
  sourceId: string
  kept: boolean
}

/** Looks for the call of a missed item in the recording and starts it there. */
export function TopicCallSearchDialog({
  topic,
  sessionId,
  open,
  onOpenChange,
  onTopics,
}: {
  topic: TranscriptionTopic
  sessionId: string
  open: boolean
  onOpenChange: (open: boolean) => void
  onTopics: (topics: TranscriptionTopic[]) => void
}) {
  const { t } = useTranslations()
  const [candidates, setCandidates] = useState<CallCandidate[] | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  // Mounted per opening: the search runs once for it.
  useEffect(() => {
    if (!open) return
    let cancelled = false
    api
      .post<{ candidates: CallCandidate[] }>(
        `/api/v1/transcription/topics/${topic.id}/search`
      )
      .then((result) => {
        if (!cancelled) setCandidates(result.candidates)
      })
      .catch((caught) => {
        if (!cancelled) {
          setCandidates([])
          setError(errorText(caught, t("The recording could not be searched.")))
        }
      })
    return () => {
      cancelled = true
    }
  }, [open, topic.id, t])
  const recover = async (candidate: CallCandidate) => {
    setBusy(true)
    try {
      await api.post(`/api/v1/transcription/topics/${topic.id}/recover`, {
        startMs: candidate.startMs,
        sourceId: candidate.sourceId,
        kept: candidate.kept,
      })
      onTopics(await reloadTopics(sessionId))
      onOpenChange(false)
    } catch (caught) {
      setError(errorText(caught, t("The topic could not be moved.")))
    } finally {
      setBusy(false)
    }
  }
  return (
    <Dialog onOpenChange={(next) => !busy && onOpenChange(next)} open={open}>
      <DialogContent>
        <DialogHeader
          description={t(
            "Calls of “{value0}” in the transcript and in the speech kept outside the selected topics. Pick the one where it began.",
            { value0: topic.title }
          )}
          title={t("Search the recording")}
        />
        <DialogBody className="flex flex-col gap-2 text-sm">
          {candidates === null ? (
            <p className="flex items-center gap-2 text-muted-foreground">
              <Spinner /> {t("Searching…")}
            </p>
          ) : candidates.length === 0 && !error ? (
            <p className="text-muted-foreground">
              {t(
                "No call of this item was found. If you know where it began, use “Topic begins here” on that line."
              )}
            </p>
          ) : (
            candidates.map((candidate) => (
              <div
                className="flex items-start gap-3 rounded-lg border p-2"
                key={`${candidate.sourceId}-${candidate.startMs}`}
              >
                <span className="pt-0.5 font-mono text-xs text-muted-foreground tabular-nums">
                  {clock(candidate.startMs)}
                </span>
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                  <p className="line-clamp-3">„{candidate.text}“</p>
                  {candidate.kept ? (
                    <p className="text-xs text-muted-foreground">
                      {t(
                        "Not in the transcript yet; its lines are added back."
                      )}
                    </p>
                  ) : null}
                </div>
                <Button
                  disabled={busy}
                  onClick={() => void recover(candidate)}
                  size="sm"
                  variant="outline"
                >
                  {t("Begins here")}
                </Button>
              </div>
            ))
          )}
          {error ? (
            <p className="text-destructive" role="alert">
              {error}
            </p>
          ) : null}
        </DialogBody>
        <DialogFooter>
          <Button
            disabled={busy}
            onClick={() => onOpenChange(false)}
            variant="secondary"
          >
            {t("Close")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

type RepeatCandidate = {
  segmentId: string
  text: string
  startMs: number
  repeatOf: string
  score: number
}

/** Lines that say again what was said just before (audio decoded twice). */
export function RepeatsDialog({
  sessionId,
  open,
  onOpenChange,
  onChanged,
}: {
  sessionId: string
  open: boolean
  onOpenChange: (open: boolean) => void
  onChanged: () => void
}) {
  const { t } = useTranslations()
  const [candidates, setCandidates] = useState<RepeatCandidate[] | null>(null)
  const [hidden, setHidden] = useState(0)
  const [chosen, setChosen] = useState<Set<string>>(new Set())
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  // Bumped after a change, to look again.
  const [round, setRound] = useState(0)
  useEffect(() => {
    if (!open) return
    let cancelled = false
    api
      .get<{ candidates: RepeatCandidate[]; hidden: number }>(
        `/api/v1/transcription/sessions/${sessionId}/repeats`
      )
      .then((result) => {
        if (cancelled) return
        setCandidates(result.candidates)
        setHidden(result.hidden)
        setChosen(new Set(result.candidates.map((item) => item.segmentId)))
        setError("")
      })
      .catch((caught) => {
        if (cancelled) return
        setCandidates([])
        setError(errorText(caught, t("Repeated lines could not be found.")))
      })
    return () => {
      cancelled = true
    }
  }, [open, sessionId, round, t])
  const send = async (body: object) => {
    setBusy(true)
    try {
      await api.post(
        `/api/v1/transcription/sessions/${sessionId}/repeats`,
        body
      )
      onChanged()
      setCandidates(null)
      setRound((value) => value + 1)
    } catch (caught) {
      setError(errorText(caught, t("The lines could not be changed.")))
    } finally {
      setBusy(false)
    }
  }
  return (
    <Dialog onOpenChange={(next) => !busy && onOpenChange(next)} open={open}>
      <DialogContent className="max-w-2xl">
        <DialogHeader
          description={t(
            "Lines that say again, within a few seconds, what was just said: the audio was decoded twice. Hidden lines can be brought back."
          )}
          title={t("Repeated lines")}
        />
        <DialogBody className="flex max-h-[60vh] flex-col gap-2 overflow-y-auto text-sm">
          {candidates === null ? (
            <p className="flex items-center gap-2 text-muted-foreground">
              <Spinner /> {t("Searching…")}
            </p>
          ) : candidates.length === 0 ? (
            <p className="text-muted-foreground">
              {t("No repeated lines found.")}
            </p>
          ) : (
            candidates.map((item) => (
              <label
                className="flex items-start gap-3 rounded-lg border p-2"
                key={item.segmentId}
              >
                <Checkbox
                  checked={chosen.has(item.segmentId)}
                  onCheckedChange={(next) =>
                    setChosen((current) => {
                      const updated = new Set(current)
                      if (next) updated.add(item.segmentId)
                      else updated.delete(item.segmentId)
                      return updated
                    })
                  }
                />
                <span className="pt-0.5 font-mono text-xs text-muted-foreground tabular-nums">
                  {clock(item.startMs)}
                </span>
                <span className="flex min-w-0 flex-col gap-0.5">
                  <span>{item.text}</span>
                  <span className="text-xs text-muted-foreground">
                    {t("Said just before: „{value0}“", {
                      value0: item.repeatOf,
                    })}
                  </span>
                </span>
              </label>
            ))
          )}
          {hidden > 0 ? (
            <div className="mt-1 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-muted/50 px-3 py-2">
              <span className="text-muted-foreground">
                {t("{value0} lines are hidden as repeats.", { value0: hidden })}
              </span>
              <Button
                disabled={busy}
                onClick={() => void send({ restore: true })}
                size="sm"
                variant="ghost"
              >
                <RotateCcw data-icon="inline-start" />
                {t("Bring all back")}
              </Button>
            </div>
          ) : null}
          {error ? (
            <p className="text-destructive" role="alert">
              {error}
            </p>
          ) : null}
        </DialogBody>
        <DialogFooter>
          <Button
            disabled={busy}
            onClick={() => onOpenChange(false)}
            variant="secondary"
          >
            {t("Close")}
          </Button>
          {candidates && candidates.length > 0 ? (
            <Button
              disabled={busy || chosen.size === 0}
              onClick={() => void send({ segmentIds: [...chosen] })}
            >
              {busy ? (
                <Spinner data-icon="inline-start" />
              ) : (
                <ListX data-icon="inline-start" />
              )}
              {t("Hide {value0} lines", { value0: chosen.size })}
            </Button>
          ) : null}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

type TranscriptionChange = {
  id: string
  kind: "text" | "speaker"
  lines: number
  by: string
  at: string
  undoneAt?: string
  undoneBy?: string
  segmentId: string
  startOffsetMs: number
  beforeText?: string
  afterText?: string
  beforeSpeakerId?: string
  afterSpeakerId?: string
}

/** Who changed which line, and when; each change can be taken back. */
export function ChangeHistoryDialog({
  sessionId,
  speakers,
  open,
  onOpenChange,
  onChanged,
}: {
  sessionId: string
  speakers: TranscriptionSpeaker[]
  open: boolean
  onOpenChange: (open: boolean) => void
  onChanged: () => void
}) {
  const { t, locale } = useTranslations()
  const [changes, setChanges] = useState<TranscriptionChange[] | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [note, setNote] = useState("")
  const [error, setError] = useState("")
  const [round, setRound] = useState(0)
  useEffect(() => {
    if (!open) return
    let cancelled = false
    api
      .get<{ changes: TranscriptionChange[] }>(
        `/api/v1/transcription/sessions/${sessionId}/changes`
      )
      .then((result) => {
        if (cancelled) return
        setChanges(result.changes)
        setError("")
      })
      .catch((caught) => {
        if (cancelled) return
        setChanges([])
        setError(errorText(caught, t("The changes could not be loaded.")))
      })
    return () => {
      cancelled = true
    }
  }, [open, sessionId, round, t])
  const when = new Intl.DateTimeFormat(locale, {
    dateStyle: "short",
    timeStyle: "short",
  })
  const speakerName = (id: string | undefined) => {
    if (!id) return t("No speaker")
    const speaker = speakers.find((item) => item.id === id)
    return speaker?.displayName || speaker?.label || t("Unknown speaker")
  }
  const undo = async (change: TranscriptionChange) => {
    setBusyId(change.id)
    setNote("")
    try {
      const result = await api.post<{ restored: number; kept: number }>(
        `/api/v1/transcription/sessions/${sessionId}/changes/${change.id}/undo`,
        {}
      )
      setNote(
        result.kept > 0
          ? t(
              "{value0} lines put back. {value1} were changed again since and keep their later change.",
              { value0: result.restored, value1: result.kept }
            )
          : t("{value0} lines put back.", { value0: result.restored })
      )
      onChanged()
      setRound((value) => value + 1)
      setError("")
    } catch (caught) {
      setError(errorText(caught, t("The change could not be undone.")))
    } finally {
      setBusyId(null)
    }
  }
  return (
    <Dialog onOpenChange={(next) => !busyId && onOpenChange(next)} open={open}>
      <DialogContent className="max-w-2xl">
        <DialogHeader
          description={t(
            "Corrections to lines of this transcript, newest first. Undoing one leaves lines changed again since as they are."
          )}
          title={t("Change history")}
        />
        <DialogBody className="flex max-h-[60vh] flex-col gap-1 overflow-y-auto text-sm">
          {changes === null ? (
            <p className="flex items-center gap-2 text-muted-foreground">
              <Spinner /> {t("Loading…")}
            </p>
          ) : changes.length === 0 ? (
            <p className="text-muted-foreground">
              {t("No line has been corrected yet.")}
            </p>
          ) : (
            changes.map((change) => {
              const undone = Boolean(change.undoneAt)
              return (
                <div
                  className="flex items-start gap-3 rounded-lg px-2 py-2 hover:bg-muted/40"
                  key={change.id}
                >
                  <span
                    aria-hidden="true"
                    className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground"
                  >
                    {change.kind === "text" ? (
                      <Type className="size-3.5" />
                    ) : (
                      <UserRoundPen className="size-3.5" />
                    )}
                  </span>
                  <div
                    className={
                      undone
                        ? "flex min-w-0 flex-1 flex-col gap-0.5 text-muted-foreground"
                        : "flex min-w-0 flex-1 flex-col gap-0.5"
                    }
                  >
                    {change.kind === "text" ? (
                      <p className="line-clamp-3 break-words">
                        <span className="text-muted-foreground line-through">
                          {change.beforeText}
                        </span>{" "}
                        <span>{change.afterText}</span>
                      </p>
                    ) : (
                      <p className="break-words">
                        {t("{value0} → {value1}", {
                          value0: speakerName(change.beforeSpeakerId),
                          value1: speakerName(change.afterSpeakerId),
                        })}
                        {change.lines > 1 ? (
                          <span className="text-muted-foreground">
                            {" · "}
                            {t("{value0} lines", { value0: change.lines })}
                          </span>
                        ) : null}
                      </p>
                    )}
                    <p className="text-xs text-muted-foreground">
                      {[
                        change.by || t("Unknown"),
                        when.format(new Date(change.at)),
                        t("at {value0}", {
                          value0: clock(change.startOffsetMs),
                        }),
                        undone
                          ? t("undone by {value0}", {
                              value0: change.undoneBy || t("Unknown"),
                            })
                          : null,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                  </div>
                  {undone ? null : (
                    <Button
                      disabled={busyId !== null}
                      onClick={() => void undo(change)}
                      size="sm"
                      variant="ghost"
                    >
                      {busyId === change.id ? (
                        <Spinner data-icon="inline-start" />
                      ) : (
                        <RotateCcw data-icon="inline-start" />
                      )}
                      {t("Undo")}
                    </Button>
                  )}
                </div>
              )
            })
          )}
          {note ? (
            <p className="mt-1 text-muted-foreground" role="status">
              {note}
            </p>
          ) : null}
          {error ? (
            <p className="text-destructive" role="alert">
              {error}
            </p>
          ) : null}
        </DialogBody>
        <DialogFooter>
          <Button
            disabled={busyId !== null}
            onClick={() => onOpenChange(false)}
            variant="secondary"
          >
            {t("Close")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/** Puts right what got stuck: open items, hanging speaker separations, doubled lines. */
export function TranscriptRepairMenu({
  sessionId,
  live,
  speakers,
  onChanged,
  onError,
  onDelete,
  topics = [],
  hasLines,
}: {
  sessionId: string
  live: boolean
  /** Names the speakers in the change history. */
  speakers: TranscriptionSpeaker[]
  /** The agenda: which repairs can apply at all depends on it. */
  topics?: TranscriptionTopic[]
  /** The transcript has lines to search for repeats and to change. */
  hasLines: boolean
  /** Adds “Delete” below the repairs; the menu then holds the header's secondary actions. */
  onDelete?: () => void
  onChanged: () => void
  onError: (message: string) => void
}) {
  const { t } = useTranslations()
  const [busy, setBusy] = useState(false)
  const [repeatsOpen, setRepeatsOpen] = useState(false)
  const [historyOpen, setHistoryOpen] = useState(false)
  const [note, setNote] = useState("")
  // Offer only what can apply: an item can only hang open once no capture runs,
  // and a speaker separation only runs for a finished item with its own transcript.
  const canFinishTopics =
    !live && topics.some((topic) => topic.status === "active")
  const canResetSpeakers = topics.some(
    (topic) => topic.status === "done" && Boolean(topic.transcriptSessionId)
  )
  const hasRepairs = canFinishTopics || canResetSpeakers || hasLines
  const repair = async (action: string) => {
    setBusy(true)
    setNote("")
    try {
      const result = await api.post<{ changed: number }>(
        `/api/v1/transcription/sessions/${sessionId}/repair`,
        { action }
      )
      setNote(
        result.changed > 0
          ? t("{value0} items put right.", { value0: result.changed })
          : t("Nothing needed putting right.")
      )
      onChanged()
      onError("")
    } catch (caught) {
      onError(errorText(caught, t("The repair failed.")))
    } finally {
      setBusy(false)
    }
  }
  if (!hasRepairs && !onDelete) return null
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              aria-label={onDelete ? t("More actions") : t("Repair")}
              disabled={busy}
              size="icon-sm"
              title={note || (onDelete ? t("More actions") : t("Repair"))}
              variant={onDelete ? "secondary" : "ghost"}
            />
          }
        >
          {busy ? <Spinner /> : onDelete ? <Ellipsis /> : <Wrench />}
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-max min-w-64">
          {hasRepairs ? (
            <>
              <DropdownMenuGroup>
                <DropdownMenuLabel>{t("Repair")}</DropdownMenuLabel>
                {canFinishTopics ? (
                  <DropdownMenuItem
                    onClick={() => void repair("finish_open_topics")}
                  >
                    <SquareStop /> {t("Close topics still running")}
                  </DropdownMenuItem>
                ) : null}
                {canResetSpeakers ? (
                  <DropdownMenuItem
                    onClick={() => void repair("reset_stuck_speakers")}
                  >
                    <RotateCcw /> {t("Reset hanging speaker separations")}
                  </DropdownMenuItem>
                ) : null}
                {hasLines ? (
                  <DropdownMenuItem onClick={() => setRepeatsOpen(true)}>
                    <ListX /> {t("Find repeated lines…")}
                  </DropdownMenuItem>
                ) : null}
              </DropdownMenuGroup>
              {hasLines ? (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onClick={() => setHistoryOpen(true)}>
                    <History /> {t("Change history…")}
                  </DropdownMenuItem>
                </>
              ) : null}
            </>
          ) : null}
          {onDelete ? (
            <>
              {hasRepairs ? <DropdownMenuSeparator /> : null}
              <DropdownMenuItem onClick={onDelete} variant="destructive">
                <Trash2 /> {t("Delete")}
              </DropdownMenuItem>
            </>
          ) : null}
          {note ? (
            <>
              <DropdownMenuSeparator />
              <p
                className="px-2 py-1.5 text-xs text-muted-foreground"
                role="status"
              >
                {note}
              </p>
            </>
          ) : null}
        </DropdownMenuContent>
      </DropdownMenu>
      {historyOpen ? (
        <ChangeHistoryDialog
          onChanged={onChanged}
          onOpenChange={setHistoryOpen}
          open
          sessionId={sessionId}
          speakers={speakers}
        />
      ) : null}
      {repeatsOpen ? (
        <RepeatsDialog
          onChanged={onChanged}
          onOpenChange={setRepeatsOpen}
          open
          sessionId={sessionId}
        />
      ) : null}
    </>
  )
}

/** How a live sitting follows its agenda. */
export function TopicDetectionSelect({
  sessionId,
  mode,
  onChange,
  onError,
}: {
  sessionId: string
  mode: TopicDetectionMode
  onChange: (mode: TopicDetectionMode) => void
  onError: (message: string) => void
}) {
  const { t } = useTranslations()
  const [busy, setBusy] = useState(false)
  const items: { value: TopicDetectionMode; label: string }[] = [
    { value: "auto", label: t("Switch topics automatically") },
    { value: "confirm", label: t("Propose, I confirm") },
    { value: "off", label: t("Switch topics by hand") },
  ]
  const choose = async (next: TopicDetectionMode) => {
    if (next === mode) return
    setBusy(true)
    try {
      await api.put(
        `/api/v1/transcription/sessions/${sessionId}/topic-detection`,
        {
          mode: next,
        }
      )
      onChange(next)
      onError("")
    } catch (caught) {
      onError(errorText(caught, t("The setting could not be saved.")))
    } finally {
      setBusy(false)
    }
  }
  return (
    <Select
      disabled={busy}
      items={items}
      onValueChange={(next) => next && void choose(next as TopicDetectionMode)}
      value={mode}
    >
      <SelectTrigger
        aria-label={t("Topic detection")}
        className="h-8 w-56 text-xs"
        title={t("Topic detection")}
      >
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {items.map((item) => (
          <SelectItem key={item.value} value={item.value}>
            {item.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

/** Shown to a workspace admin working on a member's transcription. */
export function SupportAccessBanner({
  until,
  sessionId,
  onEnded,
}: {
  until: string
  sessionId: string
  onEnded: () => void
}) {
  const { t } = useTranslations()
  const organizationId = api.getOrganizationId()
  const [busy, setBusy] = useState(false)
  const time = new Intl.DateTimeFormat(undefined, {
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(until))
  const end = async () => {
    if (!organizationId) return
    setBusy(true)
    try {
      await api.delete(
        `/api/v1/organizations/${organizationId}/admin/transcriptions/${sessionId}/support`
      )
      onEnded()
    } finally {
      setBusy(false)
    }
  }
  return (
    <div
      className="flex flex-wrap items-center gap-2 rounded-lg border border-warning/40 bg-warning/10 px-3 py-2 text-xs"
      role="status"
    >
      <LifeBuoy aria-hidden="true" className="size-4 shrink-0" />
      <span className="flex-1">
        {t(
          "You work on this transcription with support access until {value0}. Its owner sees your changes in the log.",
          { value0: time }
        )}
      </span>
      {organizationId ? (
        <Button
          disabled={busy}
          onClick={() => void end()}
          size="sm"
          variant="ghost"
        >
          <ShieldCheck data-icon="inline-start" /> {t("End support access")}
        </Button>
      ) : null}
    </div>
  )
}
