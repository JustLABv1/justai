"use client"

import { ChevronRight, Mic } from "lucide-react"
import Link from "next/link"
import { useEffect, useState } from "react"

import { ProtocolBrowser } from "@/components/bundestag-protocol-import"
import { useTranslations } from "@/components/locale-provider"
import { Badge } from "@/components/panelui/badge"
import { Button } from "@/components/panelui/button"
import { Card } from "@/components/panelui/card"
import { Spinner } from "@/components/panelui/spinner"
import { SectionHeading } from "@/components/section-heading"
import { TopicIcon } from "@/components/topic-icons"
import { TopicSubscriptionsButton } from "@/components/topic-subscriptions"
import { api } from "@/lib/api"
import type { VideoTranscriptionLibraryPage } from "@/lib/video-transcription-library"
import { workspacePath } from "@/lib/workspace-routes"

/** Where a new Bundestag recording is set up: the live session wizard. */
const recordSittingPath = "/live-transcription?create=1"

/**
 * The Bundestag in one place: find past debates by topic or speaker and open them
 * from the official protocols, see what is coming and record it, and get back to the
 * sittings already captured or imported.
 */
export function BundestagView() {
  const { t } = useTranslations()
  return (
    <section
      aria-labelledby="bundestag-title"
      className="mx-auto flex w-full max-w-7xl flex-col gap-6"
    >
      <SectionHeading
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <TopicSubscriptionsButton />
            <Button render={<Link href={recordSittingPath} />}>
              <Mic data-icon="inline-start" /> {t("Record a sitting")}
            </Button>
          </div>
        }
        description={t(
          "Find past debates by topic or speaker, open sittings from their official protocols and record the coming ones."
        )}
        id="bundestag-title"
        title={t("Bundestag")}
      />
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <Card className="min-w-0 p-5">
          <ProtocolBrowser />
        </Card>
        <div className="flex min-w-0 flex-col gap-6">
          <MySittings />
          <UpcomingSittings />
        </div>
      </div>
    </section>
  )
}

type UpcomingSitting = {
  number: number
  startAt: string
  endAt: string
  items: { key: string; label: string; title: string; startAt: string }[]
}

function useLoaded<T>(path: string) {
  const [state, setState] = useState<{
    data: T | null
    error: string
  } | null>(null)
  useEffect(() => {
    let cancelled = false
    api
      .get<T>(path)
      .then((data) => {
        if (!cancelled) setState({ data, error: "" })
      })
      .catch((caught) => {
        if (!cancelled)
          setState({
            data: null,
            error: caught instanceof Error ? caught.message : "",
          })
      })
    return () => {
      cancelled = true
    }
  }, [path])
  return state
}

/** The sittings of the published plan that are still to come. */
function UpcomingSittings() {
  const { t, locale } = useTranslations()
  const state = useLoaded<{ sittings: UpcomingSitting[] }>(
    "/api/v1/transcription/bundestag/upcoming"
  )
  const day = new Intl.DateTimeFormat(locale, {
    weekday: "short",
    day: "numeric",
    month: "short",
  })
  const time = new Intl.DateTimeFormat(locale, {
    hour: "2-digit",
    minute: "2-digit",
  })
  const sittings = state?.data?.sittings.slice(0, 6) ?? []
  return (
    <Card className="gap-0 p-0">
      <h2 className="px-4 pt-4 pb-2 text-sm font-medium">
        {t("Coming sittings")}
      </h2>
      {state === null ? (
        <p className="flex items-center gap-2 px-4 pb-4 text-sm text-muted-foreground">
          <Spinner /> {t("Loading the plan…")}
        </p>
      ) : state.error ? (
        <p className="px-4 pb-4 text-sm text-muted-foreground">
          {t("The plan of the coming sittings could not be loaded.")}
        </p>
      ) : sittings.length === 0 ? (
        <p className="px-4 pb-4 text-sm text-muted-foreground">
          {t("No sitting is planned at the moment.")}
        </p>
      ) : (
        <ul className="divide-y divide-border/60">
          {sittings.map((sitting) => (
            <li key={sitting.number}>
              <details className="group">
                <summary className="flex cursor-pointer list-none items-center gap-2 px-4 py-2.5 text-sm hover:bg-muted/40 [&::-webkit-details-marker]:hidden">
                  <ChevronRight
                    aria-hidden="true"
                    className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-90"
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium">
                      {t("{value0}. sitting", { value0: sitting.number })}
                    </span>
                    <span className="block text-xs text-muted-foreground">
                      {day.format(new Date(sitting.startAt))} ·{" "}
                      {time.format(new Date(sitting.startAt))}–
                      {time.format(new Date(sitting.endAt))} ·{" "}
                      {t("{value0} agenda items", {
                        value0: sitting.items.length,
                      })}
                    </span>
                  </span>
                </summary>
                <div className="flex flex-col gap-2 px-4 pb-3">
                  <ul className="flex flex-col gap-1.5 rounded-lg bg-muted/40 p-3 text-xs">
                    {sitting.items.map((item) => (
                      <li className="flex gap-2" key={item.key}>
                        <span className="w-11 shrink-0 text-muted-foreground tabular-nums">
                          {time.format(new Date(item.startAt))}
                        </span>
                        <span className="min-w-0">
                          <span className="font-medium">{item.label}</span>{" "}
                          {item.title}
                        </span>
                      </li>
                    ))}
                  </ul>
                  <Button
                    className="self-start"
                    render={<Link href={recordSittingPath} />}
                    size="sm"
                    variant="secondary"
                  >
                    <Mic data-icon="inline-start" /> {t("Record")}
                  </Button>
                </div>
              </details>
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}

/** The sittings captured live or imported from a protocol, newest first. */
function MySittings() {
  const { t, locale } = useTranslations()
  const state = useLoaded<VideoTranscriptionLibraryPage>(
    "/api/v1/transcription/live-library?source=bundestag&status=all&page=1&pageSize=6"
  )
  const date = new Intl.DateTimeFormat(locale, {
    day: "numeric",
    month: "short",
    year: "numeric",
  })
  const items = state?.data?.items ?? []
  return (
    <Card className="gap-0 p-0">
      <div className="flex items-center justify-between gap-2 px-4 pt-4 pb-2">
        <h2 className="text-sm font-medium">{t("My sittings")}</h2>
        {state?.data && state.data.total > items.length ? (
          <Link
            className="text-xs text-primary hover:underline"
            href="/live-transcription?source=streams"
          >
            {t("Show all")}
          </Link>
        ) : null}
      </div>
      {state === null ? (
        <p className="flex items-center gap-2 px-4 pb-4 text-sm text-muted-foreground">
          <Spinner /> {t("Loading…")}
        </p>
      ) : items.length === 0 ? (
        <p className="px-4 pb-4 text-sm text-muted-foreground">
          {t(
            "Sittings you record or open from a protocol appear here, with their topics."
          )}
        </p>
      ) : (
        <ul className="divide-y divide-border/60">
          {items.map((item) => (
            <li key={item.id}>
              <Link
                className="flex items-start gap-2 px-4 py-2.5 text-sm hover:bg-muted/40 focus-visible:bg-muted/40 focus-visible:outline-none"
                href={workspacePath("transcription", null, item.id)}
                prefetch={false}
              >
                <span className="min-w-0 flex-1">
                  <span className="line-clamp-2 font-medium">{item.title}</span>
                  <span className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-xs text-muted-foreground">
                    <span>{date.format(new Date(item.createdAt))}</span>
                    {item.topicsTotal ? (
                      <span className="inline-flex items-center gap-1">
                        <span aria-hidden="true">·</span>
                        <TopicIcon aria-hidden="true" className="size-3" />
                        {t("{value0} topics", { value0: item.topicsTotal })}
                      </span>
                    ) : null}
                  </span>
                </span>
                {item.status === "live" ? (
                  <Badge dot size="sm" variant="info">
                    {t("Live")}
                  </Badge>
                ) : null}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}
