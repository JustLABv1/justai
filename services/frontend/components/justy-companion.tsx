"use client"

import { useEffect, useEffectEvent, useRef, useState } from "react"
import { createPortal } from "react-dom"
import { motion, useReducedMotion } from "motion/react"
import {
  ArrowUpRight,
  BookOpen,
  Footprints,
  MessageSquarePlus,
  Search,
  X,
} from "lucide-react"
import Link from "next/link"
import { useTranslations } from "./locale-provider"
import { JustyBurst } from "./justy-burst"
import { Mascot, useIdle } from "./mascot"
import {
  useJustyController,
  useJustyMilestones,
  useJustyMood,
  useJustyQuestion,
  useJustySlot,
  useJustyTour,
} from "./justy-state"
import {
  Popover,
  PopoverContent,
  PopoverTitle,
  PopoverTrigger,
} from "./ui/popover"
import { createClickCounter, createPetting } from "@/lib/justy-play"
import { sizes } from "@/lib/justy-settings"
import { useJustySettings } from "@/lib/mascot-preference"
import {
  helpPath,
  visibleHelpArticles,
  type HelpAudience,
} from "@/lib/help-articles"
import { searchHelp } from "@/lib/help-search"
import {
  searchTours,
  toursForQuestion,
  type JustyTour,
} from "@/lib/justy-tours"
import type { WorkspaceRoute } from "@/lib/workspace-routes"

const guides: Partial<Record<WorkspaceRoute["view"], string[]>> = {
  chat: ["user/chat", "user/prompts"],
  transcription: ["user/live-transcription", "user/transcripts"],
  "video-transcription": ["user/video-transcription", "user/transcripts"],
  "speaker-library": ["user/transcripts", "user/live-transcription"],
  bundestag: ["user/bundestag", "user/transcripts"],
  knowledge: ["user/storage-and-templates", "user/chat"],
  templates: ["user/storage-and-templates", "user/prompts"],
  tools: ["user/tools", "user/chat"],
  agents: ["user/agents", "user/prompts"],
  prompts: ["user/prompts", "user/chat"],
  profile: ["user/profile", "user/api"],
  settings: [
    "owner/workspace-and-members",
    "owner/models-and-tools",
    "user/profile",
  ],
  admin: ["admin/overview", "admin/monitoring-and-backup"],
}
function guideIds(route: WorkspaceRoute) {
  if (route.view === "admin") {
    const tab = route.adminTab
    const id = ["users", "workspaces"].includes(tab)
      ? "users-and-workspaces"
      : ["authentication", "email"].includes(tab)
        ? "sign-in-and-email"
        : ["mcp", "endpoints"].includes(tab)
          ? "models-and-integrations"
          : tab === "transcription"
            ? "transcription-operations"
            : tab === "controls"
              ? "platform-controls"
              : "monitoring-and-backup"
    return ["admin/" + id, "admin/overview"]
  }
  if (
    route.view === "settings" &&
    ["endpoints", "mcp"].includes(route.settingsTab)
  )
    return ["owner/models-and-tools", "owner/defaults-and-limits"]
  return guides[route.view] ?? ["user/getting-started", "user/chat"]
}

export function JustyCompanion({
  route,
  scope,
  audience,
  tours,
  onChat,
}: {
  route: WorkspaceRoute
  scope: string
  audience: HelpAudience
  tours: JustyTour[]
  onChat?: () => void
}) {
  const { t } = useTranslations()
  const settings = useJustySettings()
  const disabled = !settings.enabled
  const left = settings.side === "left"
  const size = sizes[settings.size]
  const quiet = settings.personality === "quiet"
  const signal = useJustyMood()
  const slot = useJustySlot()
  const controller = useJustyController()
  const { tour, start } = useJustyTour()
  const { question, setQuestion } = useJustyQuestion()
  const asked = question ? toursForQuestion(tours, question.text) : []
  const reduced = useReducedMotion() || settings.reduced
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState("")
  const [hover, setHover] = useState(false)
  const [awake, setAwake] = useState(false)
  // Petting again restarts the moment, so each one counts.
  const [play, setPlay] = useState<{ mood: "dizzy" | "loved"; run: number }>()
  const [clicked] = useState(() => createClickCounter())
  const [petted] = useState(() => createPetting())
  const { milestone, clear } = useJustyMilestones()
  const anchor = useRef<HTMLDivElement>(null)
  // Notices and other signals come first; the offer waits until they are gone.
  const celebrating =
    milestone !== null &&
    settings.surprises &&
    settings.notices &&
    !slot &&
    !open &&
    signal === "default"
  const offering =
    !celebrating &&
    settings.notices &&
    question?.fresh === true &&
    asked.length > 0 &&
    !slot &&
    !open &&
    signal === "default"
  const hidden =
    disabled ||
    tour !== null ||
    signal === "inline" ||
    signal === "transcript" ||
    (quiet &&
      !slot &&
      !open &&
      !offering &&
      !celebrating &&
      signal === "default")
  const idle = useIdle(
    120000,
    settings.sleep && !hidden && !open && !hover && !offering && !celebrating
  )
  useEffect(() => {
    if (!play) return
    const timer = setTimeout(() => setPlay(undefined), 3000)
    return () => clearTimeout(timer)
  }, [play])
  const party = celebrating && !hidden
  const closeParty = useEffectEvent(clear)
  useEffect(() => {
    if (!party) return
    const timer = setTimeout(closeParty, settings.seconds * 1000)
    return () => clearTimeout(timer)
  }, [party, settings.seconds])
  useEffect(() => {
    if (!awake) return
    const timer = setTimeout(() => setAwake(false), 800)
    return () => clearTimeout(timer)
  }, [awake])
  useEffect(() => {
    if (hidden || reduced || !settings.track) return
    const el = anchor.current
    if (!el) return
    let frame = 0
    function look(event: PointerEvent) {
      if (event.pointerType !== "mouse" || frame) return
      frame = requestAnimationFrame(() => {
        frame = 0
        if (!el) return
        const rect = el.getBoundingClientRect()
        const dx = event.clientX - rect.left - rect.width / 2,
          dy = event.clientY - rect.top - rect.height / 2
        const distance = Math.max(100, Math.hypot(dx, dy))
        el.style.setProperty("--look-x", (dx / distance) * 7 + "%")
        el.style.setProperty("--look-y", (dy / distance) * 36 + "%")
      })
    }
    window.addEventListener("pointermove", look, { passive: true })
    return () => {
      window.removeEventListener("pointermove", look)
      cancelAnimationFrame(frame)
      el.style.removeProperty("--look-x")
      el.style.removeProperty("--look-y")
    }
  }, [hidden, reduced, slot, settings.track])
  if (hidden) return null
  const articles = visibleHelpArticles(audience).map((a) => ({
    ...a,
    title: t(a.title),
    summary: t(a.summary),
  }))
  const suggested = guideIds(route).flatMap((id) =>
    articles.filter((a) => a.id === id)
  )
  const topics = suggested.length ? suggested : articles.slice(0, 2)
  const results = query.trim()
    ? searchHelp(articles, query).slice(0, 3)
    : topics
  // A page offers its own tours, others the first ones. Search finds the rest.
  const here = tours.filter((item) => item.views.includes(route.view))
  const usual = here.length ? here : tours
  const shownTours = (
    query.trim()
      ? searchTours(tours, query)
      : [...asked, ...usual.filter((item) => !asked.includes(item))]
  ).slice(0, 3)
  const prompts: Partial<Record<WorkspaceRoute["view"], string>> = {
    agents:
      "Help me design an agent. Ask me about its task, tools and permissions first.",
    knowledge:
      "Help me organize my knowledge base. Ask me what documents I work with.",
    transcription:
      "Help me plan a meeting transcript with decisions and action items.",
    "video-transcription":
      "Help me turn a recording into a concise summary with timestamps.",
    chat: "Help me improve a prompt. Ask me about my goal and the desired format.",
    prompts: "Help me write a reusable prompt with placeholders.",
    templates: "Help me create a reusable document template.",
  }
  const prompt = prompts[route.view]
  const suggestion = prompt
    ? t(prompt)
    : t("How do I get started with {topic} in JustAI?", {
        topic: topics[0].title,
      })
  const mood = play
    ? play.mood
    : awake || celebrating
      ? "celebrating"
      : open
        ? query.trim()
          ? results.length || shownTours.length
            ? "searching"
            : "confused"
          : "curious"
        : signal !== "default"
          ? signal
          : idle
            ? "sleeping"
            : hover || offering
              ? "curious"
              : (slot?.mood ?? "default")
  const dismiss = () =>
    setQuestion(question ? { ...question, fresh: false } : null)
  const companion = (
    <motion.div
      ref={anchor}
      className={
        slot
          ? "size-full"
          : `fixed [body:has([data-canvas-panel])_&]:hidden ${left ? "left-4 md:left-24" : "right-4 sm:right-6"} z-30 ${route.view === "chat" ? "bottom-40 xl:bottom-6" : "bottom-[max(1rem,env(safe-area-inset-bottom))] sm:bottom-6"}`
      }
      initial={reduced ? false : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
    >
      {celebrating && (
        <motion.aside
          aria-label="Justy"
          className={`absolute bottom-full mb-3 flex w-max max-w-[min(18rem,calc(100vw-2rem))] items-start gap-2 rounded-3xl border bg-popover p-4 text-popover-foreground shadow-xl ${left ? "left-0 rounded-bl-md" : "right-0 rounded-br-md"}`}
          initial={reduced ? false : { opacity: 0, scale: 0.9, y: 8 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          style={{ transformOrigin: left ? "bottom left" : "bottom right" }}
          transition={{ type: "spring", stiffness: 380, damping: 26 }}
        >
          <p role="status" className="flex-1 text-sm font-semibold">
            {milestone === "agent"
              ? t("Your first agent is ready!")
              : t("You have seen all my tours. Now you know your way around!")}
          </p>
          <button
            type="button"
            aria-label={t("Dismiss")}
            className="-mt-1 -mr-1 rounded-full p-1.5 text-muted-foreground hover:bg-muted"
            onClick={clear}
          >
            <X size={15} />
          </button>
        </motion.aside>
      )}
      {offering && (
        <motion.aside
          aria-label="Justy"
          className={`absolute bottom-full mb-3 w-[min(18rem,calc(100vw-2rem))] rounded-3xl border bg-popover bg-[radial-gradient(ellipse_at_0%_0%,#6366f125,transparent_65%)] p-4 text-popover-foreground shadow-xl ${left ? "left-0 rounded-bl-md" : "right-0 rounded-br-md"}`}
          initial={reduced ? false : { opacity: 0, scale: 0.9, y: 8 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          style={{ transformOrigin: left ? "bottom left" : "bottom right" }}
          transition={{ type: "spring", stiffness: 380, damping: 26 }}
          onKeyDown={(event) => {
            if (event.key === "Escape") dismiss()
          }}
        >
          <div className="flex items-start gap-2">
            <p role="status" className="flex-1 text-sm font-semibold">
              {t("Shall I show you how?")}
            </p>
            <button
              type="button"
              aria-label={t("Dismiss")}
              className="-mt-1 -mr-1 rounded-full p-1.5 text-muted-foreground hover:bg-muted"
              onClick={dismiss}
            >
              <X size={15} />
            </button>
          </div>
          <div className="mt-3 flex flex-col gap-2">
            {asked.map((item) => (
              <button
                key={item.id}
                type="button"
                className="flex items-center gap-2 rounded-xl bg-primary px-3 py-2 text-left text-sm font-medium text-primary-foreground"
                onClick={() => {
                  dismiss()
                  start(item)
                }}
              >
                <Footprints className="size-4 shrink-0" aria-hidden="true" />
                {t(item.title)}
              </button>
            ))}
          </div>
        </motion.aside>
      )}
      <Popover
        open={open}
        onOpenChange={(value) => {
          if (value && play?.mood === "dizzy") return
          setOpen(value)
          setHover(false)
          if (value && !quiet) setAwake(true)
          else setQuery("")
        }}
      >
        <PopoverTrigger
          aria-label={t("Ask Justy")}
          title={t("Ask Justy")}
          style={
            slot
              ? undefined
              : { width: Math.max(44, size), height: Math.max(44, size) }
          }
          className={`${slot ? "size-full" : ""} flex items-center justify-center rounded-full outline-offset-4 ${reduced ? "" : "transition-transform hover:scale-110 active:scale-95"}`}
          onPointerEnter={() => {
            setHover(true)
            if (settings.personality === "lively") setAwake(true)
          }}
          onPointerLeave={() => setHover(false)}
          onPointerMove={(event) => {
            if (!settings.surprises || event.pointerType === "touch" || open)
              return
            if (petted(event.clientX, event.timeStamp))
              setPlay({ mood: "loved", run: event.timeStamp })
          }}
          onClick={(event) => {
            if (!settings.surprises || !clicked(event.timeStamp)) return
            // The click that tips Justy over must not open the help again.
            event.preventBaseUIHandler()
            setOpen(false)
            setQuery("")
            setPlay({ mood: "dizzy", run: event.timeStamp })
          }}
        >
          <span className="relative inline-flex size-full items-center justify-center">
            {play?.mood === "loved" && (
              <JustyBurst key={play.run} kind="hearts" />
            )}
            {party && <JustyBurst kind="confetti" />}
            <Mascot size={slot ? "100%" : size} mood={mood} companion />
          </span>
        </PopoverTrigger>
        <PopoverContent
          side="top"
          align={slot ? "center" : left ? "start" : "end"}
          sideOffset={14}
          className="max-h-[min(70dvh,32rem)] w-[min(22rem,calc(100vw-2rem))] gap-3 overflow-y-auto rounded-3xl bg-popover bg-[radial-gradient(ellipse_at_0%_0%,#6366f125,transparent_65%)] p-4 shadow-xl"
        >
          <div className="flex items-center justify-between">
            <PopoverTitle className="text-base">Justy</PopoverTitle>
            <button
              type="button"
              aria-label={t("Close")}
              className="rounded-full p-2 hover:bg-muted"
              onClick={() => {
                setOpen(false)
                setQuery("")
              }}
            >
              <X size={15} />
            </button>
          </div>
          <label className="flex items-center gap-2 rounded-xl border bg-background/70 px-3 py-2">
            <Search size={16} />
            <input
              aria-label={t("Search help")}
              placeholder={t("Search help")}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              className="min-w-0 flex-1 bg-transparent text-sm outline-none"
            />
          </label>
          {shownTours.length > 0 && (
            <div className="flex flex-col gap-1">
              <p className="font-medium text-muted-foreground">
                {t("Let me show you")}
              </p>
              {shownTours.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setOpen(false)
                    setQuery("")
                    start(item)
                  }}
                  className="flex items-center gap-3 rounded-xl p-2 text-left text-sm font-medium hover:bg-muted"
                >
                  <Footprints className="size-4 shrink-0 text-primary" />
                  {t(item.title)}
                </button>
              ))}
            </div>
          )}
          {!query.trim() && (
            <p className="font-medium text-muted-foreground">
              {t("Help for this page")}
            </p>
          )}
          <div className="flex flex-col gap-1">
            {results.map((article) => (
              <Link
                key={article.id}
                href={helpPath(article.id)}
                onClick={() => setOpen(false)}
                className="group flex gap-3 rounded-xl p-2 hover:bg-muted"
              >
                <BookOpen className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                <span className="flex-1">
                  <strong className="text-sm font-medium">
                    {article.title}
                  </strong>
                  <span className="mt-1 block leading-relaxed text-muted-foreground">
                    {article.summary}
                  </span>
                </span>
                <ArrowUpRight size={14} />
              </Link>
            ))}
            {!results.length && !shownTours.length && (
              <p role="status" className="p-2 text-muted-foreground">
                {t("No matching articles.")}
              </p>
            )}
          </div>
          {onChat && !query.trim() && (
            <p className="border-t pt-3 leading-relaxed text-muted-foreground">
              {suggestion}
            </p>
          )}
          {onChat && (
            <button
              type="button"
              onClick={() => {
                const text = query.trim() || suggestion
                controller?.prepare(text, scope)
                setOpen(false)
                setQuery("")
                onChat()
              }}
              className="flex items-center justify-center gap-2 rounded-xl bg-primary px-3 py-2.5 text-sm font-medium text-primary-foreground"
            >
              <MessageSquarePlus size={16} />
              {t("Draft a question in a new chat")}
            </button>
          )}
        </PopoverContent>
      </Popover>
    </motion.div>
  )
  return slot ? createPortal(companion, slot.node) : companion
}
