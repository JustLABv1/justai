"use client"

import { ExternalLink, FileText, Search } from "lucide-react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useEffect, useState } from "react"

import { useBundestagEnabled } from "@/components/platform-config"
import { useTranslations } from "@/components/locale-provider"
import { Badge } from "@/components/panelui/badge"
import { Button } from "@/components/panelui/button"
import { Chip } from "@/components/panelui/chip"
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/panelui/dialog"
import { Input } from "@/components/panelui/input"
import { Spinner } from "@/components/panelui/spinner"
import { api } from "@/lib/api"
import {
  filterProtocolSittings,
  isTopicSearch,
  protocolSearchPath,
  speakerSummary,
  type ProtocolSearchHit,
  type ProtocolSearchResult,
  type ProtocolImportResult,
  type ProtocolList,
  type ProtocolPreview,
  type ProtocolSitting,
} from "@/lib/bundestag-protocols"
import { workspacePath } from "@/lib/workspace-routes"

function errorMessage(caught: unknown, fallback: string) {
  return caught instanceof Error && caught.message ? caught.message : fallback
}

/** Identifies what is being opened, to show its spinner. */
export function protocolOpenKey(
  wahlperiode: number,
  number: number,
  topicKey?: string
) {
  return `${wahlperiode}/${number}/${topicKey ?? ""}`
}

/**
 * Opens a past sitting, or one of its agenda items, from its protocol: imports it
 * (or finds the earlier import) and navigates to it.
 */
export function useOpenProtocol(
  onOpened?: () => void,
  onError?: (message: string) => void
) {
  const { t } = useTranslations()
  const router = useRouter()
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState("")

  const open = async (
    wahlperiode: number,
    number: number,
    topicKey?: string
  ) => {
    setBusy(protocolOpenKey(wahlperiode, number, topicKey))
    setError("")
    try {
      const result = await api.post<ProtocolImportResult>(
        `/api/v1/transcription/bundestag/protocols/${wahlperiode}/${number}/import`,
        {}
      )
      let sessionId = result.sessionId
      const topic = topicKey
        ? result.topics.find((item) => item.key === topicKey)
        : undefined
      if (topicKey && !topic) {
        throw new Error(
          t("The official text for this topic could not be found.")
        )
      }
      if (topic) {
        sessionId = (
          await api.post<{ sessionId: string }>(
            `/api/v1/transcription/topics/${topic.id}/transcript-session`,
            {}
          )
        ).sessionId
      }
      onOpened?.()
      router.push(workspacePath("bundestag", null, sessionId))
    } catch (caught) {
      const message = errorMessage(
        caught,
        t("The sitting could not be imported.")
      )
      setError(message)
      onError?.(message)
      setBusy(null)
    }
  }

  return { busy, error, setError, open }
}

/**
 * The published plenary protocols: search them by topic, speaker, sitting number or
 * date, or browse an electoral term's sittings. A sitting opens in a preview; agenda
 * items found by the search open directly.
 */
export function ProtocolBrowser() {
  const { t, locale } = useTranslations()
  const [term, setTerm] = useState<number | null>(null)
  const [list, setList] = useState<{
    term: number | null
    data: ProtocolList | null
    error: string
  } | null>(null)
  const [query, setQuery] = useState("")
  const [selected, setSelected] = useState<ProtocolSitting | null>(null)
  const { busy, error, open } = useOpenProtocol()
  const topicSearch = useProtocolSearch(query)

  useEffect(() => {
    let cancelled = false
    const params = term ? `?wahlperiode=${term}` : ""
    api
      .get<ProtocolList>(`/api/v1/transcription/bundestag/protocols${params}`)
      .then((data) => {
        if (!cancelled) setList({ term, data, error: "" })
      })
      .catch((caught) => {
        if (!cancelled)
          setList({
            term,
            data: null,
            error: errorMessage(
              caught,
              t("The list of protocols could not be loaded.")
            ),
          })
      })
    return () => {
      cancelled = true
    }
  }, [term, t])

  const loading = list === null || list.term !== term
  const data = loading ? null : list.data
  const terms = data?.wahlperioden ?? list?.data?.wahlperioden ?? []
  const activeTerm = term ?? data?.wahlperiode ?? terms[0] ?? null
  const sittings = filterProtocolSittings(data?.sittings ?? [], query, locale)
  const formatDate = useSittingDate()

  return (
    <div className="flex flex-col gap-4">
      <Input.Group className="w-full">
        <Input.Addon>
          <Search aria-hidden="true" />
        </Input.Addon>
        <Input
          aria-label={t("Search debates")}
          autoFocus
          onChange={(event) => setQuery(event.target.value)}
          placeholder={t("Topic, speaker, number or date")}
          value={query}
        />
      </Input.Group>
      {error ? (
        <p
          className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive"
          role="alert"
        >
          {error}
        </p>
      ) : null}
      {topicSearch.active ? (
        <section aria-label={t("Debates")} className="flex flex-col gap-2">
          <h3 className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
            {t("Debates")}
          </h3>
          <ProtocolSearchResults
            busy={busy}
            // A date search ("März 2024") finds sittings, not topics.
            emptyText={sittings.length > 0 ? "" : undefined}
            onOpen={(hit) => void open(hit.wahlperiode, hit.number, hit.key)}
            search={topicSearch}
          />
        </section>
      ) : null}
      <section
        aria-label={t("Published protocols")}
        className="flex flex-col gap-2"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
            {t("Sittings")}
          </h3>
          {terms.length > 1 ? (
            <Chip.Group
              aria-label={t("Electoral term")}
              multiple={false}
              onValueChange={(value) => {
                const next = Number(value[0])
                if (Number.isFinite(next) && next > 0) setTerm(next)
              }}
              value={activeTerm ? [String(activeTerm)] : []}
            >
              {terms.map((value) => (
                <Chip
                  color="primary"
                  key={value}
                  size="sm"
                  value={String(value)}
                >
                  {t("{value0}. term", { value0: value })}
                </Chip>
              ))}
            </Chip.Group>
          ) : null}
        </div>
        {loading ? (
          <p className="flex items-center gap-2 py-6 text-sm text-muted-foreground">
            <Spinner /> {t("Loading the published protocols…")}
          </p>
        ) : list?.error ? (
          <p className="text-sm text-destructive" role="alert">
            {list.error}
          </p>
        ) : sittings.length === 0 ? (
          <p className="rounded-lg bg-muted/40 p-3 text-sm text-muted-foreground">
            {t("No published protocol matches.")}
          </p>
        ) : (
          <ul className="flex max-h-[26rem] flex-col divide-y divide-border/60 overflow-auto rounded-lg bg-muted/40">
            {sittings.map((sitting) => (
              <li key={`${sitting.wahlperiode}-${sitting.number}`}>
                <button
                  className="flex w-full items-center gap-3 px-3 py-2 text-left text-sm hover:bg-muted focus-visible:bg-muted focus-visible:outline-none"
                  onClick={() => setSelected(sitting)}
                  type="button"
                >
                  <span className="w-12 shrink-0 font-medium tabular-nums">
                    {sitting.number}.
                  </span>
                  <span className="min-w-0 flex-1 truncate">
                    {formatDate(sitting.date) ||
                      t("{value0}. sitting", { value0: sitting.number })}
                  </span>
                  {sitting.sessionId ? (
                    <Badge size="sm" variant="success">
                      {t("Imported")}
                    </Badge>
                  ) : null}
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
      {selected ? (
        <ProtocolSittingDialog
          onClose={() => setSelected(null)}
          sitting={selected}
        />
      ) : null}
    </div>
  )
}

/** "Do., 27. November 2026" for a YYYY-MM-DD date. */
function useSittingDate() {
  const { locale } = useTranslations()
  const formatter = new Intl.DateTimeFormat(locale, {
    weekday: "short",
    day: "numeric",
    month: "long",
    year: "numeric",
  })
  return (value: string) =>
    value ? formatter.format(new Date(`${value}T12:00:00`)) : ""
}

/** A sitting's agenda from its protocol, to open whole or item by item. */
function ProtocolSittingDialog({
  sitting,
  onClose,
}: {
  sitting: ProtocolSitting
  onClose: () => void
}) {
  const { t } = useTranslations()
  const { busy, error, open } = useOpenProtocol(onClose)
  const formatDate = useSittingDate()
  return (
    <Dialog
      open
      onOpenChange={(next) => {
        if (!next && !busy) onClose()
      }}
    >
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>
            {t("{value0}. sitting", { value0: sitting.number })}
          </DialogTitle>
          <DialogDescription>{formatDate(sitting.date)}</DialogDescription>
        </DialogHeader>
        <DialogBody>
          {error ? (
            <p
              className="mb-3 rounded-lg bg-destructive/10 p-3 text-sm text-destructive"
              role="alert"
            >
              {error}
            </p>
          ) : null}
          <ProtocolPreviewPanel
            busy={busy}
            onImport={(topicKey) =>
              void open(sitting.wahlperiode, sitting.number, topicKey)
            }
            sitting={sitting}
          />
        </DialogBody>
        <DialogFooter>
          <Button disabled={Boolean(busy)} onClick={onClose} variant="ghost">
            {t("Close")}
          </Button>
          <Button
            disabled={Boolean(busy)}
            onClick={() => void open(sitting.wahlperiode, sitting.number)}
          >
            {busy === protocolOpenKey(sitting.wahlperiode, sitting.number) ? (
              <Spinner data-icon="inline-start" />
            ) : (
              <FileText data-icon="inline-start" />
            )}
            {sitting.sessionId ? t("Open sitting") : t("Import whole sitting")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function ProtocolPreviewPanel({
  sitting,
  busy,
  onImport,
}: {
  sitting: ProtocolSitting
  busy: string | null
  onImport: (topicKey: string) => void
}) {
  const { t, locale } = useTranslations()
  const [state, setState] = useState<{
    key: string
    preview: ProtocolPreview | null
    error: string
  } | null>(null)
  const key = `${sitting.wahlperiode}/${sitting.number}`

  useEffect(() => {
    let cancelled = false
    api
      .get<ProtocolPreview>(`/api/v1/transcription/bundestag/protocols/${key}`)
      .then((preview) => {
        if (!cancelled) setState({ key, preview, error: "" })
      })
      .catch((caught) => {
        if (!cancelled)
          setState({
            key,
            preview: null,
            error: errorMessage(
              caught,
              t("The protocol of this sitting could not be loaded.")
            ),
          })
      })
    return () => {
      cancelled = true
    }
  }, [key, t])

  if (state?.key !== key)
    return (
      <p className="flex items-center gap-2 py-6 text-sm text-muted-foreground">
        <Spinner /> {t("Reading the protocol…")}
      </p>
    )
  if (!state.preview)
    return (
      <p className="text-sm text-destructive" role="alert">
        {state.error}
      </p>
    )
  const preview = state.preview
  const time = new Intl.DateTimeFormat(locale, {
    hour: "2-digit",
    minute: "2-digit",
  })

  return (
    <div className="flex flex-col gap-3">
      <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground">
        <span>
          {time.format(new Date(preview.startAt))}–
          {time.format(new Date(preview.endAt))}
        </span>
        <span aria-hidden="true">·</span>
        <span>{t("{value0} speakers", { value0: preview.speakerCount })}</span>
        <span aria-hidden="true">·</span>
        <span>
          {t("{value0} agenda items", { value0: preview.items.length })}
        </span>
        <a
          className="inline-flex items-center gap-1 text-primary hover:underline sm:ml-auto"
          href={preview.sourceUrl}
          rel="noopener noreferrer"
          target="_blank"
        >
          {t("Plenary protocol {value0}", {
            value0: `${preview.wahlperiode}/${preview.number}`,
          })}
          <ExternalLink aria-hidden="true" className="size-3.5" />
        </a>
      </p>
      <ul
        aria-label={t("Agenda items")}
        className="flex max-h-[22rem] flex-col divide-y divide-border/60 overflow-auto rounded-lg bg-muted/40"
      >
        {preview.items.map((item) => (
          <li
            className="flex items-start gap-3 px-3 py-2.5 text-sm"
            key={item.key}
          >
            <div className="min-w-0 flex-1">
              <span className="block font-medium">{item.title}</span>
              <span className="block text-xs text-muted-foreground">
                {item.label}
                {item.speeches > 0
                  ? ` · ${t("{value0} speeches", { value0: item.speeches })}`
                  : ""}
              </span>
            </div>
            <Button
              aria-label={t("Open {value0}", { value0: item.label })}
              className="shrink-0"
              disabled={Boolean(busy)}
              onClick={() => onImport(item.key)}
              size="sm"
              variant="secondary"
            >
              {busy ===
              protocolOpenKey(sitting.wahlperiode, sitting.number, item.key) ? (
                <Spinner data-icon="inline-start" />
              ) : null}
              {t("Open item")}
            </Button>
          </li>
        ))}
      </ul>
      <p className="text-xs text-muted-foreground">
        {t(
          "The protocol is the edited official record. It has no timestamps, so times in the transcript are estimated from the length of each passage."
        )}
      </p>
    </div>
  )
}

type ProtocolSearchState = {
  active: boolean
  loading: boolean
  error: string
  result: ProtocolSearchResult | null
}

/** Searches the agenda items of past sittings, shortly after typing stops. */
export function useProtocolSearch(
  query: string,
  keywords: string[] = []
): ProtocolSearchState {
  const { t } = useTranslations()
  const active = isTopicSearch(query) || keywords.length > 0
  const path = active
    ? protocolSearchPath(isTopicSearch(query) ? query : "", keywords)
    : ""
  const [state, setState] = useState<{
    path: string
    result: ProtocolSearchResult | null
    error: string
  } | null>(null)
  useEffect(() => {
    if (!path) return
    let cancelled = false
    const timer = window.setTimeout(() => {
      api
        .get<ProtocolSearchResult>(path)
        .then((result) => {
          if (!cancelled) setState({ path, result, error: "" })
        })
        .catch((caught) => {
          if (!cancelled)
            setState({
              path,
              result: null,
              error: errorMessage(caught, t("The search failed.")),
            })
        })
    }, 350)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [path, t])
  if (!active) return { active, loading: false, error: "", result: null }
  if (state?.path !== path)
    return { active, loading: true, error: "", result: null }
  return { active, loading: false, error: state.error, result: state.result }
}

/** Agenda items of past sittings that match a search, each ready to open. */
export function ProtocolSearchResults({
  search,
  busy,
  onOpen,
  limit,
  emptyText,
}: {
  search: ProtocolSearchState
  busy: string | null
  onOpen: (hit: ProtocolSearchHit) => void
  limit?: number
  emptyText?: string
}) {
  const { t, locale } = useTranslations()
  const dateFormatter = new Intl.DateTimeFormat(locale, {
    day: "numeric",
    month: "short",
    year: "numeric",
  })
  if (search.loading)
    return (
      <p className="flex items-center gap-2 py-2 text-sm text-muted-foreground">
        <Spinner /> {t("Searching past debates…")}
      </p>
    )
  if (search.error)
    return (
      <p className="text-sm text-destructive" role="alert">
        {search.error}
      </p>
    )
  const result = search.result
  if (!result) return null
  const items = limit ? result.items.slice(0, limit) : result.items
  const partial = result.indexedSittings < result.listedSittings
  return (
    <div className="flex flex-col gap-2">
      {items.length === 0 ? (
        emptyText === "" ? null : (
          <p className="rounded-lg bg-muted/40 p-3 text-sm text-muted-foreground">
            {emptyText ?? t("No past debate matches.")}
          </p>
        )
      ) : (
        <ul
          aria-label={t("Past debates")}
          className="flex max-h-[22rem] flex-col divide-y divide-border/60 overflow-auto rounded-lg bg-muted/40"
        >
          {items.map((hit) => (
            <li
              className="flex items-start gap-3 px-3 py-2.5 text-sm"
              key={`${hit.wahlperiode}-${hit.number}-${hit.key}`}
            >
              <div className="min-w-0 flex-1">
                <span className="line-clamp-2 font-medium">{hit.title}</span>
                <span className="block text-xs text-muted-foreground">
                  {[
                    hit.label,
                    t("{value0}. sitting", { value0: hit.number }),
                    hit.date
                      ? dateFormatter.format(new Date(`${hit.date}T12:00:00`))
                      : "",
                    speakerSummary(hit.speakers),
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              </div>
              {hit.sessionId ? (
                <Badge className="mt-0.5 shrink-0" size="sm" variant="success">
                  {t("Imported")}
                </Badge>
              ) : null}
              <Button
                aria-label={t("Open {value0}", { value0: hit.title })}
                className="shrink-0"
                disabled={Boolean(busy)}
                onClick={() => onOpen(hit)}
                size="sm"
                variant="secondary"
              >
                {busy ===
                protocolOpenKey(hit.wahlperiode, hit.number, hit.key) ? (
                  <Spinner data-icon="inline-start" />
                ) : null}
                {t("Open item")}
              </Button>
            </li>
          ))}
        </ul>
      )}
      {partial ? (
        <p className="text-xs text-muted-foreground">
          {t(
            "{value0} of {value1} sittings can be searched so far. JustAI adds the others in the background.",
            { value0: result.indexedSittings, value1: result.listedSittings }
          )}
        </p>
      ) : null}
    </div>
  )
}

/**
 * Past debates on a subscription's keywords, below its upcoming matches: what the
 * Bundestag already said about the topic, ready to open from the protocol.
 */
export function PastDebates({
  keywords,
  onOpened,
}: {
  keywords: string[]
  onOpened?: () => void
}) {
  const { t } = useTranslations()
  const search = useProtocolSearch("", keywords)
  const { busy, error, open } = useOpenProtocol(onOpened)
  return (
    <div className="flex flex-col gap-2">
      <p className="text-xs font-medium text-muted-foreground">
        {t("Earlier debates")}
      </p>
      {error ? (
        <p className="text-sm text-destructive" role="alert">
          {error}
        </p>
      ) : null}
      <ProtocolSearchResults
        busy={busy}
        emptyText={t("No earlier debate in the published protocols matches.")}
        limit={5}
        onOpen={(hit) => void open(hit.wahlperiode, hit.number, hit.key)}
        search={search}
      />
    </div>
  )
}

type TopicProtocolAvailability =
  | { available: false }
  | { available: true; wahlperiode: number; number: number; topicKey: string }

export function TopicProtocolImportAction({
  sessionId,
  onError,
}: {
  sessionId: string
  onError: (message: string) => void
}) {
  const { t } = useTranslations()
  const enabled = useBundestagEnabled()
  const { busy, open } = useOpenProtocol(undefined, onError)
  const [match, setMatch] = useState<{
    sessionId: string
    protocol: TopicProtocolAvailability
  } | null>(null)

  useEffect(() => {
    if (!enabled) return
    let cancelled = false
    api
      .get<TopicProtocolAvailability>(
        `/api/v1/transcription/sessions/${sessionId}/topic-protocol`
      )
      .then((protocol) => {
        if (!cancelled) setMatch({ sessionId, protocol })
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [enabled, sessionId])

  const protocol = match?.sessionId === sessionId ? match.protocol : null
  if (!enabled || !protocol?.available) return null

  return (
    <Button
      disabled={Boolean(busy)}
      onClick={() =>
        void open(protocol.wahlperiode, protocol.number, protocol.topicKey)
      }
      size="sm"
      variant="secondary"
    >
      {busy ? (
        <Spinner data-icon="inline-start" />
      ) : (
        <FileText data-icon="inline-start" />
      )}
      {t("Import official protocol")}
    </Button>
  )
}

type ProtocolLinkState = {
  eligible: boolean
  wahlperiode?: number
  number?: number
  link?: {
    status: "waiting" | "linked" | "unaligned" | "failed"
    wahlperiode: number
    number: number
    protocolSessionId?: string
    alignedLines: number
    totalLines: number
    wordErrorRate?: number
    comparedWords: number
    namedSpeakers: number
    checkedAt: string
  }
}

/**
 * The official protocol of a recorded sitting: JustAI links it once published, takes
 * the speakers' names from it and measures how closely the transcript follows it.
 */
export function ProtocolLinkCard({
  sessionId,
  capturing,
}: {
  sessionId: string
  capturing: boolean
}) {
  const { t, locale } = useTranslations()
  const [state, setState] = useState<{
    sessionId: string
    data: ProtocolLinkState | null
  } | null>(null)
  const [checking, setChecking] = useState(false)
  const [error, setError] = useState("")

  useEffect(() => {
    let cancelled = false
    api
      .get<ProtocolLinkState>(
        `/api/v1/transcription/sessions/${sessionId}/protocol`
      )
      .then((data) => {
        if (!cancelled) setState({ sessionId, data })
      })
      .catch(() => {
        if (!cancelled) setState({ sessionId, data: null })
      })
    return () => {
      cancelled = true
    }
  }, [sessionId])

  const data = state?.sessionId === sessionId ? state.data : null
  if (!data?.eligible) return null
  const link = data.link
  const term = link?.wahlperiode ?? data.wahlperiode
  const number = link?.number ?? data.number
  const name = t("Plenary protocol {value0}", { value0: `${term}/${number}` })
  const percent = new Intl.NumberFormat(locale, {
    style: "percent",
    maximumFractionDigits: 0,
  })

  const check = async () => {
    setChecking(true)
    setError("")
    try {
      const result = await api.post<ProtocolLinkState>(
        `/api/v1/transcription/sessions/${sessionId}/protocol`,
        {}
      )
      setState({ sessionId, data: result })
    } catch (caught) {
      setError(errorMessage(caught, t("The protocol could not be checked.")))
    } finally {
      setChecking(false)
    }
  }

  let title: string
  let detail: string
  if (link?.status === "linked") {
    title = t("Official protocol linked")
    detail = [
      name,
      link.namedSpeakers > 0
        ? t("{value0} speaker names taken over", {
            value0: link.namedSpeakers,
          })
        : "",
      link.wordErrorRate !== undefined
        ? t("transcript differs from the official text in {value0} of words", {
            value0: percent.format(link.wordErrorRate),
          })
        : "",
    ]
      .filter(Boolean)
      .join(" · ")
  } else if (link?.status === "unaligned") {
    title = t("Official protocol linked")
    detail = t(
      "{value0} is linked, but the transcript could not be matched to its text, so names and times were not taken over.",
      { value0: name }
    )
  } else if (link?.status === "failed") {
    title = t("Official protocol")
    detail = t("{value0} could not be read.", { value0: name })
  } else {
    title = t("Official protocol")
    detail = t(
      "{value0} is not published yet. It usually follows a day or two after the sitting; JustAI links it automatically, names the speakers from it and moves the official text onto this recording's times.",
      { value0: name }
    )
  }

  return (
    <div className="flex flex-wrap items-center gap-3 rounded-lg bg-muted/40 px-4 py-3">
      <span className="grid size-9 shrink-0 place-items-center rounded-md bg-primary/10 text-primary">
        <FileText aria-hidden="true" className="size-4" />
      </span>
      <div className="min-w-0 flex-[1_1_14rem]">
        <p className="font-medium">{title}</p>
        <p className="text-xs text-muted-foreground">{detail}</p>
        {link?.status === "linked" && link.wordErrorRate !== undefined ? (
          <p className="mt-1 text-xs text-muted-foreground">
            {t(
              "The protocol smooths slips of the tongue and filler words, so part of the difference is intended. Measured over {value0} words.",
              { value0: link.comparedWords }
            )}
          </p>
        ) : null}
        {error ? (
          <p className="mt-1 text-xs text-destructive" role="alert">
            {error}
          </p>
        ) : null}
      </div>
      {link?.protocolSessionId ? (
        <Button
          className="ml-auto"
          render={
            <Link
              href={workspacePath("bundestag", null, link.protocolSessionId)}
            />
          }
          size="sm"
          variant="secondary"
        >
          {t("Open official text")}
        </Button>
      ) : (
        <Button
          className="ml-auto"
          disabled={checking || capturing}
          onClick={() => void check()}
          size="sm"
          variant="secondary"
        >
          {checking ? <Spinner data-icon="inline-start" /> : null}
          {t("Check now")}
        </Button>
      )}
    </div>
  )
}
