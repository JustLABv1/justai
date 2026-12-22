import { api } from "./api"
import type { Version } from "./canvas"

export type CanvasBridge = {
  prepare: (
    conversation: string
  ) => Promise<{ id: string; revision: number; variant?: number } | undefined>
  receive: (event: unknown) => void
  finish: () => void
}
export type CanvasChannel = (bridge: CanvasBridge | null) => void
type DocumentState = { history: Version[] | null; revision: number }

// Serialize saves so each request uses the revision acknowledged by its predecessor.
export class CanvasSession {
  revision = 0
  pending: Version[] | null = null
  timer?: ReturnType<typeof setTimeout>
  queue: Promise<void> = Promise.resolve()
  constructor(
    readonly path: string,
    readonly failed: () => void
  ) {}
  async load(local: Version[]) {
    const remote = await api.get<DocumentState>(this.path)
    this.revision = remote.revision
    if (remote.history?.length) return remote.history
    this.pending = local
    await this.flush()
    return local
  }
  schedule(history: Version[]) {
    this.pending = history
    clearTimeout(this.timer)
    this.timer = setTimeout(() => void this.flush().catch(this.failed), 450)
  }
  flush() {
    clearTimeout(this.timer)
    this.queue = this.queue.then(async () => {
      const history = this.pending
      if (!history) return
      const result = await api.put<{ revision: number }>(this.path, {
        revision: this.revision,
        history,
      })
      this.revision = result.revision
      if (history === this.pending) this.pending = null
    })
    return this.queue
  }
}
