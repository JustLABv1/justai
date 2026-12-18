"use client"

import { Pause, Play, Volume2, VolumeX } from "lucide-react"
import { useEffect, useMemo, useRef, useState, type RefObject } from "react"
import { useTranslations } from "@/components/locale-provider"
import { Button } from "@/components/panelui/button"
import { Tooltip } from "@/components/panelui/tooltip"
import { Soundwave } from "./panelui/soundwave"
import { cn } from "@/lib/utils"

export type PlayerSegment = {
  id: string
  startOffsetMs: number
  endOffsetMs: number
  /** Speaker colour; absent before speakers are separated. */
  color?: string
  speaker?: string
  text: string
}

const SPEEDS = [1, 1.25, 1.5, 2]
const STEP_MS = 5000
/** Pauses up to this long inside one speaker's turn are drawn as part of it. */
const MERGE_GAP_MS = 2500

function clock(ms: number) {
  const total = Math.max(0, Math.floor(ms / 1000))
  const hours = Math.floor(total / 3600)
  const minutes = Math.floor((total % 3600) / 60)
  const seconds = String(total % 60).padStart(2, "0")
  return hours
    ? `${hours}:${String(minutes).padStart(2, "0")}:${seconds}`
    : `${minutes}:${seconds}`
}

/**
 * Controls for a recording whose timeline is its transcript: every passage is
 * drawn where it was said, in its speaker's colour, so the bar shows who talks
 * when and a click lands on a passage. The media element stays the source of
 * truth; this only reads and steers it.
 */
export function MediaPlayerBar({
  mediaRef,
  playing,
  durationMs,
  segments,
  onSeek,
  className,
  sample,
}: {
  mediaRef: RefObject<HTMLMediaElement | null>
  playing: boolean
  durationMs: number
  segments: PlayerSegment[]
  /** Seek and bring the transcript along; plays nothing by itself. */
  onSeek: (offsetMs: number) => void
  className?: string
  sample?: { levels: readonly number[]; label: string; onError: () => void }
}) {
  const { t } = useTranslations()
  const trackRef = useRef<HTMLDivElement>(null)
  const [timeMs, setTimeMs] = useState(0)
  const [speed, setSpeed] = useState(1)
  const [muted, setMuted] = useState(false)
  const [hoverMs, setHoverMs] = useState<number | null>(null)
  const dragging = useRef(false)

  // timeupdate fires a few times a second; follow the clock every frame while playing.
  useEffect(() => {
    const media = mediaRef.current
    if (!media) return
    let frame = 0
    const read = () => setTimeMs(Math.round(media.currentTime * 1000))
    const loop = () => {
      read()
      frame = requestAnimationFrame(loop)
    }
    read()
    if (
      playing &&
      !window.matchMedia("(prefers-reduced-motion: reduce)").matches
    )
      frame = requestAnimationFrame(loop)
    media.addEventListener("seeked", read)
    media.addEventListener("timeupdate", read)
    return () => {
      cancelAnimationFrame(frame)
      media.removeEventListener("seeked", read)
      media.removeEventListener("timeupdate", read)
    }
  }, [mediaRef, playing])

  const step = sample ? 1000 : STEP_MS
  const total = Math.max(
    durationMs,
    segments.reduce((end, s) => Math.max(end, s.endOffsetMs), 0),
    1
  )
  const share = (ms: number) => `${Math.min(100, (ms / total) * 100)}%`
  const at = (clientX: number) => {
    const rect = trackRef.current?.getBoundingClientRect()
    if (!rect || rect.width <= 0) return 0
    return Math.round(
      Math.max(0, Math.min(1, (clientX - rect.left) / rect.width)) * total
    )
  }
  const seek = (ms: number) => {
    const target = Math.max(0, Math.min(total, ms))
    setTimeMs(target)
    onSeek(target)
  }
  const toggle = () => {
    const media = mediaRef.current
    if (!media) return
    if (media.paused) void media.play().catch(() => sample?.onError())
    else media.pause()
  }
  const cycleSpeed = () => {
    const next = SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length]
    setSpeed(next)
    if (mediaRef.current) mediaRef.current.playbackRate = next
  }
  const toggleMute = () => {
    const next = !muted
    setMuted(next)
    if (mediaRef.current) mediaRef.current.muted = next
  }
  // Live transcripts arrive as many short passages; drawing each one reads
  // as a barcode. A speaker's passages with short pauses become one run.
  const runs = useMemo(() => {
    const merged: Array<{ start: number; end: number; color?: string }> = []
    for (const s of [...segments].sort(
      (a, b) => a.startOffsetMs - b.startOffsetMs
    )) {
      const last = merged.at(-1)
      if (
        last &&
        last.color === s.color &&
        s.startOffsetMs - last.end <= MERGE_GAP_MS
      )
        last.end = Math.max(last.end, s.endOffsetMs)
      else
        merged.push({
          start: s.startOffsetMs,
          end: s.endOffsetMs,
          color: s.color,
        })
    }
    return merged
  }, [segments])
  const hovered =
    hoverMs === null
      ? null
      : (segments.find(
          (s) => s.startOffsetMs <= hoverMs && hoverMs < s.endOffsetMs
        ) ?? null)

  return (
    <div className={cn("flex min-w-0 items-center gap-2", className)}>
      <Button
        aria-label={[playing ? t("Pause") : t("Play"), sample?.label]
          .filter(Boolean)
          .join(" · ")}
        className={cn(
          "shrink-0",
          sample &&
            "size-10 bg-[var(--voice,var(--primary))] text-white hover:bg-[var(--voice,var(--primary))] hover:brightness-110"
        )}
        onClick={toggle}
        shape="pill"
        size="icon"
      >
        {playing ? <Pause aria-hidden="true" /> : <Play aria-hidden="true" />}
      </Button>
      {!sample && (
        <span className="w-11 shrink-0 text-right text-xs text-muted-foreground tabular-nums">
          {clock(timeMs)}
        </span>
      )}

      {/* The layer over the page keeps the hint from being cut off by the player's panel. */}
      <Tooltip
        open={hoverMs !== null}
        trackCursorAxis="x"
        disableHoverablePopup
      >
        <Tooltip.Trigger
          render={<div ref={trackRef} />}
          closeOnClick={false}
          aria-label={[t("Playback position"), sample?.label]
            .filter(Boolean)
            .join(" · ")}
          aria-valuemax={Math.round(total / 1000)}
          aria-valuemin={0}
          aria-valuenow={Math.round(timeMs / 1000)}
          aria-valuetext={`${clock(timeMs)} / ${clock(total)}`}
          className={cn(
            "relative min-w-0 flex-1 cursor-pointer touch-none overflow-visible rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring",
            sample
              ? "flex h-12 items-center text-[color:var(--voice,var(--primary))]"
              : "h-8 bg-muted"
          )}
          onKeyDown={(event) => {
            const moves: Record<string, number> = {
              ArrowLeft: timeMs - step,
              ArrowRight: timeMs + step,
              Home: 0,
              End: total,
            }
            if (event.key in moves) {
              event.preventDefault()
              seek(moves[event.key])
            } else if (event.key === " " || event.key === "Enter") {
              event.preventDefault()
              toggle()
            }
          }}
          onPointerDown={(event) => {
            dragging.current = true
            event.currentTarget.setPointerCapture(event.pointerId)
            seek(at(event.clientX))
          }}
          onPointerLeave={() => setHoverMs(null)}
          onPointerMove={(event) => {
            const ms = at(event.clientX)
            setHoverMs(ms)
            if (dragging.current) seek(ms)
          }}
          onLostPointerCapture={() => {
            dragging.current = false
          }}
          onPointerUp={() => {
            dragging.current = false
          }}
          role="slider"
          tabIndex={0}
        >
          {sample ? (
            <>
              <Soundwave
                aria-hidden="true"
                variant="bars"
                mode="static"
                centered
                levels={sample.levels}
                progress={timeMs / total}
                bars={sample.levels.length}
                barWidth={2.5}
                height={42}
                className="pointer-events-none w-full"
              />
              {(playing || timeMs > 0) && (
                <span
                  aria-hidden
                  className="pointer-events-none absolute inset-y-1 w-0.5 rounded-full bg-current shadow-[0_0_8px_currentColor]"
                  style={{ left: share(timeMs) }}
                />
              )}
            </>
          ) : (
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 overflow-hidden rounded-md"
            >
              {/* Quiet stretches stay dotted, as on the processing timeline. */}
              <span
                className="absolute inset-0"
                style={{
                  backgroundImage:
                    "radial-gradient(circle, color-mix(in oklab, var(--muted-foreground) 30%, transparent) 0.6px, transparent 0.9px)",
                  backgroundSize: "4px 4px",
                }}
              />
              <span
                className="absolute inset-y-0 left-0 bg-primary/10"
                style={{ width: share(timeMs) }}
              />
              {runs.map((run) => (
                <span
                  className="absolute inset-y-2 rounded-[3px] transition-opacity duration-300"
                  key={run.start}
                  style={{
                    left: share(run.start),
                    width: `max(3px, ${share(run.end - run.start)})`,
                    background: run.color ?? "var(--muted-foreground)",
                    opacity:
                      run.end <= timeMs ? 0.9 : run.start <= timeMs ? 0.7 : 0.4,
                  }}
                />
              ))}
              <span
                className="absolute inset-y-1 w-0.5 -translate-x-1/2 rounded-full bg-primary"
                style={{ left: share(timeMs) }}
              />
            </span>
          )}
        </Tooltip.Trigger>
        {hoverMs !== null ? (
          <Tooltip.Content
            aria-hidden="true"
            arrow={false}
            className="pointer-events-none"
            variant="outline"
          >
            <span className="font-medium tabular-nums">{clock(hoverMs)}</span>
            {hovered?.speaker ? (
              <span style={{ color: hovered.color }}> · {hovered.speaker}</span>
            ) : null}
            {hovered ? (
              <span className="mt-0.5 line-clamp-2 text-muted-foreground">
                {hovered.text}
              </span>
            ) : null}
          </Tooltip.Content>
        ) : null}
      </Tooltip>

      <span className="w-11 shrink-0 text-xs text-muted-foreground tabular-nums">
        {clock(sample && (playing || timeMs > 0) ? timeMs : total)}
      </span>
      {!sample && (
        <>
          <Button
            aria-label={t("Playback speed")}
            className="w-11 shrink-0 px-0 tabular-nums"
            onClick={cycleSpeed}
            size="sm"
            variant="ghost"
          >
            {speed}×
          </Button>
          <Button
            aria-label={muted ? t("Unmute") : t("Mute")}
            className="shrink-0"
            onClick={toggleMute}
            size="icon-sm"
            variant="ghost"
          >
            {muted ? (
              <VolumeX aria-hidden="true" />
            ) : (
              <Volume2 aria-hidden="true" />
            )}
          </Button>
        </>
      )}
    </div>
  )
}
