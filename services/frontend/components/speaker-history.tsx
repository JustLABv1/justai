"use client"

import Link from "next/link"
import { useEffect, useState } from "react"
import { ArrowUpRight, Search } from "lucide-react"
import { useTranslations } from "./locale-provider"
import { Button } from "./panelui/button"
import { Input } from "./panelui/input"
import { Stat } from "./panelui/stat"
import { Spinner } from "./panelui/spinner"
import { Tooltip } from "./panelui/tooltip"
import { api } from "@/lib/api"

type Contribution = {
  sessionId: string
  title: string
  video: boolean
  startMs: number
  endMs: number
  date: string
  text: string
}
type Month = { month: string; contributions: number; speakingMs: number }
type Topic = { title: string; contributions: number; speakingMs: number }
type History = {
  stats: {
    contributions: number
    sessions: number
    speakingMs: number
    words: number
    first?: string | null
    last?: string | null
  }
  timeline: Month[]
  topics: Topic[]
  contributions: Contribution[]
}

const PAGE = 30

/** "2026-11" → every month from the first to the last, gaps filled with 0. */
export function fillMonths(months: Month[]): Month[] {
  if (months.length < 2) return months
  const known = new Map(months.map((m) => [m.month, m]))
  const [fy, fm] = months[0].month.split("-").map(Number)
  const [ly, lm] = months[months.length - 1].month.split("-").map(Number)
  const out: Month[] = []
  for (
    let y = fy, m = fm;
    y < ly || (y === ly && m <= lm);
    m === 12 ? (y++, (m = 1)) : m++
  ) {
    const key = `${y}-${String(m).padStart(2, "0")}`
    out.push(known.get(key) ?? { month: key, contributions: 0, speakingMs: 0 })
    if (out.length > 240) break
  }
  return out
}

/** Where a contribution starts in its transcript. */
export function contributionHref(
  c: Pick<Contribution, "sessionId" | "video" | "startMs">
) {
  return `/${c.video ? "video-transcription" : "live-transcription"}/${encodeURIComponent(c.sessionId)}?at=${Math.max(0, Math.round(c.startMs))}`
}

export function SpeakerHistory({
  profileId,
  scope,
}: {
  profileId: string
  scope: string
}) {
  const { locale } = useTranslations()
  const l = (de: string, en: string) => (locale.startsWith("de") ? de : en)
  const [input, setInput] = useState("")
  const [query, setQuery] = useState("")
  const [history, setHistory] = useState<History & { key: string }>()
  const [more, setMore] = useState<Contribution[]>([])
  const [loadingMore, setLoadingMore] = useState(false)
  const [failed, setFailed] = useState(false)
  const key = `${profileId}|${scope}|${query}`

  useEffect(() => {
    const timer = setTimeout(() => setQuery(input.trim()), 300)
    return () => clearTimeout(timer)
  }, [input])

  useEffect(() => {
    let active = true
    const params = new URLSearchParams({ scope, limit: String(PAGE) })
    if (query) params.set("q", query)
    api
      .get<History>(`/api/v1/speaker-profiles/${profileId}/history?${params}`)
      .then((value) => {
        if (!active) return
        setHistory({ ...value, key })
        setMore([])
        setFailed(false)
      })
      .catch(() => {
        if (active) setFailed(true)
      })
    return () => {
      active = false
    }
  }, [profileId, scope, query, key])

  const current = history?.key === key ? history : undefined
  const items = current ? [...current.contributions, ...more] : []
  const total = current?.stats.contributions ?? 0
  const date = (value?: string | null) =>
    value
      ? new Date(value).toLocaleDateString(locale, {
          day: "numeric",
          month: "short",
          year: "numeric",
        })
      : ""
  const minutes = (ms: number) => {
    const total = Math.round(ms / 60000)
    return total >= 60
      ? `${Math.floor(total / 60)} h ${total % 60} min`
      : `${Math.max(total, ms > 0 ? 1 : 0)} min`
  }

  const loadMore = () => {
    if (!current) return
    setLoadingMore(true)
    const params = new URLSearchParams({
      scope,
      limit: String(PAGE),
      offset: String(items.length),
    })
    if (query) params.set("q", query)
    api
      .get<History>(`/api/v1/speaker-profiles/${profileId}/history?${params}`)
      .then((value) => setMore((list) => [...list, ...value.contributions]))
      .catch(() => setFailed(true))
      .finally(() => setLoadingMore(false))
  }

  const months = fillMonths(current?.timeline ?? [])
  const peak = Math.max(1, ...months.map((m) => m.speakingMs))
  const topicPeak = Math.max(
    1,
    ...(current?.topics ?? []).map((t) => t.speakingMs)
  )
  const monthLabel = (month: string) =>
    new Date(`${month}-01T00:00:00`).toLocaleDateString(locale, {
      month: "short",
      year: "numeric",
    })

  return (
    <div className="space-y-5">
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          aria-label={l("Redebeiträge durchsuchen", "Search contributions")}
          className="pl-9"
          placeholder={l("Was hat die Person gesagt?", "What did they say?")}
          value={input}
          onChange={(event) => setInput(event.target.value)}
        />
      </div>
      {failed && (
        <p className="text-sm text-destructive">
          {l("Historie nicht verfügbar.", "History unavailable.")}
        </p>
      )}
      {!current && !failed && <Spinner />}
      {current && total === 0 && (
        <p className="text-sm text-muted-foreground">
          {query
            ? l("Keine passenden Redebeiträge.", "No matching contributions.")
            : l(
                "Noch keine Redebeiträge in Transkripten, die du lesen kannst.",
                "No contributions yet in transcripts you can read."
              )}
        </p>
      )}
      {current && total > 0 && (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              [l("Redebeiträge", "Contributions"), String(total)],
              [l("Transkripte", "Transcripts"), String(current.stats.sessions)],
              [
                l("Redezeit", "Speaking time"),
                minutes(current.stats.speakingMs),
              ],
              [
                l("Wörter", "Words"),
                current.stats.words.toLocaleString(locale),
              ],
            ].map(([label, value]) => (
              <div key={label} className="rounded-xl bg-muted/50 px-3 py-2.5">
                <Stat.Label>{label}</Stat.Label>
                <Stat.Value className="text-lg tabular-nums">
                  {value}
                </Stat.Value>
              </div>
            ))}
          </div>
          <p className="text-xs text-muted-foreground">
            {current.stats.first === current.stats.last
              ? date(current.stats.first)
              : `${date(current.stats.first)} – ${date(current.stats.last)}`}
          </p>
          {months.length > 1 && (
            <section aria-labelledby="speaker-history-timeline">
              <h3
                id="speaker-history-timeline"
                className="mb-2 text-sm font-medium"
              >
                {l("Redezeit pro Monat", "Speaking time per month")}
              </h3>
              <Tooltip.Provider>
                <div
                  className="flex h-24 items-end gap-0.5 border-b border-border"
                  aria-hidden="true"
                >
                  {months.map((m) => (
                    <Tooltip key={m.month}>
                      <Tooltip.Trigger
                        render={
                          <div className="flex h-full min-w-1 flex-1 items-end" />
                        }
                      >
                        <div
                          className="w-full rounded-t bg-primary/80 transition-colors hover:bg-primary"
                          style={{
                            height: m.speakingMs
                              ? `${Math.max(4, (m.speakingMs / peak) * 100)}%`
                              : 0,
                          }}
                        />
                      </Tooltip.Trigger>
                      <Tooltip.Content>
                        {monthLabel(m.month)} · {m.contributions}{" "}
                        {l("Beiträge", "contributions")} ·{" "}
                        {minutes(m.speakingMs)}
                      </Tooltip.Content>
                    </Tooltip>
                  ))}
                </div>
              </Tooltip.Provider>
              <div className="mt-1 flex justify-between text-[11px] text-muted-foreground">
                <span>{monthLabel(months[0].month)}</span>
                <span>{monthLabel(months[months.length - 1].month)}</span>
              </div>
              <table className="sr-only">
                <caption>
                  {l("Redezeit pro Monat", "Speaking time per month")}
                </caption>
                <tbody>
                  {months.map((m) => (
                    <tr key={m.month}>
                      <th scope="row">{monthLabel(m.month)}</th>
                      <td>{m.contributions}</td>
                      <td>{minutes(m.speakingMs)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          )}
          {current.topics.length > 0 && (
            <section aria-labelledby="speaker-history-topics">
              <h3
                id="speaker-history-topics"
                className="mb-2 text-sm font-medium"
              >
                {l("Themen", "Topics")}
              </h3>
              <ul className="space-y-2">
                {current.topics.map((topic) => (
                  <li key={topic.title} className="text-xs">
                    <div className="flex items-baseline justify-between gap-3">
                      <span className="min-w-0 truncate">{topic.title}</span>
                      <span className="shrink-0 text-muted-foreground tabular-nums">
                        {topic.contributions} · {minutes(topic.speakingMs)}
                      </span>
                    </div>
                    <div className="mt-1 h-1.5 rounded-full bg-muted">
                      <div
                        className="h-full rounded-full bg-primary/80"
                        style={{
                          width: `${Math.max(2, (topic.speakingMs / topicPeak) * 100)}%`,
                        }}
                      />
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          )}
          <section aria-labelledby="speaker-history-contributions">
            <h3
              id="speaker-history-contributions"
              className="mb-2 text-sm font-medium"
            >
              {l("Redebeiträge", "Contributions")}
            </h3>
            <ul className="-mx-2">
              {items.map((c) => (
                <li key={`${c.sessionId}:${c.startMs}`}>
                  <Link
                    href={contributionHref(c)}
                    className="group flex gap-3 rounded-xl px-2 py-2.5 transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:outline-none"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="flex items-baseline gap-2 text-xs text-muted-foreground">
                        <span className="shrink-0 tabular-nums">
                          {date(c.date)}
                        </span>
                        <span className="min-w-0 truncate">{c.title}</span>
                      </span>
                      <span className="mt-0.5 line-clamp-3 block text-sm leading-snug">
                        {c.text}
                      </span>
                    </span>
                    <ArrowUpRight className="mt-0.5 size-4 shrink-0 text-muted-foreground group-hover:text-primary" />
                  </Link>
                </li>
              ))}
            </ul>
            {items.length < total && (
              <Button
                className="mt-2 w-full"
                variant="secondary"
                size="sm"
                disabled={loadingMore}
                onClick={loadMore}
              >
                {loadingMore ? <Spinner /> : l("Mehr laden", "Load more")}
              </Button>
            )}
          </section>
        </>
      )}
    </div>
  )
}
