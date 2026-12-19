"use client"

import { ChevronDown, Landmark } from "lucide-react"
import Link from "next/link"
import { Fragment, useState } from "react"

import {
  LiveSessionRow,
  LiveSessionStatus,
  spokenDuration,
} from "@/components/live-transcription-list"
import { useTranslations } from "@/components/locale-provider"
import { Badge } from "@/components/panelui/badge"
import { Button } from "@/components/panelui/button"
import { Card } from "@/components/panelui/card"
import { cn } from "@/lib/utils"
import {
  isProtocolSession,
  libraryItemDate,
  liveLibraryGroups,
  sittingsOf,
  type LiveLibraryGroupKey,
  type VideoTranscriptionLibraryItem,
} from "@/lib/video-transcription-library"
import { workspacePath } from "@/lib/workspace-routes"

/**
 * The Bundestag's "My sittings": one row per sitting with its date, the versions it
 * has (live capture, protocol) and what is in it. The versions, with their own status
 * and actions, and the topic transcripts fold out below.
 */
export function BundestagSittingList({
  items,
  selecting,
  selectedIds,
  onToggleSelected,
  onChanged,
}: {
  items: VideoTranscriptionLibraryItem[]
  selecting: boolean
  selectedIds: string[]
  onToggleSelected: (id: string) => void
  onChanged: () => void
}) {
  const { t, locale } = useTranslations()
  const [open, setOpen] = useState<string[]>([])
  const sittings = sittingsOf(items)
  const byKey = new Map(sittings.map((sitting) => [sitting.key, sitting]))
  const groups = liveLibraryGroups(
    sittings.map((sitting) => sitting.representative)
  )
  const monthFormatter = new Intl.DateTimeFormat(locale, {
    month: "long",
    year: "numeric",
  })
  const dateFormatter = new Intl.DateTimeFormat(locale, {
    weekday: "short",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  })
  const groupLabel = (key: LiveLibraryGroupKey) => {
    switch (key) {
      case "now":
        return t("Live now")
      case "scheduled":
        return t("Scheduled")
      case "today":
        return t("Today")
      case "yesterday":
        return t("Yesterday")
      case "week":
        return t("Earlier this week")
      default: {
        const [year, month] = key.slice("month:".length).split("-")
        return monthFormatter.format(new Date(Number(year), Number(month) - 1))
      }
    }
  }
  const versionLabel = (item: VideoTranscriptionLibraryItem) =>
    isProtocolSession(item) ? t("Plenary protocol") : t("Live recording")
  // One badge per kind of version. It links to that version when the sitting
  // has several and the kind is unambiguous; two captures fold out instead.
  const versionLinks = (versions: VideoTranscriptionLibraryItem[]) =>
    versions
      .map(versionLabel)
      .filter((label, index, all) => all.indexOf(label) === index)
      .map((label) => {
        const matching = versions.filter((item) => versionLabel(item) === label)
        return {
          label,
          item:
            versions.length > 1 && matching.length === 1
              ? matching[0]
              : undefined,
        }
      })

  return (
    <div className="flex flex-col gap-6" data-justy="sitting-open">
      {groups.map((group) => (
        <section
          aria-labelledby={`sitting-group-${group.key}`}
          className="flex flex-col gap-2"
          key={group.key}
        >
          <h2
            className="flex items-center gap-2 px-1 text-xs font-medium tracking-wide text-muted-foreground uppercase"
            id={`sitting-group-${group.key}`}
          >
            {group.key === "now" ? (
              <span
                aria-hidden="true"
                className="size-2 rounded-full bg-primary motion-safe:animate-pulse"
              />
            ) : null}
            {groupLabel(group.key)}
          </h2>
          <Card className="gap-0 overflow-hidden p-0">
            <ul className="divide-y divide-border/60">
              {group.items.map((representative) => {
                const sitting = byKey.get(representative.id)
                if (!sitting) return null
                if (sitting.number === null)
                  return (
                    <LiveSessionRow
                      groupKey={group.key}
                      item={sitting.primary}
                      key={sitting.key}
                      onChanged={onChanged}
                      onToggleSelected={onToggleSelected}
                      selected={selectedIds.includes(sitting.primary.id)}
                      selecting={selecting}
                      sessionView="bundestag"
                    />
                  )
                const { primary, versions } = sitting
                const topicTranscripts = versions.flatMap(
                  (item) => item.children ?? []
                )
                const foldable = versions.length > 1 || topicTranscripts.length
                const expanded = selecting || open.includes(sitting.key)
                const live = ["live", "paused"].includes(representative.status)
                const topics =
                  primary.topicsTotal && primary.topicsTotal > 0
                    ? primary.status === "completed" &&
                      primary.topicsDone === primary.topicsTotal
                      ? t(
                          primary.topicsTotal === 1
                            ? "1 topic"
                            : "{value0} topics",
                          { value0: primary.topicsTotal }
                        )
                      : t("{value0} of {value1} topics", {
                          value0: primary.topicsDone ?? 0,
                          value1: primary.topicsTotal,
                        })
                    : ""
                const meta = [
                  spokenDuration(primary.durationMs, t),
                  primary.speakerCount
                    ? primary.speakerCount === 1
                      ? t("1 speaker")
                      : t("{value0} speakers", {
                          value0: primary.speakerCount,
                        })
                    : "",
                  topics,
                ].filter(Boolean)
                const allDone = versions.every((item) => item.doneAt)
                return (
                  <li key={sitting.key}>
                    <div className="group relative flex items-start gap-3 px-4 py-3 transition-colors hover:bg-muted/40">
                      <span
                        aria-hidden="true"
                        className={cn(
                          "mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground",
                          live && "bg-primary/10 text-primary"
                        )}
                      >
                        <Landmark className="size-4" />
                      </span>
                      <div
                        className={cn(
                          "min-w-0 flex-1",
                          allDone && "opacity-60"
                        )}
                      >
                        <div className="flex min-w-0 flex-wrap items-baseline gap-x-2">
                          <Link
                            className="min-w-0 truncate text-sm font-medium outline-none group-hover:underline after:absolute after:inset-0 focus-visible:after:ring-2 focus-visible:after:ring-ring focus-visible:after:ring-inset"
                            href={workspacePath("bundestag", null, primary.id)}
                            prefetch={false}
                          >
                            {t("{value0}. sitting", { value0: sitting.number })}
                          </Link>
                          <span className="text-sm text-muted-foreground tabular-nums">
                            {dateFormatter.format(
                              new Date(
                                representative.startedAt ??
                                  libraryItemDate(primary)
                              )
                            )}
                          </span>
                        </div>
                        <p className="mt-1 flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-1 text-xs text-muted-foreground">
                          {versionLinks(versions).map(({ label, item }) =>
                            item ? (
                              // Each version opens directly; the row itself
                              // opens the primary one.
                              <Badge
                                className="relative z-10 outline-none hover:bg-secondary/70 hover:text-foreground hover:underline focus-visible:ring-2 focus-visible:ring-ring"
                                key={label}
                                render={
                                  <Link
                                    aria-label={t("Open {value0}", {
                                      value0: label,
                                    })}
                                    href={workspacePath(
                                      "bundestag",
                                      null,
                                      item.id
                                    )}
                                    prefetch={false}
                                  />
                                }
                                size="sm"
                                variant="secondary"
                              >
                                {label}
                              </Badge>
                            ) : (
                              <Badge key={label} size="sm" variant="secondary">
                                {label}
                              </Badge>
                            )
                          )}
                          {meta.map((part) => (
                            <Fragment key={part}>
                              <span aria-hidden="true">·</span>
                              <span className="tabular-nums">{part}</span>
                            </Fragment>
                          ))}
                        </p>
                      </div>
                      <div className="relative z-10 flex shrink-0 items-center gap-1.5 self-center">
                        <LiveSessionStatus
                          item={
                            versions.find((item) =>
                              ["live", "paused"].includes(item.status)
                            ) ?? primary
                          }
                        />
                        {foldable && !selecting ? (
                          <Button
                            aria-expanded={expanded}
                            aria-label={t(
                              expanded ? "Hide versions" : "Show versions"
                            )}
                            onClick={() =>
                              setOpen((current) =>
                                expanded
                                  ? current.filter((key) => key !== sitting.key)
                                  : [...current, sitting.key]
                              )
                            }
                            size="sm"
                            variant="ghost"
                          >
                            {versions.length > 1
                              ? t("{value0} versions", {
                                  value0: versions.length,
                                })
                              : t("Details")}
                            <ChevronDown
                              data-icon="inline-end"
                              className={cn(
                                "transition-transform",
                                expanded && "rotate-180"
                              )}
                            />
                          </Button>
                        ) : null}
                      </div>
                    </div>
                    {expanded ? (
                      <ul
                        aria-label={t("{value0}. sitting", {
                          value0: sitting.number,
                        })}
                        className="border-t border-border/40 bg-muted/20"
                      >
                        {versions.map((item, index) => (
                          <LiveSessionRow
                            groupKey={group.key}
                            item={item}
                            key={item.id}
                            label={versionLabel(item)}
                            last={
                              index === versions.length - 1 &&
                              topicTranscripts.length === 0
                            }
                            nested
                            onChanged={onChanged}
                            onToggleSelected={onToggleSelected}
                            selected={selectedIds.includes(item.id)}
                            selecting={selecting}
                            sessionView="bundestag"
                          />
                        ))}
                        {topicTranscripts.map((child, index) => (
                          <LiveSessionRow
                            groupKey={group.key}
                            item={child}
                            key={child.id}
                            last={index === topicTranscripts.length - 1}
                            nested
                            onChanged={onChanged}
                            onToggleSelected={onToggleSelected}
                            selected={selectedIds.includes(child.id)}
                            selecting={selecting}
                            sessionView="bundestag"
                          />
                        ))}
                      </ul>
                    ) : null}
                  </li>
                )
              })}
            </ul>
          </Card>
        </section>
      ))}
    </div>
  )
}
