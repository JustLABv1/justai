import type { AgentWorkflowEdge } from "./types.ts"

/**
 * Groups node keys into the levels they run in: each node sits one level
 * below the deepest node it waits for. Nodes on one level run side by side.
 * Keys keep their given order within a level; cycles fall to the last level.
 */
export function runLevels(
  keys: string[],
  edges: AgentWorkflowEdge[]
): string[][] {
  const known = new Set(keys)
  const parents = new Map<string, string[]>()
  for (const edge of edges) {
    if (!known.has(edge.from) || !known.has(edge.to)) continue
    parents.set(edge.to, [...(parents.get(edge.to) ?? []), edge.from])
  }
  const depth = new Map<string, number>()
  const visiting = new Set<string>()
  const depthOf = (key: string): number => {
    const cached = depth.get(key)
    if (cached !== undefined) return cached
    if (visiting.has(key)) return keys.length
    visiting.add(key)
    const level = Math.max(
      0,
      ...(parents.get(key) ?? []).map((parent) => depthOf(parent) + 1)
    )
    visiting.delete(key)
    depth.set(key, level)
    return level
  }
  const levels: string[][] = []
  for (const key of keys) {
    const level = Math.min(depthOf(key), keys.length)
    ;(levels[level] ??= []).push(key)
  }
  return levels.filter(Boolean)
}
