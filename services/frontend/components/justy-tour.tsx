"use client"

import { useEffect, useEffectEvent, useRef, useState } from "react"
import { createPortal } from "react-dom"
import { useRouter } from "next/navigation"
import { motion, useReducedMotion } from "motion/react"
import { ArrowRight, MousePointerClick, RotateCcw, X } from "lucide-react"
import { useTranslations } from "./locale-provider"
import { useJustyMilestones, useJustyTour } from "./justy-state"
import { JustyBurst } from "@/components/justy-burst"
import { Mascot } from "./mascot"
import { Button } from "./panelui/button"
import { useJustySettings } from "@/lib/mascot-preference"
import {
  placeTourBubble,
  resolveTourStep,
  type JustyTour as Tour,
} from "@/lib/justy-tours"

/** How long a control may be gone before Justy moves on, back, or asks. */
const forwardDelay = 250
const backDelay = 1500
const missingDelay = 6000
const dialogs = '[role="dialog"], [role="alertdialog"]'

type Frame = {
  x: number
  y: number
  ring: { left: number; top: number; width: number; height: number } | null
  state: "step" | "waiting" | "missing"
}

function findTarget(id: string) {
  for (const element of document.querySelectorAll<HTMLElement>(
    `[data-justy="${id}"]`
  )) {
    const rect = element.getBoundingClientRect()
    if (
      rect.width > 0 &&
      rect.height > 0 &&
      getComputedStyle(element).visibility !== "hidden"
    )
      return element
  }
  return null
}

/** The controls on screen. Behind an open dialog that takes part, none count. */
function findTargets(tour: Tour) {
  const found = tour.steps.map((step) => findTarget(step.target))
  return found.some((element) => element?.closest(dialogs))
    ? found.map((element) => (element?.closest(dialogs) ? element : null))
    : found
}

/** True while something else, such as an open menu or a scrolled edge, covers it. */
function isCovered(element: HTMLElement, rect: DOMRect, host: HTMLElement) {
  const hit = document.elementFromPoint(
    rect.left + rect.width / 2,
    rect.top + rect.height / 2
  )
  return Boolean(
    hit &&
    !host.contains(hit) &&
    !element.contains(hit) &&
    !hit.contains(element)
  )
}

/** Gives the tour that was started, wherever it leads. Mounted once per workspace. */
export function JustyTour({ tours }: { tours: Tour[] }) {
  const { tour, run } = useJustyTour()
  return tour ? <ActiveTour key={run} tour={tour} tours={tours} /> : null
}

function ActiveTour({ tour, tours }: { tour: Tour; tours: Tour[] }) {
  const { t } = useTranslations()
  const router = useRouter()
  const { start, stop } = useJustyTour()
  const { tourFinished } = useJustyMilestones()
  const settings = useJustySettings()
  const reduced = Boolean(useReducedMotion()) || settings.reduced
  const left = settings.side === "left"
  const [index, setIndex] = useState(0)
  const [frame, setFrame] = useState<Frame | null>(null)
  const bubble = useRef<HTMLElement>(null)
  const current = useRef<HTMLElement | null>(null)
  // The layer is one element that moves between the page and an open dialog.
  // Inside the dialog it can be clicked without closing it, and as a popover it
  // sits above everything whatever the dialog clips or transforms.
  const [host] = useState(() => {
    const element = document.createElement("div")
    element.setAttribute("popover", "manual")
    element.style.cssText =
      "position:fixed;inset:0;width:100vw;height:100dvh;max-width:none;max-height:none;margin:0;padding:0;border:0;background:none;overflow:hidden;pointer-events:none;color:inherit;z-index:100"
    return element
  })
  const finished = index >= tour.steps.length
  const step = finished ? undefined : tour.steps[index]

  useEffect(() => {
    // Already in the middle of it, for example with a transcript open: stay.
    if (findTargets(tour).some(Boolean)) return
    const here = window.location.pathname + window.location.search
    if (here !== tour.path) router.push(tour.path)
  }, [router, tour])

  useEffect(() => () => host.remove(), [host])

  useEffect(() => {
    let request = 0
    let lastSearch = 0
    let goneSince = 0
    let scrolled = false
    let element: HTMLElement | null = null
    let shown = ""
    current.current = null

    function tick(now: number) {
      request = requestAnimationFrame(tick)
      let state: Frame["state"] = "waiting"
      if (!finished && now - lastSearch > 100) {
        lastSearch = now
        const targets = findTargets(tour)
        element = targets[index]
        current.current = element
        if (element) goneSince = 0
        else {
          goneSince ||= now
          const next = resolveTourStep(index, targets.map(Boolean))
          if (
            next !== null &&
            now - goneSince > (next > index ? forwardDelay : backDelay)
          ) {
            setIndex(next)
            return
          }
        }
      }
      // Removed since the last search, for example with the dialog around it.
      if (element && !element.isConnected) {
        element = null
        goneSince = now
      }
      if (element) state = "step"
      else if (goneSince && now - goneSince > missingDelay) state = "missing"

      // A control that is replaced by the next one leaves the bubble in place.
      if (!element && !finished && now - goneSince < 700 && shown)
        if (host.isConnected) return

      const dialog = element?.closest<HTMLElement>(dialogs)
      // Any other open dialog hosts the bubble too, or a click on it would
      // count as a click outside and close that dialog.
      const parent =
        dialog ??
        [
          ...document.querySelectorAll<HTMLElement>(
            '[role="dialog"][data-open]'
          ),
        ].at(-1) ??
        document.body
      if (host.parentElement !== parent || !host.isConnected) {
        parent.append(host)
        if (typeof host.showPopover === "function") host.showPopover()
      }

      const screen = { width: window.innerWidth, height: window.innerHeight }
      const size = {
        width: bubble.current?.offsetWidth || 320,
        height: bubble.current?.offsetHeight || 160,
      }
      let next: Frame = {
        x: left ? 16 : Math.max(12, screen.width - size.width - 24),
        y: Math.max(12, screen.height - size.height - 24),
        ring: null,
        state,
      }
      if (element) {
        const rect = element.getBoundingClientRect()
        if (!scrolled) {
          scrolled = true
          if (rect.top < 60 || rect.bottom > screen.height - 60)
            element.scrollIntoView({
              block: rect.height > screen.height * 0.8 ? "start" : "center",
              behavior: reduced ? "auto" : "smooth",
            })
        }
        const place = placeTourBubble(
          rect,
          size,
          screen,
          dialog?.getBoundingClientRect()
        )
        next = {
          x: Math.round(place.x),
          y: Math.round(place.y),
          ring: isCovered(element, rect, host)
            ? null
            : {
                left: Math.round(rect.left) - 6,
                top: Math.round(rect.top) - 6,
                width: Math.round(rect.width) + 12,
                height: Math.round(rect.height) + 12,
              },
          state,
        }
      }
      const key = JSON.stringify(next)
      if (key !== shown) {
        shown = key
        setFrame(next)
      }
    }
    request = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(request)
  }, [finished, host, index, left, reduced, tour])

  useEffect(() => {
    if (step?.advance !== "click") return
    function click(event: MouseEvent) {
      if (
        event.target instanceof Node &&
        current.current?.contains(event.target)
      )
        setIndex(index + 1)
    }
    document.addEventListener("click", click, true)
    return () => document.removeEventListener("click", click, true)
  }, [index, step?.advance])

  // In a dialog, Escape closes the dialog; the tour then returns to its opener.
  useEffect(() => {
    function key(event: KeyboardEvent) {
      if (event.key === "Escape" && !host.parentElement?.closest(dialogs))
        stop()
    }
    document.addEventListener("keydown", key)
    return () => document.removeEventListener("keydown", key)
  }, [host, stop])

  useEffect(() => {
    if (!finished) return
    const timer = setTimeout(stop, 8000)
    return () => clearTimeout(timer)
  }, [finished, stop])

  const finish = useEffectEvent(() => tourFinished(tour.id, tours))
  useEffect(() => {
    if (finished) finish()
  }, [finished])

  if (!frame) return null
  const missing = !finished && frame.state === "missing"
  const text = finished
    ? t("That was the tour. Click me whenever you want to see it again.")
    : missing
      ? t(
          tour.missing ??
            "I can't find the next step here. It may be on another page, or not available to you."
        )
      : frame.state === "waiting"
        ? t("One moment, I'm looking for the right spot …")
        : t(step?.text ?? "")
  return createPortal(
    <>
      {frame.ring && !finished && (
        <span
          aria-hidden
          className="absolute rounded-2xl border-2 border-primary shadow-[0_0_0_4px_color-mix(in_oklab,var(--primary)_25%,transparent),0_0_28px_color-mix(in_oklab,var(--primary)_45%,transparent)]"
          style={frame.ring}
        />
      )}
      <motion.aside
        ref={bubble}
        aria-label={t(tour.title)}
        className="pointer-events-auto absolute top-0 left-0 w-[min(20rem,calc(100vw-1.5rem))] rounded-3xl border bg-popover p-4 text-popover-foreground shadow-xl"
        initial={reduced ? false : { x: frame.x, y: frame.y + 12, opacity: 0 }}
        animate={{ x: frame.x, y: frame.y, opacity: 1 }}
        transition={
          reduced
            ? { duration: 0 }
            : { type: "spring", stiffness: 170, damping: 24 }
        }
      >
        <div className="flex items-center gap-3">
          <span className="relative inline-flex">
            {finished && settings.surprises && <JustyBurst kind="confetti" />}
            <Mascot
              companion
              size={44}
              mood={
                finished
                  ? "celebrating"
                  : missing
                    ? "confused"
                    : frame.state === "waiting"
                      ? "searching"
                      : "curious"
              }
            />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-sm leading-snug font-semibold">
              {t(tour.title)}
            </p>
            {!finished && (
              <p className="text-xs text-muted-foreground tabular-nums">
                {t("Step {value0} of {value1}", {
                  value0: index + 1,
                  value1: tour.steps.length,
                })}
              </p>
            )}
          </div>
          <Button
            aria-label={t("End tour")}
            title={t("End tour")}
            onClick={stop}
            size="icon-sm"
            variant="ghost"
          >
            <X />
          </Button>
        </div>
        <p role="status" className="mt-3 text-sm leading-relaxed">
          {text}
        </p>
        {missing ? (
          <div className="mt-3 flex justify-end">
            <Button size="sm" onClick={() => start(tour)}>
              <RotateCcw />
              {t("Start again")}
            </Button>
          </div>
        ) : step && frame.state === "step" ? (
          step.advance === "next" ? (
            <div className="mt-3 flex justify-end">
              <Button size="sm" onClick={() => setIndex(index + 1)}>
                {t("Continue")}
                <ArrowRight />
              </Button>
            </div>
          ) : (
            <p className="mt-3 flex items-center gap-2 text-xs text-muted-foreground">
              <MousePointerClick aria-hidden className="size-4" />
              {t("Your turn: click the highlighted button.")}
            </p>
          )
        ) : null}
      </motion.aside>
    </>,
    host
  )
}
