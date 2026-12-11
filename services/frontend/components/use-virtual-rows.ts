"use client"

import {
  type RefObject,
  useCallback,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react"

// Renders only the rows of a long list that are in or near view. Rows may have
// any height: each is measured once shown, and rows not seen yet count with the
// average height of those measured so far.

type Options = {
  count: number
  keyAt: (index: number) => string
  estimate: number
  scrollRef: RefObject<HTMLElement | null>
  listRef: RefObject<HTMLElement | null>
  /** Extra room rendered above and below the view, in pixels. */
  overscan?: number
}

export type VirtualRow = { index: number; key: string; top: number }

/**
 * The element that scrolls the list. The ref is preferred, but a list mounted
 * inside it is laid out before the ref is set, so its nearest scrolling ancestor
 * stands in.
 */
function scrollerOf(
  scrollRef: RefObject<HTMLElement | null>,
  list: HTMLElement | null
) {
  if (scrollRef.current) return scrollRef.current
  for (let node = list?.parentElement; node; node = node.parentElement) {
    const overflow = getComputedStyle(node).overflowY
    if (overflow === "auto" || overflow === "scroll") return node
  }
  return null
}

function listTopIn(scroller: HTMLElement, list: HTMLElement | null) {
  if (!list) return 0
  return (
    list.getBoundingClientRect().top -
    scroller.getBoundingClientRect().top +
    scroller.scrollTop
  )
}

export function useVirtualRows({
  count,
  keyAt,
  estimate,
  scrollRef,
  listRef,
  overscan = 800,
}: Options) {
  const [heights, setHeights] = useState<ReadonlyMap<string, number>>(
    () => new Map()
  )
  const [view, setView] = useState({ top: 0, height: 0 })

  const keys = useMemo(
    () => Array.from({ length: count }, (_, index) => keyAt(index)),
    [count, keyAt]
  )
  // Where each row starts, and the list's full height.
  const { offsets, total, guess } = useMemo(() => {
    let sum = 0
    for (const height of heights.values()) sum += height
    const average = heights.size >= 5 ? sum / heights.size : estimate
    const starts = new Array<number>(keys.length)
    let at = 0
    for (let index = 0; index < keys.length; index += 1) {
      starts[index] = at
      at += heights.get(keys[index]) ?? average
    }
    return { offsets: starts, total: at, guess: average }
  }, [keys, estimate, heights])

  // What the callbacks below need of the latest render.
  const latest = useRef({ keys, offsets, heights, guess })
  useLayoutEffect(() => {
    latest.current = { keys, offsets, heights, guess }
  }, [keys, offsets, heights, guess])

  useLayoutEffect(() => {
    const scroller = scrollerOf(scrollRef, listRef.current)
    if (!scroller) return
    // The browser's own scroll anchoring would correct for measured rows a second time.
    scroller.style.overflowAnchor = "none"
    let frame = 0
    const read = () => {
      frame = 0
      const top = scroller.scrollTop - listTopIn(scroller, listRef.current)
      const height = scroller.clientHeight
      setView((current) =>
        current.top === top && current.height === height
          ? current
          : { top, height }
      )
    }
    read()
    const onScroll = () => {
      if (!frame) frame = window.requestAnimationFrame(read)
    }
    scroller.addEventListener("scroll", onScroll, { passive: true })
    const observer = new ResizeObserver(onScroll)
    observer.observe(scroller)
    return () => {
      scroller.removeEventListener("scroll", onScroll)
      observer.disconnect()
      if (frame) window.cancelAnimationFrame(frame)
    }
  }, [scrollRef, listRef, count])

  // Measures rows as they show and whenever they change size.
  const observerRef = useRef<ResizeObserver | null>(null)
  const waiting = useRef(new Set<HTMLElement>())
  useLayoutEffect(() => {
    let frame = 0
    const found = new Map<string, number>()
    const observer = new ResizeObserver((entries) => {
      const known = latest.current.heights
      for (const entry of entries) {
        const element = entry.target as HTMLElement
        const key = element.dataset.virtualKey
        if (!key) continue
        // A row taken out of the page reports no height; it keeps the one it had.
        if (!element.isConnected) continue
        const height = element.offsetHeight
        if (height === 0) continue
        if ((found.get(key) ?? known.get(key)) === height) continue
        found.set(key, height)
      }
      if (found.size && !frame) {
        frame = window.requestAnimationFrame(() => {
          frame = 0
          const updates = new Map(found)
          found.clear()
          setHeights((current) => {
            const next = new Map(current)
            for (const [key, height] of updates) next.set(key, height)
            return next
          })
        })
      }
    })
    observerRef.current = observer
    for (const element of waiting.current) observer.observe(element)
    waiting.current.clear()
    return () => {
      observer.disconnect()
      observerRef.current = null
      if (frame) window.cancelAnimationFrame(frame)
    }
  }, [])

  const measure = useCallback((element: HTMLElement | null) => {
    if (!element) return
    if (observerRef.current) observerRef.current.observe(element)
    else waiting.current.add(element)
    return () => {
      observerRef.current?.unobserve(element)
      waiting.current.delete(element)
    }
  }, [])

  // The rows in or near view.
  const rows = useMemo<VirtualRow[]>(() => {
    if (keys.length === 0) return []
    const from = view.top - overscan
    const to = view.top + Math.max(view.height, 600) + overscan
    let low = 0
    let high = keys.length - 1
    while (low < high) {
      const middle = (low + high) >> 1
      const end = offsets[middle] + (heights.get(keys[middle]) ?? guess)
      if (end < from) low = middle + 1
      else high = middle
    }
    const visible: VirtualRow[] = []
    for (let index = low; index < keys.length; index += 1) {
      if (offsets[index] > to) break
      visible.push({ index, key: keys[index], top: offsets[index] })
    }
    return visible
  }, [keys, offsets, heights, view, overscan, guess])

  // The row in the middle of the view: where the reader is.
  const centerIndex = useMemo(() => {
    if (keys.length === 0) return -1
    const middle = view.top + view.height / 2
    let low = 0
    let high = keys.length - 1
    while (low < high) {
      const index = (low + high + 1) >> 1
      if (offsets[index] <= middle) low = index
      else high = index - 1
    }
    return low
  }, [keys.length, offsets, view])

  // Rows near the target are measured only once they show, and measuring them
  // moves every row estimated by the average: the jump is made again, without
  // animation, until the target stays put.
  const settle = useRef(0)
  const scrollToIndex = useCallback(
    (
      index: number,
      align: "center" | "nearest" = "center",
      behavior: ScrollBehavior = "smooth"
    ) => {
      /** Scrolls toward the row; false once it is where it belongs. */
      const go = (how: ScrollBehavior) => {
        const scroller = scrollerOf(scrollRef, listRef.current)
        const { keys: order, offsets: starts, heights: known } = latest.current
        if (!scroller || index < 0 || index >= order.length) return false
        const height = known.get(order[index]) ?? latest.current.guess
        const top = listTopIn(scroller, listRef.current) + starts[index]
        const viewHeight = scroller.clientHeight
        let target: number
        if (align === "center") {
          target = top - (viewHeight - height) / 2
        } else {
          const current = scroller.scrollTop
          if (top >= current && top + height <= current + viewHeight) {
            return false
          }
          target = top < current ? top : top + height - viewHeight
        }
        target = Math.max(0, Math.round(target))
        if (Math.abs(scroller.scrollTop - target) <= 2) return false
        // Far away, an animation would pass, and measure, thousands of rows.
        const far = Math.abs(scroller.scrollTop - target) > viewHeight * 3
        scroller.scrollTo({ top: target, behavior: far ? "auto" : how })
        return true
      }
      window.clearTimeout(settle.current)
      const moved = go(behavior)
      let tries = 0
      const again = () => {
        tries += 1
        if (go("auto") && tries < 12) {
          settle.current = window.setTimeout(again, 120)
        }
      }
      if (moved) settle.current = window.setTimeout(again, 450)
    },
    [listRef, scrollRef]
  )

  return { rows, total, measure, scrollToIndex, centerIndex }
}
