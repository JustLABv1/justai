/** Many quick clicks make Justy dizzy. Returns true on the click that does it. */
export function createClickCounter(count = 6, within = 2500) {
  let times: number[] = []
  return (now: number) => {
    times = [...times, now].filter((time) => now - time <= within)
    if (times.length < count) return false
    times = []
    return true
  }
}

/** Petting is rubbing back and forth, not just passing over Justy. */
export function createPetting(turns = 4, within = 1600, distance = 8) {
  let edge: number | null = null
  let direction = 0
  let times: number[] = []
  return (x: number, now: number) => {
    edge ??= x
    const moved = x - edge
    const next = Math.sign(moved)
    if (next === direction) {
      edge = x
      return false
    }
    // Small jitters against the stroke are not a turn.
    if (Math.abs(moved) < distance) return false
    edge = x
    if (direction !== 0) times.push(now)
    direction = next
    times = times.filter((time) => now - time <= within)
    if (times.length < turns) return false
    times = []
    return true
  }
}

export type Milestone = "agent" | "tours"
const tourMark = (id: string) => "tour:" + id

/** Notes a finished tour. `all` is true once, when it was the last one open. */
export function finishTour(
  seen: string[],
  id: string,
  available: { id: string }[]
) {
  const next = [...new Set([...seen, tourMark(id)])]
  const all =
    !seen.includes("tours") &&
    available.length > 0 &&
    available.every((tour) => next.includes(tourMark(tour.id)))
  return { seen: all ? [...next, "tours"] : next, all }
}

const key = (account: string) => "justai.justy-milestones:" + account

export function readMilestones(account: string): string[] {
  try {
    const value = JSON.parse(localStorage.getItem(key(account)) ?? "[]")
    return Array.isArray(value)
      ? value.filter((item) => typeof item === "string")
      : []
  } catch {
    return []
  }
}
/** False when the browser keeps nothing: then better no party than one each time. */
export function writeMilestones(account: string, seen: string[]) {
  try {
    localStorage.setItem(key(account), JSON.stringify(seen))
    return true
  } catch {
    return false
  }
}
