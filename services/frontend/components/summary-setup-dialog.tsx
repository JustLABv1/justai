"use client"

import { useMemo, useState } from "react"
import {
  BookmarkPlus,
  Check,
  ChevronDown,
  Clock3,
  FileText,
  ListChecks,
  ListFilter,
  Pencil,
  Plus,
  RotateCcw,
  Sparkles,
  Users,
} from "lucide-react"
import { useTranslations } from "@/components/locale-provider"
import { Button } from "@/components/panelui/button"
import { Checkbox } from "@/components/panelui/checkbox"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/panelui/dialog"
import { Input } from "@/components/panelui/input"
import { ScrollArea } from "@/components/panelui/scroll-area"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/panelui/select"
import { Textarea } from "@/components/panelui/textarea"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { groupTranscriptionSegments } from "@/lib/transcription"
import {
  defaultSummaryStandard,
  summaryTemplateStarters,
  summaryTimeOffset,
  type SummaryTemplate,
  type SummaryTemplateDraft,
} from "@/lib/transcription-summary-standard"
import type { TranscriptionSegment, TranscriptionSpeaker } from "@/lib/types"
import { cn } from "@/lib/utils"

// Creating a summary on one page: pick a template, say what to include, add a
// hint if you like, go. Nothing is folded away inside something else.

type Scope = "all" | "time" | "speakers" | "passages"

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

function lineText(segment: TranscriptionSegment) {
  return segment.editedText ?? segment.polishedText ?? segment.text
}

/** Hints that are often asked for, added to the instructions with one click. */
const hintIdeas = [
  "Keep it brief.",
  "Focus on decisions and next steps.",
  "Use bullet points.",
  "Quote the key statements.",
  "Name who said what.",
]

export function SummarySetupDialog({
  open,
  onOpenChange,
  templates,
  templateId,
  onTemplate,
  onEditTemplate,
  loading,
  language,
  onLanguage,
  languageOptions,
  instructions,
  onInstructions,
  exclusionRules,
  onExclusionRules,
  savedInstructions,
  onRememberStyle,
  styleSaving,
  styleSaved,
  segments,
  speakers,
  excludedIds,
  onExcludedIds,
  restoredCount,
  replacing,
  errors,
  disabled,
  onGenerate,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  templates: SummaryTemplate[]
  templateId: string
  onTemplate: (id: string) => void
  onEditTemplate: (draft: SummaryTemplateDraft) => void
  loading: boolean
  language: string
  onLanguage: (value: string) => void
  languageOptions: readonly { value: string; label: string }[]
  instructions: string
  onInstructions: (value: string) => void
  exclusionRules: string
  onExclusionRules: (value: string) => void
  /** The writing style remembered for the user's next summaries. */
  savedInstructions: string | null
  onRememberStyle: () => void
  styleSaving: boolean
  styleSaved: boolean
  segments: TranscriptionSegment[]
  speakers: TranscriptionSpeaker[]
  excludedIds: string[]
  onExcludedIds: (ids: string[]) => void
  restoredCount: number
  /** A summary exists: creating one replaces it. */
  replacing: boolean
  errors: string[]
  disabled: boolean
  onGenerate: () => void
}) {
  const { t } = useTranslations()
  const [scope, setScope] = useState<Scope>(() =>
    excludedIds.length ? "passages" : "all"
  )
  const [from, setFrom] = useState("")
  const [to, setTo] = useState("")
  const [search, setSearch] = useState("")
  const [moreOpen, setMoreOpen] = useState(Boolean(exclusionRules.trim()))
  const excluded = useMemo(() => new Set(excludedIds), [excludedIds])
  const used = segments.length - excludedIds.length

  const speakerName = (speaker: TranscriptionSpeaker | undefined) => {
    const raw = speaker?.displayName || speaker?.label || ""
    const generic = /^SPEAKER[_ -]?(\d+)$/i.exec(raw)
    return generic
      ? t("Speaker {value0}", { value0: Number(generic[1]) })
      : raw || t("Speaker")
  }

  // Who speaks how much, for the speaker choice.
  const speakerLines = useMemo(() => {
    const counts = new Map<string, number>()
    for (const segment of segments) {
      const key = segment.speakerId ?? ""
      counts.set(key, (counts.get(key) ?? 0) + 1)
    }
    return counts
  }, [segments])

  const chooseScope = (next: Scope) => {
    setScope(next)
    if (next === "all") onExcludedIds([])
    if (next === "time") applyTime(from, to)
  }

  const applyTime = (fromText: string, toText: string) => {
    const start = summaryTimeOffset(fromText)
    const end = summaryTimeOffset(toText)
    if (start === null || end === null) return
    if (start !== undefined && end !== undefined && end < start) return
    onExcludedIds(
      segments
        .filter(
          (segment) =>
            (start !== undefined &&
              (segment.endOffsetMs || segment.startOffsetMs) < start) ||
            (end !== undefined && segment.startOffsetMs > end)
        )
        .map((segment) => segment.id)
    )
  }
  const timeInvalid =
    summaryTimeOffset(from) === null ||
    summaryTimeOffset(to) === null ||
    ((summaryTimeOffset(from) ?? 0) > (summaryTimeOffset(to) ?? Infinity) &&
      Boolean(to.trim()))

  const toggleSpeaker = (speakerId: string, include: boolean) => {
    const ids = segments
      .filter((segment) => (segment.speakerId ?? "") === speakerId)
      .map((segment) => segment.id)
    const own = new Set(ids)
    onExcludedIds(
      include
        ? excludedIds.filter((id) => !own.has(id))
        : [...new Set([...excludedIds, ...ids])]
    )
  }

  const passages = useMemo(() => {
    if (scope !== "passages") return []
    const query = search.trim().toLocaleLowerCase()
    const matching = query
      ? segments.filter((segment) =>
          lineText(segment).toLocaleLowerCase().includes(query)
        )
      : segments
    return groupTranscriptionSegments(
      matching.map((segment) => ({ ...segment, text: lineText(segment) })),
      4000,
      1200,
      90000
    )
  }, [scope, search, segments])

  const scopes: { value: Scope; label: string; icon: typeof FileText }[] = [
    { value: "all", label: t("Everything"), icon: FileText },
    { value: "time", label: t("A time range"), icon: Clock3 },
    { value: "speakers", label: t("Some speakers"), icon: Users },
    { value: "passages", label: t("Single passages"), icon: ListChecks },
  ]

  const addHint = (hint: string) => {
    const text = t(hint)
    if (instructions.includes(text)) return
    onInstructions(
      instructions.trim() ? `${instructions.trim()} ${text}` : text
    )
  }

  const newTemplate = (preset?: (typeof summaryTemplateStarters)[number]) =>
    onEditTemplate({
      ...defaultSummaryStandard,
      name: preset ? t(preset.name) : "",
      instructions: preset ? t(preset.instructions) : "",
      exclusionRules: preset ? t(preset.exclusionRules) : "",
    })

  const templateCard = (
    id: string,
    name: string,
    description: string,
    template?: SummaryTemplate
  ) => {
    const chosen = templateId === id
    return (
      <div className="relative" key={id || "none"}>
        <button
          aria-pressed={chosen}
          className={cn(
            "flex h-full w-full flex-col gap-1 rounded-xl border p-3 pe-9 text-left transition-[border-color,background-color,box-shadow] outline-none focus-visible:ring-2 focus-visible:ring-ring",
            chosen
              ? "border-primary bg-primary/15 ring-1 ring-primary"
              : "border-border bg-muted/50 hover:border-foreground/25 hover:bg-muted"
          )}
          disabled={loading}
          onClick={() => onTemplate(id)}
          type="button"
        >
          <span
            className={cn("text-sm font-medium", chosen && "text-primary")}
          >
            {name}
          </span>
          <span className="line-clamp-2 text-xs text-muted-foreground">
            {description}
          </span>
        </button>
        {chosen ? (
          <Check
            aria-hidden="true"
            className="pointer-events-none absolute top-3 right-3 size-4 rounded-full bg-primary p-0.5 text-primary-foreground"
          />
        ) : null}
        {template && chosen ? (
          <Button
            aria-label={t(
              template.canEdit ? "Edit team template" : "Copy team template"
            )}
            className="absolute right-1.5 bottom-1.5"
            onClick={() =>
              onEditTemplate({
                ...template,
                id: template.canEdit ? template.id : undefined,
                name: template.canEdit
                  ? template.name
                  : t("{value0} (copy)", { value0: template.name }),
                revision: template.canEdit ? template.updatedAt : undefined,
              })
            }
            size="icon-sm"
            variant="ghost"
          >
            <Pencil />
          </Button>
        ) : null}
      </div>
    )
  }

  return (
    <Dialog onOpenChange={onOpenChange} open={open}>
      <DialogContent className="flex max-h-[88dvh] flex-col gap-0 overflow-hidden p-0 sm:max-w-2xl sm:p-0">
        <DialogHeader className="shrink-0 px-5 pt-5 pr-12 pb-4 sm:px-6 sm:pr-12">
          <DialogTitle>{t("Create your summary")}</DialogTitle>
          <DialogDescription>
            {t("Three choices, all optional. The defaults work well.")}
          </DialogDescription>
        </DialogHeader>
        <ScrollArea
          className="min-h-0"
          contentClassName="flex flex-col gap-6 px-5 pb-5 sm:px-6"
        >
          <section className="flex flex-col gap-2.5">
            <h3 className="text-sm font-medium">
              <span className="me-2 text-muted-foreground tabular-nums">1</span>
              {t("Template")}
            </h3>
            <div className="grid gap-2 sm:grid-cols-2">
              {templateCard(
                "",
                t("Standard"),
                t("A balanced summary with chapters, topics and next steps.")
              )}
              {templates.map((template) =>
                templateCard(
                  template.id,
                  template.name,
                  template.instructions || template.exclusionRules,
                  template
                )
              )}
              <DropdownMenu>
                <DropdownMenuTrigger
                  render={
                    <button
                      className="flex min-h-16 items-center justify-center gap-2 rounded-xl border border-dashed border-border p-3 text-sm text-muted-foreground transition-colors outline-none hover:border-primary/60 hover:bg-primary/5 hover:text-primary focus-visible:ring-2 focus-visible:ring-ring"
                      disabled={loading}
                      type="button"
                    />
                  }
                >
                  <Plus className="size-4" /> {t("New team template")}
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start">
                  <DropdownMenuItem onClick={() => newTemplate()}>
                    {t("Create your own")}
                  </DropdownMenuItem>
                  {summaryTemplateStarters.map((preset) => (
                    <DropdownMenuItem
                      key={preset.key}
                      onClick={() => newTemplate(preset)}
                    >
                      {t(preset.name)}
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </section>

          <section className="flex flex-col gap-2.5">
            <div className="flex items-baseline justify-between gap-3">
              <h3 className="text-sm font-medium">
                <span className="me-2 text-muted-foreground tabular-nums">
                  2
                </span>
                {t("What should it cover?")}
              </h3>
              <span className="text-xs text-muted-foreground tabular-nums">
                {t("{value0} of {value1} lines", {
                  value0: used.toLocaleString(),
                  value1: segments.length.toLocaleString(),
                })}
              </span>
            </div>
            <div
              aria-label={t("What should it cover?")}
              className="grid grid-cols-2 gap-1 rounded-xl bg-muted p-1 sm:grid-cols-4"
              role="radiogroup"
            >
              {scopes.map((item) => (
                <button
                  aria-checked={scope === item.value}
                  className={cn(
                    "flex items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    scope === item.value
                      ? "bg-primary text-primary-foreground shadow-sm"
                      : "text-muted-foreground hover:bg-background/60 hover:text-foreground"
                  )}
                  key={item.value}
                  onClick={() => chooseScope(item.value)}
                  role="radio"
                  type="button"
                >
                  <item.icon aria-hidden="true" className="size-3.5" />
                  {item.label}
                </button>
              ))}
            </div>

            {scope === "time" ? (
              <div className="flex flex-col gap-1.5">
                <div className="flex items-center gap-2">
                  <Input
                    aria-invalid={summaryTimeOffset(from) === null}
                    aria-label={t("From")}
                    className="w-28"
                    onChange={(event) => {
                      setFrom(event.target.value)
                      applyTime(event.target.value, to)
                    }}
                    placeholder="0:00"
                    value={from}
                  />
                  <span className="text-sm text-muted-foreground">
                    {t("to")}
                  </span>
                  <Input
                    aria-invalid={summaryTimeOffset(to) === null}
                    aria-label={t("To")}
                    className="w-28"
                    onChange={(event) => {
                      setTo(event.target.value)
                      applyTime(from, event.target.value)
                    }}
                    placeholder={t("End")}
                    value={to}
                  />
                </div>
                <p
                  className={cn(
                    "text-xs",
                    timeInvalid ? "text-destructive" : "text-muted-foreground"
                  )}
                >
                  {t("Enter a time like 2:30, with the end after the start.")}
                </p>
              </div>
            ) : null}

            {scope === "speakers" ? (
              <div className="flex flex-wrap gap-1.5">
                {[...speakerLines.keys()].map((speakerId) => {
                  const speaker = speakers.find((item) => item.id === speakerId)
                  const included = segments.some(
                    (segment) =>
                      (segment.speakerId ?? "") === speakerId &&
                      !excluded.has(segment.id)
                  )
                  return (
                    <button
                      aria-pressed={included}
                      className={cn(
                        "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring",
                        included
                          ? "border-primary/50 bg-primary/10 text-foreground"
                          : "border-border/60 text-muted-foreground line-through hover:text-foreground"
                      )}
                      key={speakerId || "none"}
                      onClick={() => toggleSpeaker(speakerId, !included)}
                      type="button"
                    >
                      {included ? (
                        <Check aria-hidden="true" className="size-3" />
                      ) : null}
                      {speakerId ? speakerName(speaker) : t("No speaker")}
                      <span className="text-muted-foreground tabular-nums">
                        {speakerLines.get(speakerId)}
                      </span>
                    </button>
                  )
                })}
              </div>
            ) : null}

            {scope === "passages" ? (
              <div className="flex flex-col gap-2">
                <div className="flex items-center gap-2">
                  <Input
                    aria-label={t("Search the conversation")}
                    className="flex-1"
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder={t("Search the conversation")}
                    value={search}
                  />
                  <Button
                    onClick={() => {
                      const shown = new Set(
                        passages.flatMap((passage) => passage.segmentIds)
                      )
                      onExcludedIds(excludedIds.filter((id) => !shown.has(id)))
                    }}
                    size="sm"
                    variant="ghost"
                  >
                    {t("Include all")}
                  </Button>
                  <Button
                    onClick={() =>
                      onExcludedIds([
                        ...new Set([
                          ...excludedIds,
                          ...passages.flatMap((passage) => passage.segmentIds),
                        ]),
                      ])
                    }
                    size="sm"
                    variant="ghost"
                  >
                    {t("Exclude all")}
                  </Button>
                </div>
                <div className="flex max-h-72 flex-col gap-1 overflow-y-auto rounded-xl border border-border/60 p-1">
                  {passages.length === 0 ? (
                    <p className="p-3 text-sm text-muted-foreground">
                      {t("No matching lines")}
                    </p>
                  ) : (
                    passages.map((passage) => {
                      const kept = passage.segmentIds.filter(
                        (id) => !excluded.has(id)
                      ).length
                      return (
                        <label
                          className={cn(
                            "flex cursor-pointer items-start gap-3 rounded-lg p-2 hover:bg-muted/50",
                            kept === 0 && "opacity-50"
                          )}
                          key={passage.id}
                        >
                          <Checkbox
                            checked={kept === passage.segmentIds.length}
                            indeterminate={
                              kept > 0 && kept < passage.segmentIds.length
                            }
                            onCheckedChange={(checked) => {
                              const own = new Set(passage.segmentIds)
                              onExcludedIds(
                                checked
                                  ? excludedIds.filter((id) => !own.has(id))
                                  : [
                                      ...new Set([
                                        ...excludedIds,
                                        ...passage.segmentIds,
                                      ]),
                                    ]
                              )
                            }}
                          />
                          <span className="flex min-w-0 flex-col gap-0.5">
                            <span className="text-xs text-muted-foreground">
                              {clock(passage.startOffsetMs)} ·{" "}
                              {speakerName(
                                speakers.find(
                                  (item) => item.id === passage.speakerKey
                                )
                              )}
                            </span>
                            <span className="line-clamp-3 text-sm leading-6">
                              {passage.text}
                            </span>
                          </span>
                        </label>
                      )
                    })
                  )}
                </div>
              </div>
            ) : null}
            {restoredCount ? (
              <p className="text-xs text-muted-foreground">
                {t(
                  "{value0} passages will be included even if a template rule matches. Create the summary again to apply this.",
                  { value0: restoredCount }
                )}
              </p>
            ) : null}
          </section>

          <section className="flex flex-col gap-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-medium">
                <span className="me-2 text-muted-foreground tabular-nums">
                  3
                </span>
                {t("Anything to keep in mind?")}
              </h3>
              <Select
                items={languageOptions}
                onValueChange={(value) => onLanguage(value ?? "auto")}
                value={language}
              >
                <SelectTrigger
                  aria-label={t("AI insight output language")}
                  className="h-8 w-auto min-w-40 text-xs"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    {languageOptions.map((option) => (
                      <SelectItem key={option.value} value={option.value}>
                        {option.label}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
            </div>
            <Textarea
              aria-label={t("How should your summary read?")}
              className="min-h-20"
              maxLength={4000}
              onChange={(event) => onInstructions(event.target.value)}
              placeholder={t(
                "For example: keep it brief, focus on decisions, and leave out small talk."
              )}
              value={instructions}
            />
            <div className="flex flex-wrap gap-1.5">
              {hintIdeas.map((hint) => (
                <button
                  className="rounded-full bg-muted px-2.5 py-1 text-xs text-muted-foreground transition-colors outline-none hover:bg-primary/15 hover:text-primary focus-visible:ring-2 focus-visible:ring-ring"
                  key={hint}
                  onClick={() => addHint(hint)}
                  type="button"
                >
                  + {t(hint)}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                disabled={styleSaving || !instructions.trim()}
                onClick={onRememberStyle}
                size="sm"
                type="button"
                variant="secondary"
              >
                {styleSaved ? (
                  <Check aria-hidden="true" className="size-3.5" />
                ) : (
                  <BookmarkPlus aria-hidden="true" className="size-3.5" />
                )}
                {styleSaved
                  ? t("Saved for your next summaries.")
                  : t(styleSaving ? "Saving…" : "Remember writing style")}
              </Button>
              {savedInstructions && savedInstructions !== instructions ? (
                <Button
                  onClick={() => onInstructions(savedInstructions)}
                  size="sm"
                  type="button"
                  variant="secondary"
                >
                  <RotateCcw aria-hidden="true" className="size-3.5" />
                  {t("Use saved style")}
                </Button>
              ) : null}
              <Button
                aria-expanded={moreOpen}
                className={cn(
                  exclusionRules.trim() && "bg-primary/15 text-primary"
                )}
                onClick={() => setMoreOpen((value) => !value)}
                size="sm"
                type="button"
                variant="secondary"
              >
                <ListFilter aria-hidden="true" className="size-3.5" />
                {exclusionRules.trim()
                  ? t("Rules on what to leave out (on)")
                  : t("Rules on what to leave out")}
                <ChevronDown
                  aria-hidden="true"
                  className={cn(
                    "size-3.5 transition-transform",
                    moreOpen && "rotate-180"
                  )}
                />
              </Button>
            </div>
            {moreOpen ? (
              <Textarea
                aria-label={t("What should be left out?")}
                className="min-h-16"
                maxLength={6000}
                onChange={(event) => onExclusionRules(event.target.value)}
                placeholder={t(
                  "For example: Leave out purely organizational openings and closings. Keep substantive statements, including from the chair."
                )}
                value={exclusionRules}
              />
            ) : null}
          </section>

          {errors.length ? (
            <div className="flex flex-col gap-1">
              {errors.map((error) => (
                <p
                  className="text-sm text-destructive"
                  key={error}
                  role="alert"
                >
                  {t(error)}
                </p>
              ))}
            </div>
          ) : null}
        </ScrollArea>
        {used <= 0 || replacing ? (
          <p
            className={cn(
              "shrink-0 px-5 pt-3 text-center text-xs sm:px-6",
              used <= 0 ? "text-destructive" : "text-muted-foreground"
            )}
          >
            {used <= 0
              ? t("Keep at least one passage to create a summary.")
              : t(
                  "Replaces the current summary. The transcript stays as it is."
                )}
          </p>
        ) : null}
        <DialogFooter>
          <Button onClick={() => onOpenChange(false)} variant="ghost">
            {t("Cancel")}
          </Button>
          <Button disabled={disabled || used <= 0} onClick={onGenerate}>
            <Sparkles data-icon="inline-start" />
            {t("Create summary")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
