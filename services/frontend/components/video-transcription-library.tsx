"use client"

import { JustySlot } from "@/components/mascot"
import { TranscriptionDeleteButton } from "@/components/transcription-delete-button"
import { Spinner } from "@/components/panelui/spinner"
import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import { useEffect, useRef, useState } from "react"
import { useBundestagEnabled } from "@/components/platform-config"
import {
  Mic,
  Check,
  CircleCheck,
  ListChecks,
  Undo2,
  ChevronLeft,
  ChevronRight,
  FileText,
  Landmark,
  Search,
  Upload,
  Users,
} from "lucide-react"
import { HelpLink } from "@/components/help-link"
import { useTranslations } from "@/components/locale-provider"
import { Alert } from "@/components/panelui/alert"
import { Badge, type BadgeProps } from "@/components/panelui/badge"
import { Button } from "@/components/panelui/button"
import { Card } from "@/components/panelui/card"
import { Checkbox } from "@/components/panelui/checkbox"
import { Chip } from "@/components/panelui/chip"
import { Input } from "@/components/panelui/input"
import { SectionHeading } from "@/components/section-heading"
import { Skeleton } from "@/components/ui/skeleton"
import { toast } from "@/components/ui/toast"
import { VideoTranscriptionThumbnail } from "@/components/video-transcription-thumbnail"
import { api } from "@/lib/api"
import { cn } from "@/lib/utils"
import { workspacePath } from "@/lib/workspace-routes"
import { BundestagSittingList } from "@/components/bundestag-sitting-list"
import { LiveTranscriptionList } from "@/components/live-transcription-list"
import {
  VIDEO_LIBRARY_PAGE_SIZE,
  videoLibraryDuration,
  videoLibraryPage,
  videoLibraryPath,
  videoLibraryPending,
  videoLibraryStep,
  videoLibraryFilter,
  liveLibrarySource,
  libraryItemDate,
  type LibraryKind,
  type LiveLibrarySource,
  VIDEO_LIBRARY_FILTERS,
  type VideoTranscriptionLibraryItem,
  type VideoTranscriptionLibraryPage,
} from "@/lib/video-transcription-library"

function statusTone(
  status: VideoTranscriptionLibraryItem["status"]
): BadgeProps["variant"] {
  if (status === "completed") return "success"
  if (status === "failed") return "destructive"
  if (status === "live") return "info"
  if (status === "paused" || status === "waiting") return "warning"
  if (status === "cancelled") return "secondary"
  return "info"
}

const FILTER_LABELS = {
  all: "All recordings",
  pending: "In progress",
  completed: "Ready",
  failed: "Failed",
  cancelled: "Cancelled",
  open: "Not done",
  done: "Done",
} as const

const FILTER_TONES = {
  all: "primary",
  pending: "info",
  completed: "success",
  failed: "destructive",
  cancelled: "primary",
  open: "primary",
  done: "success",
} as const

export function VideoTranscriptionLibrary({
  onCreate,
  ownerId,
  revision = "",
  kind = "video",
}: {
  onCreate: () => void
  ownerId: string
  revision?: string
  /** The Bundestag's sittings are a live library of their own, inside its page. */
  kind?: LibraryKind
}) {
  // Bundestag sittings are live sessions; only paths, filters and texts differ.
  const isLive = kind !== "video"
  const bundestagEnabled = useBundestagEnabled()
  const embedded = kind === "bundestag"
  const { t, locale } = useTranslations()
  const router = useRouter()
  const params = useSearchParams()
  const page = videoLibraryPage(params.get("page"))
  const requestedFilter = videoLibraryFilter(params.get("status"))
  const filter =
    isLive && requestedFilter === "cancelled" ? "all" : requestedFilter
  const source =
    kind === "live" ? liveLibrarySource(params.get("source")) : "all"
  const libraryPath = (
    page: number,
    query = "",
    status: typeof filter = "all",
    nextSource: LiveLibrarySource = source
  ) => videoLibraryPath(page, query, status, kind, nextSource)
  const query = (params.get("query") ?? "").slice(0, 200).trim()
  const [search, setSearch] = useState({ basis: query, text: query })
  const searchText = search.basis === query ? search.text : query
  const [retry, setRetry] = useState(0)
  const scope = `${ownerId}:${api.getOrganizationId() ?? ""}`
  const requestKey = JSON.stringify([
    scope,
    kind,
    page,
    query,
    filter,
    source,
    retry,
    revision,
  ])
  const [state, setState] = useState<{
    key: string
    data: VideoTranscriptionLibraryPage | null
    error: string
  }>({ key: "", data: null, error: "" })
  const rootRef = useRef<HTMLElement>(null)
  // Selection belongs to one page of results: it is keyed to the request, so
  // changing page, filter or search drops it instead of acting on hidden items.
  const [selection, setSelection] = useState<{
    key: string
    active: boolean
    ids: string[]
  }>({ key: "", active: false, ids: [] })
  const selecting = selection.active
  const selectedIds = selection.key === requestKey ? selection.ids : []
  const [bulkSaving, setBulkSaving] = useState(false)
  const data = state.key === requestKey ? state.data : null
  const error = state.key === requestKey ? state.error : ""
  const loading = !data && !error

  useEffect(() => {
    if (searchText.trim() === query) return
    const timer = window.setTimeout(
      () =>
        router.replace(videoLibraryPath(1, searchText, filter, kind, source), {
          scroll: false,
        }),
      300
    )
    return () => window.clearTimeout(timer)
  }, [searchText, query, filter, kind, source, router])

  useEffect(() => {
    const controller = new AbortController()
    let timer: ReturnType<typeof setTimeout> | undefined
    let active = true
    const load = async () => {
      try {
        const searchParams = new URLSearchParams({
          page: String(page),
          pageSize: String(VIDEO_LIBRARY_PAGE_SIZE),
          query,
          status: filter,
          ...(kind === "live" ? { source } : {}),
          ...(kind === "bundestag" ? { source: "bundestag" } : {}),
        })
        const result = await api.get<VideoTranscriptionLibraryPage>(
          `/api/v1/transcription/${isLive ? "live-library" : "videos"}?${searchParams}`,
          { signal: controller.signal }
        )
        if (!active) return
        if (result.page !== page) {
          router.replace(
            videoLibraryPath(result.page, query, filter, kind, source),
            { scroll: false }
          )
          return
        }
        setState({ key: requestKey, data: result, error: "" })
        if (result.counts.pending > 0)
          timer = setTimeout(() => void load(), 5000)
      } catch (caught) {
        if (!active) return
        setState({
          key: requestKey,
          data: null,
          error:
            caught instanceof Error
              ? caught.message
              : "Your recordings could not be loaded.",
        })
      }
    }
    void load()
    return () => {
      active = false
      controller.abort()
      if (timer) clearTimeout(timer)
    }
  }, [page, query, filter, kind, isLive, source, requestKey, router])

  const toggleSelected = (id: string) =>
    setSelection({
      key: requestKey,
      active: true,
      ids: selectedIds.includes(id)
        ? selectedIds.filter((value) => value !== id)
        : [...selectedIds, id],
    })
  const stopSelecting = () =>
    setSelection({ key: requestKey, active: false, ids: [] })
  const markSelected = async (done: boolean) => {
    if (!selectedIds.length) return
    setBulkSaving(true)
    try {
      await api.patch("/api/v1/transcription/sessions", {
        ids: selectedIds,
        done,
      })
      toast.add({
        type: "success",
        title: t(done ? "Marked as done" : "Reopened"),
      })
      stopSelecting()
      setRetry((value) => value + 1)
    } catch (caught) {
      toast.add({
        type: "destructive",
        priority: "high",
        title: t(
          caught instanceof Error
            ? caught.message
            : "The status could not be saved."
        ),
      })
    } finally {
      setBulkSaving(false)
    }
  }
  const changePage = (next: number) => {
    router.push(libraryPath(next, query, filter), { scroll: false })
    rootRef.current?.scrollIntoView({ block: "start" })
  }
  const pageCount = data
    ? Math.max(1, Math.ceil(data.total / data.pageSize))
    : 1
  const dateFormatter = new Intl.DateTimeFormat(locale, {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  })

  return (
    <section
      ref={rootRef}
      aria-labelledby="video-library-title"
      className={cn(
        "flex w-full flex-col gap-6",
        !embedded && "mx-auto max-w-7xl"
      )}
    >
      {embedded ? null : (
        <SectionHeading
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <HelpLink
                article={
                  kind === "live"
                    ? "user/live-transcription"
                    : "user/video-transcription"
                }
              />
              <Button
                data-justy={kind === "live" ? "live-new" : "video-new"}
                onClick={onCreate}
              >
                {kind === "live" ? (
                  <Mic data-icon="inline-start" />
                ) : (
                  <Upload data-icon="inline-start" />
                )}
                {t(kind === "live" ? "New live session" : "Add recording")}
              </Button>
            </div>
          }
          description={t("Pick up where you left off, or add a new recording.")}
          id="video-library-title"
          title={t(kind === "live" ? "Your live sessions" : "Your recordings")}
        />
      )}
      {kind === "live" &&
      bundestagEnabled &&
      (data?.counts.bundestag ?? 0) > 0 ? (
        <Link
          className="flex items-center gap-3 rounded-lg bg-muted/40 px-4 py-3 text-sm hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          href="/bundestag"
        >
          <Landmark
            aria-hidden="true"
            className="size-4 shrink-0 text-primary"
          />
          <span className="min-w-0 flex-1">
            {t(
              "{value0} Bundestag sittings are in their own area now, with the debate search and the coming sittings.",
              { value0: data?.counts.bundestag ?? 0 }
            )}
          </span>
          <ChevronRight
            aria-hidden="true"
            className="size-4 shrink-0 text-muted-foreground"
          />
        </Link>
      ) : null}
      <div className="flex flex-wrap items-center gap-3">
        <Input.Group className="w-full sm:w-80">
          <Input.Addon>
            <Search aria-hidden="true" />
          </Input.Addon>
          <Input
            aria-label={t("Search recordings")}
            placeholder={t("Search recordings")}
            maxLength={200}
            value={searchText}
            onChange={(event) =>
              setSearch({ basis: query, text: event.target.value })
            }
          />
        </Input.Group>
        {isLive ? (
          <>
            {kind === "live" ? (
              <Chip.Group
                aria-label={t("Kind of session")}
                multiple={false}
                onValueChange={(value) => {
                  const next = liveLibrarySource((value[0] as string) ?? "all")
                  router.push(libraryPath(1, searchText, filter, next), {
                    scroll: false,
                  })
                }}
                value={[source]}
              >
                {(
                  [
                    ["all", "All"],
                    ["meetings", "Meetings"],
                    ["streams", "Livestreams"],
                  ] as const
                ).map(([value, label]) => (
                  <Chip color="primary" key={value} size="sm" value={value}>
                    <span className="inline-flex items-center gap-1.5">
                      {t(label)}
                      {data ? (
                        <span className="text-muted-foreground tabular-nums">
                          {value === "all"
                            ? (data.counts.meetings ?? 0) +
                              (data.counts.streams ?? 0)
                            : (data.counts[value] ?? 0)}
                        </span>
                      ) : null}
                    </span>
                  </Chip>
                ))}
              </Chip.Group>
            ) : null}
            <Chip.Group
              aria-label={t("Filter recordings")}
              multiple={false}
              onValueChange={(value) => {
                const next = videoLibraryFilter((value[0] as string) ?? "all")
                router.push(libraryPath(1, searchText, next), { scroll: false })
              }}
              value={filter === "open" || filter === "failed" ? [filter] : []}
            >
              <Chip color="primary" size="sm" value="open">
                {t("Only open")}
              </Chip>
              {filter === "failed" || (data?.counts.failed ?? 0) > 0 ? (
                <Chip color="destructive" size="sm" value="failed">
                  <span className="inline-flex items-center gap-1.5">
                    {t("Needs attention")}
                    {data ? (
                      <span className="text-muted-foreground tabular-nums">
                        {data.counts.failed}
                      </span>
                    ) : null}
                  </span>
                </Chip>
              ) : null}
            </Chip.Group>
          </>
        ) : (
          <Chip.Group
            aria-label={t("Filter recordings")}
            multiple={false}
            onValueChange={(value) => {
              const next = videoLibraryFilter((value[0] as string) ?? "all")
              router.push(libraryPath(1, searchText, next), { scroll: false })
            }}
            value={[filter]}
          >
            {VIDEO_LIBRARY_FILTERS.filter(
              (value) =>
                value === "all" ||
                value === filter ||
                !data ||
                data.counts[value] > 0
            ).map((value) => (
              <Chip
                color={FILTER_TONES[value]}
                key={value}
                size="sm"
                value={value}
              >
                <span className="inline-flex items-center gap-1.5">
                  {t(FILTER_LABELS[value])}
                  {data ? (
                    <span className="text-muted-foreground tabular-nums">
                      {data.counts[value]}
                    </span>
                  ) : null}
                </span>
              </Chip>
            ))}
          </Chip.Group>
        )}
        {data?.items.length ? (
          <Button
            className="sm:ml-auto"
            onClick={() =>
              selecting
                ? stopSelecting()
                : setSelection({ key: requestKey, active: true, ids: [] })
            }
            size="sm"
            variant={selecting ? "default" : "secondary"}
          >
            <ListChecks data-icon="inline-start" />
            {t(selecting ? "Cancel selection" : "Select")}
          </Button>
        ) : null}
      </div>
      {selecting && data ? (
        <div
          role="toolbar"
          aria-label={t("Bulk actions")}
          className="flex flex-wrap items-center gap-3 rounded-xl bg-muted px-4 py-2"
        >
          <Checkbox
            aria-label={t("Select all on this page")}
            checked={
              data.items.length > 0 && selectedIds.length === data.items.length
            }
            indeterminate={
              selectedIds.length > 0 && selectedIds.length < data.items.length
            }
            onCheckedChange={(checked) =>
              setSelection({
                key: requestKey,
                active: true,
                ids: checked ? data.items.map((item) => item.id) : [],
              })
            }
          />
          <span className="text-sm text-muted-foreground" aria-live="polite">
            {selectedIds.length
              ? t("{value0} selected", { value0: selectedIds.length })
              : t("Select all on this page")}
          </span>
          <div className="ml-auto flex flex-wrap items-center gap-2">
            <TranscriptionDeleteButton
              ids={selectedIds}
              disabled={bulkSaving}
              onDeleted={() => {
                stopSelecting()
                setRetry((value) => value + 1)
              }}
            />
            <Button
              disabled={!selectedIds.length || bulkSaving}
              onClick={() => void markSelected(false)}
              size="sm"
              variant="outline"
            >
              <Undo2 data-icon="inline-start" />
              {t("Reopen")}
            </Button>
            <Button
              disabled={!selectedIds.length || bulkSaving}
              onClick={() => void markSelected(true)}
              size="sm"
            >
              {bulkSaving ? (
                <Spinner data-icon="inline-start" />
              ) : (
                <CircleCheck data-icon="inline-start" />
              )}
              {t("Mark as done")}
            </Button>
          </div>
        </div>
      ) : null}
      {error ? (
        <Alert tone="destructive">
          <Alert.Title>{t("Your recordings could not be loaded.")}</Alert.Title>
          <Alert.Description>{t(error)}</Alert.Description>
          <Button
            className="mt-3 justify-self-start"
            size="sm"
            variant="secondary"
            onClick={() => setRetry((value) => value + 1)}
          >
            {t("Try again")}
          </Button>
        </Alert>
      ) : null}
      {loading && isLive ? (
        <Card
          role="status"
          aria-label={t("Loading recordings…")}
          className="gap-0 p-0"
        >
          {Array.from({ length: 6 }, (_, index) => (
            <div key={index} className="flex items-center gap-3 px-4 py-3">
              <Skeleton className="size-9 rounded-lg motion-reduce:animate-none" />
              <div className="flex flex-1 flex-col gap-2">
                <Skeleton className="h-3.5 w-2/5 motion-reduce:animate-none" />
                <Skeleton className="h-3 w-3/5 motion-reduce:animate-none" />
              </div>
            </div>
          ))}
        </Card>
      ) : null}
      {loading && !isLive ? (
        <div
          role="status"
          aria-label={t("Loading recordings…")}
          className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,19rem),1fr))] gap-5"
        >
          {Array.from({ length: 8 }, (_, index) => (
            <Card key={index} className="gap-0 overflow-hidden p-0">
              <Skeleton className="aspect-video w-full rounded-none motion-reduce:animate-none" />
              <div className="flex min-w-0 flex-1 flex-col gap-3 p-4">
                <Skeleton className="h-4 w-4/5 motion-reduce:animate-none" />
                <Skeleton className="h-3 w-3/5 motion-reduce:animate-none" />
                <Skeleton className="h-4 w-1/2 motion-reduce:animate-none" />
              </div>
            </Card>
          ))}
        </div>
      ) : null}
      {data?.items.length ? (
        <>
          {isLive ? (
            kind === "bundestag" && !query ? (
              <BundestagSittingList
                items={data.items}
                onChanged={() => setRetry((value) => value + 1)}
                onToggleSelected={toggleSelected}
                selectedIds={selectedIds}
                selecting={selecting}
              />
            ) : (
              <LiveTranscriptionList
                items={data.items}
                sessionView={
                  kind === "bundestag" ? "bundestag" : "transcription"
                }
                onChanged={() => setRetry((value) => value + 1)}
                onToggleSelected={toggleSelected}
                selectedIds={selectedIds}
                selecting={selecting}
              />
            )
          ) : (
            <div
              data-justy="transcript-open"
              className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,19rem),1fr))] gap-5"
            >
              {data.items.map((item) => (
                <div key={item.id} className="group relative min-w-0">
                  {selecting ? (
                    <span className="absolute top-3 left-3 z-10 flex size-5 items-center justify-center drop-shadow-sm">
                      <Checkbox
                        aria-label={t("Select {value0}", {
                          value0: item.title.trim() || item.fileName,
                        })}
                        checked={selectedIds.includes(item.id)}
                        onCheckedChange={() => toggleSelected(item.id)}
                        tabIndex={-1}
                      />
                    </span>
                  ) : null}
                  <Card
                    className={cn(
                      "h-full gap-0 overflow-hidden p-0 transition-shadow group-hover:shadow-md",
                      item.doneAt && "opacity-70",
                      selecting &&
                        selectedIds.includes(item.id) &&
                        "ring-2 ring-primary"
                    )}
                  >
                    <VideoTranscriptionThumbnail
                      url={item.thumbnailUrl}
                      scope={scope}
                    />
                    <div className="flex min-w-0 flex-1 flex-col gap-3 p-4">
                      <div className="flex min-w-0 items-start gap-3">
                        <h2
                          className="min-w-0 flex-1 text-base leading-6 font-medium group-hover:underline"
                          title={item.fileName}
                        >
                          <Link
                            href={workspacePath(
                              "video-transcription",
                              null,
                              item.id
                            )}
                            prefetch={false}
                            aria-label={t(
                              selecting ? "Select {value0}" : "Open {value0}",
                              {
                                value0:
                                  item.title.trim() ||
                                  item.fileName ||
                                  t("Live transcription"),
                              }
                            )}
                            onClick={(event) => {
                              if (!selecting) return
                              event.preventDefault()
                              toggleSelected(item.id)
                            }}
                            className="outline-none after:absolute after:inset-0 after:rounded-[22px] focus-visible:after:ring-2 focus-visible:after:ring-ring"
                          >
                            <span className="line-clamp-2 break-words">
                              {item.title.trim() ||
                                item.fileName ||
                                t("Live transcription")}
                            </span>
                          </Link>
                        </h2>
                        {!selecting && !item.sharedBy ? (
                          <div className="relative z-20 -mt-1 -mr-2 shrink-0">
                            <TranscriptionDeleteButton
                              iconOnly
                              ids={[item.id]}
                              onDeleted={() => setRetry((value) => value + 1)}
                            />
                          </div>
                        ) : null}
                      </div>
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground">
                        <time dateTime={libraryItemDate(item)}>
                          {dateFormatter.format(
                            new Date(libraryItemDate(item))
                          )}
                        </time>
                        {videoLibraryDuration(item.durationMs) ? (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="tabular-nums">
                              {videoLibraryDuration(item.durationMs)}
                            </span>
                          </>
                        ) : null}
                      </div>
                      <div className="mt-auto flex min-w-0 flex-wrap items-center gap-2">
                        <Badge
                          className="max-w-full min-w-0 break-words whitespace-normal"
                          dot={
                            !(
                              videoLibraryPending(item.status) &&
                              !["live", "paused", "waiting"].includes(
                                item.status
                              )
                            )
                          }
                          variant={statusTone(item.status)}
                        >
                          {videoLibraryPending(item.status) &&
                          !["live", "paused", "waiting"].includes(
                            item.status
                          ) ? (
                            <Spinner className="size-3" />
                          ) : null}
                          {t(videoLibraryStep(item))}
                        </Badge>
                        {item.doneAt ? (
                          <Badge size="sm" variant="success">
                            <Check aria-hidden="true" className="size-3" />
                            {t("Done")}
                          </Badge>
                        ) : null}
                        {item.hasSummary ? (
                          <Badge
                            className="max-w-full break-words whitespace-normal"
                            size="sm"
                            variant="outline"
                          >
                            <FileText aria-hidden="true" className="size-3" />
                            {t("With summary")}
                          </Badge>
                        ) : null}
                        {item.sharedBy ? (
                          <Badge size="sm" variant="outline">
                            <Users aria-hidden="true" className="size-3" />
                            {t("Shared by {value0}", { value0: item.sharedBy })}
                          </Badge>
                        ) : null}
                      </div>
                    </div>
                  </Card>
                </div>
              ))}
            </div>
          )}
          {pageCount > 1 ? (
            <nav
              aria-label={t("Recording pages")}
              className="flex flex-wrap items-center justify-between gap-4 pt-2"
            >
              <p className="text-xs text-muted-foreground">
                {t("{value0}–{value1} of {value2}", {
                  value0: (data.page - 1) * data.pageSize + 1,
                  value1: Math.min(data.page * data.pageSize, data.total),
                  value2: data.total,
                })}
              </p>
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={data.page <= 1}
                  onClick={() => changePage(data.page - 1)}
                  aria-label={t("Previous page")}
                >
                  <ChevronLeft data-icon="inline-start" />
                  {t("Previous")}
                </Button>
                <span className="px-1 text-xs text-muted-foreground">
                  {t("Page {value0} of {value1}", {
                    value0: data.page,
                    value1: pageCount,
                  })}
                </span>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={data.page >= pageCount}
                  onClick={() => changePage(data.page + 1)}
                  aria-label={t("Next page")}
                >
                  {t("Next")}
                  <ChevronRight data-icon="inline-end" />
                </Button>
              </div>
            </nav>
          ) : null}
        </>
      ) : data && !error ? (
        <Card className="border-dashed">
          <Card.Content className="flex min-h-64 flex-col items-center justify-center gap-4 text-center">
            <JustySlot
              mood={
                query || filter !== "all" || source !== "all"
                  ? "searching"
                  : "default"
              }
              size={64}
            />
            <div className="flex flex-col gap-1">
              <p className="font-medium">
                {t(
                  query || filter !== "all" || source !== "all"
                    ? "No recordings found"
                    : kind === "bundestag"
                      ? "No Bundestag sitting yet"
                      : "Your first recording starts here"
                )}
              </p>
              <p className="max-w-sm text-sm text-muted-foreground">
                {t(
                  query || filter !== "all" || source !== "all"
                    ? "Try a different name or clear the search."
                    : kind === "bundestag"
                      ? "Open a past sitting from its protocol under “Find debates”, or record a coming one."
                      : kind === "live"
                        ? "Start a live session to capture a conversation and create a summary."
                        : "Add a video to turn it into text and a summary you can share."
                )}
              </p>
            </div>
            {query || filter !== "all" || source !== "all" ? (
              <Button
                variant="secondary"
                onClick={() => {
                  setSearch({ basis: query, text: "" })
                  router.replace(libraryPath(1, "", "all", "all"), {
                    scroll: false,
                  })
                }}
              >
                {t("Clear filters")}
              </Button>
            ) : (
              <Button variant="secondary" onClick={onCreate}>
                {t(
                  kind === "bundestag"
                    ? "Find debates"
                    : kind === "live"
                      ? "New live session"
                      : "Add recording"
                )}
              </Button>
            )}
          </Card.Content>
        </Card>
      ) : null}
    </section>
  )
}
