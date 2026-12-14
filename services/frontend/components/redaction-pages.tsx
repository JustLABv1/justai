"use client"

import {
  memo,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent,
} from "react"
import { useTranslations } from "@/components/locale-provider"
import { pseudonymBars, type PlacedPseudonym } from "@/lib/pseudonymize"
import {
  redactedWords,
  redactionBars,
  type PlacedPage,
  type RedactionRange,
} from "@/lib/redaction"
import { cn } from "@/lib/utils"
import styles from "./tools-view.module.css"

export type TextSelection = RedactionRange & { x: number; y: number }

type Box = { x0: number; y0: number; x1: number; y1: number }

function place(page: PlacedPage, box: Box): CSSProperties {
  return {
    left: `${(100 * box.x0) / page.width}%`,
    top: `${(100 * box.y0) / page.height}%`,
    width: `${(100 * (box.x1 - box.x0)) / page.width}%`,
    height: `${(100 * (box.y1 - box.y0)) / page.height}%`,
  }
}

/**
 * The pages of a PDF as they look in the original. Dragging over the words
 * selects them; whole words only, because that is what the export covers.
 */
export function RedactionPages({
  pages,
  active,
  focused,
  preview,
  pseudonyms,
  selection,
  onSelect,
}: {
  pages: PlacedPage[]
  active: RedactionRange[]
  focused?: RedactionRange & { id: string }
  preview: boolean
  /** In a pseudonymization, the preview shows placeholders instead of bars. */
  pseudonyms?: PlacedPseudonym[]
  selection: RedactionRange | null
  onSelect: (selection: TextSelection | null) => void
}) {
  const { t } = useTranslations()
  const rootRef = useRef<HTMLDivElement>(null)
  const anchorRef = useRef<RedactionRange | null>(null)
  const [dragged, setDragged] = useState<RedactionRange | null>(null)
  const chosen = dragged ?? selection
  const labelled =
    preview && pseudonyms ? pseudonymBars(pages, pseudonyms) : null

  function wordAt(event: PointerEvent): RedactionRange | null {
    const element = document
      .elementFromPoint(event.clientX, event.clientY)
      ?.closest<HTMLElement>("[data-word]")
    if (!element || !rootRef.current?.contains(element)) return null
    const [page, word] = element.dataset.word!.split("-").map(Number)
    const { start, end } = pages[page].words[word]
    return { start, end }
  }

  function press(event: PointerEvent) {
    if (preview || event.button !== 0) return
    const word = wordAt(event)
    if (word) event.currentTarget.setPointerCapture(event.pointerId)
    anchorRef.current = word
    setDragged(word)
    onSelect(null)
  }

  function drag(event: PointerEvent) {
    const anchor = anchorRef.current
    const word = anchor && wordAt(event)
    if (!word) return
    setDragged({
      start: Math.min(anchor.start, word.start),
      end: Math.max(anchor.end, word.end),
    })
  }

  function release() {
    anchorRef.current = null
    setDragged(null)
    const root = rootRef.current
    if (!dragged || !root) return
    for (const [index, page] of pages.entries()) {
      const [first] = redactedWords(page, [dragged])
      if (first === undefined) continue
      const origin = root.getBoundingClientRect()
      const word = root
        .querySelector(`[data-word="${index}-${first}"]`)!
        .getBoundingClientRect()
      onSelect({
        ...dragged,
        x: word.left + word.width / 2 - origin.left,
        y: word.top - origin.top,
      })
      return
    }
  }

  return (
    <div
      ref={rootRef}
      className={cn("space-y-4 select-none", !preview && "cursor-text")}
      onPointerDown={press}
      onPointerMove={drag}
      onPointerUp={release}
      onPointerCancel={() => {
        anchorRef.current = null
        setDragged(null)
      }}
    >
      {pages.map((page, index) => (
        <div
          key={index}
          role="group"
          aria-label={t("Page {value0}", { value0: index + 1 })}
          className="@container relative overflow-hidden rounded-xs bg-white shadow-md"
          style={{ aspectRatio: `${page.width} / ${page.height}` }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element -- a data URL made from the upload */}
          <img
            src={page.image}
            alt=""
            draggable={false}
            className="absolute inset-0 size-full"
          />
          {labelled?.[index].map((bar, barIndex) => (
            <span
              key={barIndex}
              className={cn(
                "absolute flex items-center justify-center overflow-hidden rounded-[1px] bg-[#e6edff] leading-none font-medium whitespace-nowrap text-[#1d4fd8]",
                styles.bar
              )}
              style={{
                ...place(page, bar),
                fontSize: `${(70 * (bar.y1 - bar.y0)) / page.width}cqw`,
              }}
            >
              {bar.label}
            </span>
          ))}
          {!labelled &&
            redactionBars(page, redactedWords(page, active)).map((bar) => (
              <span
                key={bar.index}
                className={cn(
                  "absolute rounded-[1px] motion-safe:transition-colors motion-safe:duration-300",
                  preview ? "bg-black" : "bg-[#2675ff]/30",
                  styles.bar
                )}
                style={place(page, bar)}
              />
            ))}
          {!preview && focused && (
            <Bars
              page={page}
              range={focused}
              className="bg-[#2675ff]/30"
              finding={focused.id}
            />
          )}
          {!preview && chosen && (
            <Bars page={page} range={chosen} className="bg-black/20" />
          )}
          {!preview && <Words page={page} index={index} />}
        </div>
      ))}
    </div>
  )
}

function Bars({
  page,
  range,
  className,
  finding,
}: {
  page: PlacedPage
  range: RedactionRange
  className: string
  finding?: string
}) {
  return redactionBars(page, redactedWords(page, [range])).map((bar) => (
    <span
      key={bar.index}
      data-finding={finding}
      className={cn("absolute rounded-[1px]", className)}
      style={place(page, bar)}
    />
  ))
}

/** Invisible words over the page image, for selecting and for screen readers. */
const Words = memo(function Words({
  page,
  index,
}: {
  page: PlacedPage
  index: number
}) {
  return page.words.map((word, wordIndex) => (
    <span
      key={wordIndex}
      data-word={`${index}-${wordIndex}`}
      className="absolute overflow-hidden leading-none whitespace-pre text-transparent"
      style={{
        ...place(page, word),
        fontSize: `${(80 * (word.y1 - word.y0)) / page.width}cqw`,
      }}
    >
      {word.text}{" "}
    </span>
  ))
})
