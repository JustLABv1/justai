"use client"

import { useLayoutEffect, useRef, type RefObject } from "react"
import type { BlankRange } from "@/lib/prompt-library"

/**
 * Shows the open blanks of an inserted prompt as chips inside the message
 * field. A textarea cannot hold elements, so this is a copy of its text laid
 * exactly over it: the text is invisible and only the blanks are drawn. The
 * field underneath stays a normal textarea for typing, selecting and pasting.
 */
export function ComposerBlankHighlights({
  field,
  text,
  ranges,
}: {
  field: RefObject<HTMLTextAreaElement | null>
  text: string
  ranges: BlankRange[]
}) {
  const overlay = useRef<HTMLDivElement>(null)

  // The copy takes the field's box, type and scroll position, so its line
  // breaks fall in the same places.
  useLayoutEffect(() => {
    const node = field.current
    const mirror = overlay.current
    if (!node || !mirror) return
    const align = () => {
      const style = getComputedStyle(node)
      for (const property of [
        "fontFamily",
        "fontSize",
        "fontWeight",
        "fontStyle",
        "fontStretch",
        "fontVariant",
        "fontKerning",
        "fontFeatureSettings",
        "fontVariationSettings",
        "fontOpticalSizing",
        "textRendering",
        "textAlign",
        "direction",
        "letterSpacing",
        "wordSpacing",
        "lineHeight",
        "textIndent",
        "textTransform",
        "tabSize",
        "paddingTop",
        "paddingRight",
        "paddingBottom",
        "paddingLeft",
        "borderTopWidth",
        "borderRightWidth",
        "borderBottomWidth",
        "borderLeftWidth",
        "boxSizing",
        "wordBreak",
      ] as const) {
        mirror.style[property] = style[property]
      }
      // Without the scrollbar's width, which the text does not use either.
      const scrollbar =
        node.offsetWidth -
        node.clientWidth -
        parseFloat(style.borderLeftWidth) -
        parseFloat(style.borderRightWidth)
      mirror.style.width = `${node.offsetWidth - Math.max(0, scrollbar)}px`
      mirror.style.height = `${node.offsetHeight}px`
      // Placed by where both actually are on screen, whatever element the
      // copy is positioned against.
      const target = node.getBoundingClientRect()
      const current = mirror.getBoundingClientRect()
      const left = parseFloat(mirror.style.left) || 0
      const top = parseFloat(mirror.style.top) || 0
      mirror.style.left = `${left + target.left - current.left}px`
      mirror.style.top = `${top + target.top - current.top}px`
      mirror.scrollTop = node.scrollTop
    }
    align()
    const scrolled = () => {
      mirror.scrollTop = node.scrollTop
    }
    node.addEventListener("scroll", scrolled)
    const resized = new ResizeObserver(align)
    resized.observe(node)
    window.addEventListener("resize", align)
    return () => {
      window.removeEventListener("resize", align)
      node.removeEventListener("scroll", scrolled)
      resized.disconnect()
    }
  }, [field, text, ranges.length])

  if (!ranges.length) return null
  const parts: React.ReactNode[] = []
  let last = 0
  for (const range of ranges) {
    parts.push(text.slice(last, range.start))
    parts.push(
      <mark
        className="rounded-[0.3rem] bg-primary/20 text-transparent ring-1 ring-primary/50"
        key={range.start}
      >
        {text.slice(range.start, range.end)}
      </mark>
    )
    last = range.end
  }
  // A final line break only takes room in the copy when something follows it.
  parts.push(`${text.slice(last)} `)

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute top-0 left-0 overflow-hidden border-solid border-transparent break-words whitespace-pre-wrap text-transparent"
      ref={overlay}
    >
      {parts}
    </div>
  )
}
