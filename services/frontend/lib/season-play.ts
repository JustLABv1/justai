/** A local gust: strong near the nozzle, fading smoothly at its edge. */
export function seasonalWindImpulse(
  x: number,
  y: number,
  originX: number,
  originY: number,
  delta: number
) {
  const dx = x - originX
  const dy = y - originY
  const distance = Math.hypot(dx, dy)
  const strength = Math.max(0, 1 - distance / 260) ** 2
  const direction = dx < 0 ? -1 : 1
  const seconds = Math.max(0, Math.min(delta, 0.05))
  return {
    x: direction * strength * 1500 * seconds,
    y: -strength * 1100 * seconds,
  }
}

/** Snow must build up before frost spreads; writing keeps the prompt thawed. */
export function advanceSeasonalFrost(
  progress: number,
  snowDepth: number,
  idle: boolean,
  delta: number
) {
  if (!idle) return 0
  const target = Math.max(0, Math.min(1, (snowDepth - 1.2) / 3))
  const step = Math.max(0, Math.min(delta, 0.05)) / 35
  return Math.max(
    0,
    Math.min(1, progress + Math.max(-step, Math.min(step, target - progress)))
  )
}

/** How long the pointer must rest above the rim before the blower comes out. */
export const rimDwellMs = 350

/**
 * The strip just above the composer's top edge, where the pointer lingers when
 * it means to play with the leaves. It stops at the edge: moving into the
 * input to type must never summon the blower.
 */
export function pointerAboveRim(
  x: number,
  y: number,
  left: number,
  right: number,
  edge: number
) {
  return x >= left - 40 && x <= right + 40 && y > edge - 80 && y < edge + 6
}

/** True once the pointer has rested above the rim for the dwell time. */
export function rimIntentReached(
  now: number,
  restingSince: number,
  dwell = rimDwellMs
) {
  return restingSince > 0 && now - restingSince >= dwell
}

/** One stroke of an ice crystal; it appears once the frost has reached `at`. */
export type IceNeedle = {
  x1: number
  y1: number
  x2: number
  y2: number
  at: number
  weight: number
}

/** A repeatable stand-in for Math.random, so a resize keeps the same crystals. */
export function seededRandom(seed: number) {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let value = Math.imul(state ^ (state >>> 15), state | 1)
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61)
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296
  }
}

/**
 * Fern-like crystals that grow from the card's outline toward its middle. They
 * reach furthest in from the corners, so what is written there stays readable.
 */
export function iceCrystals(
  width: number,
  height: number,
  random = seededRandom(7)
) {
  const needles: IceNeedle[] = []
  if (width <= 0 || height <= 0) return needles
  const grow = (
    x: number,
    y: number,
    angle: number,
    length: number,
    from: number,
    until: number,
    level: number
  ) => {
    const step = level === 0 ? 5 : 3.5
    const steps = Math.max(1, Math.round(length / step))
    const bend = (random() - 0.5) * 0.05
    for (let i = 0; i < steps; i++) {
      const at = from + ((until - from) * (i + 1)) / steps
      const nextX = x + Math.cos(angle) * step
      const nextY = y + Math.sin(angle) * step
      needles.push({
        x1: x,
        y1: y,
        x2: nextX,
        y2: nextY,
        at,
        weight: (1 - i / steps) * (level === 0 ? 1 : level === 1 ? 0.6 : 0.4),
      })
      x = nextX
      y = nextY
      angle += bend
      // Ice branches at sixty degrees, shorter toward the tip.
      const left = length * (1 - (i + 1) / steps)
      const branch = left * (level === 0 ? 0.42 : 0.36) * (0.6 + random() * 0.6)
      if (level < 2 && branch > 4)
        for (const side of [-1, 1])
          grow(
            x,
            y,
            angle + (side * Math.PI) / 3,
            branch,
            at,
            Math.min(1, at + (1 - at) * 0.6),
            level + 1
          )
    }
  }
  const outline = 2 * (width + height)
  /** A place on the outline, the way inward and how close the next corner is. */
  const rim = (at: number) => {
    const [x, y, inward] =
      at < width
        ? [at, 0, Math.PI / 2]
        : at < width + height
          ? [width, at - width, Math.PI]
          : at < 2 * width + height
            ? [2 * width + height - at, height, -Math.PI / 2]
            : [0, outline - at, 0]
    const corner = Math.hypot(Math.min(x, width - x), Math.min(y, height - y))
    return { x, y, inward, near: Math.max(0, 1 - corner / 170) }
  }
  for (let at = random() * 8; at < outline;) {
    const { x, y, inward, near } = rim(at)
    const large = random() < 0.12 + near * 0.28
    const reach = large
      ? Math.min(height * 0.3, 34) * (0.5 + random() * 0.5) +
        Math.min(height * 0.5, 80) * near * random()
      : 4 + random() ** 2 * 12
    const from = 0.02 + random() * 0.35 * (1 - near)
    grow(
      x,
      y,
      inward + (random() - 0.5) * 1.9,
      reach,
      from,
      0.65 + random() * 0.35,
      large ? 0 : 1
    )
    at += large ? 9 + random() * 12 : 3 + random() * 6
  }
  // Rime between the crystals: dense at the rim, gone a few pixels further in.
  for (let i = 0; i < outline * 2.4; i++) {
    const { x, y, inward, near } = rim(random() * outline)
    const depth = random() ** 2.6 * (14 + near * 26)
    const x1 = x + Math.cos(inward) * depth
    const y1 = y + Math.sin(inward) * depth
    const angle = random() * Math.PI
    const length = 0.4 + random() * 1.4
    needles.push({
      x1,
      y1,
      x2: x1 + Math.cos(angle) * length,
      y2: y1 + Math.sin(angle) * length,
      at: Math.min(1, 0.05 + (depth / 40) * 0.6 + random() * 0.35),
      weight: random() * 0.35,
    })
  }
  return needles
}

export type IceShard = { points: [number, number][]; x: number; y: number }

/** Cuts the ice into pieces around the point where it was hit. */
export function iceShards(
  width: number,
  height: number,
  hitX: number,
  hitY: number,
  random = Math.random
) {
  const reach = Math.max(
    ...[0, width].flatMap((x) =>
      [0, height].map((y) => Math.hypot(x - hitX, y - hitY))
    )
  )
  const rays = 19
  const angles = Array.from(
    { length: rays },
    (_, i) => ((i + (random() - 0.5) * 0.6) / rays) * Math.PI * 2
  )
  const rings = [0]
  for (let ring = 20; ring < reach; ring = ring * 1.3 + 14) rings.push(ring)
  // Straight edges between two rays cut the corner, so the last ring lies further out.
  rings.push(reach * 1.4)
  const grid = rings.map((ring, i) =>
    angles.map((angle): [number, number] => {
      const distance =
        ring * (i === 0 || i === rings.length - 1 ? 1 : 0.86 + random() * 0.28)
      return [
        hitX + Math.cos(angle) * distance,
        hitY + Math.sin(angle) * distance,
      ]
    })
  )
  const shards: IceShard[] = []
  for (let ring = 0; ring < rings.length - 1; ring++)
    for (let ray = 0; ray < rays; ray++) {
      const next = (ray + 1) % rays
      const points: [number, number][] = [
        grid[ring][ray],
        grid[ring + 1][ray],
        grid[ring + 1][next],
        grid[ring][next],
      ]
      const inside = points.map(([x, y]) => [
        Math.max(0, Math.min(width, x)),
        Math.max(0, Math.min(height, y)),
      ])
      shards.push({
        points,
        x: inside.reduce((sum, p) => sum + p[0], 0) / inside.length,
        y: inside.reduce((sum, p) => sum + p[1], 0) / inside.length,
      })
    }
  return shards
}
