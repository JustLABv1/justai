import { api, APIError } from "./api.ts"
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

// Only unacknowledged edits are stored locally. Keep the revision they were
// based on so reopening never silently overwrites another session's changes.
export type CanvasDraft = { history: Version[]; revision: number | null }

export function readCanvasDraft(value: string | null): CanvasDraft | null {
  try {
    const saved = JSON.parse(value ?? "null")
    const legacy = Array.isArray(saved)
    const history = legacy ? saved : saved?.history
    const revision = legacy ? null : saved?.revision
    if (
      Array.isArray(history) &&
      history.length &&
      history.every(
        (v) => typeof v?.text === "string" && Number.isFinite(v.time)
      ) &&
      (revision === null || (Number.isSafeInteger(revision) && revision >= 0))
    ) {
      return { history, revision }
    }
  } catch {
    // Invalid browser storage must not prevent opening a document.
  }
  return null
}

function sameVersion(a: Version, b: Version) {
  return a.text === b.text && a.time === b.time
}

function sameHistory(a: Version[], b: Version[]) {
  return a.length === b.length && a.every((v, i) => sameVersion(v, b[i]))
}

// Serialize saves so each request uses the revision acknowledged by its predecessor.
export class CanvasSession {
  revision = 0
  pending: Version[] | null = null
  conflicted = false
  private loaded = false
  private draftRevision: number | null = null
  private timer?: ReturnType<typeof setTimeout>
  private queue: Promise<void> = Promise.resolve()

  readonly path: string
  readonly failed: () => void
  readonly persist: (draft: CanvasDraft | null) => void
  readonly saved: () => void

  constructor(
    path: string,
    failed: () => void,
    persist: (draft: CanvasDraft | null) => void = () => {},
    saved: () => void = () => {}
  ) {
    this.path = path
    this.failed = failed
    this.persist = persist
    this.saved = saved
  }

  async load(local: Version[], draft: CanvasDraft | null = null) {
    this.pending = draft?.history ?? null
    this.draftRevision = draft?.revision ?? null
    const remote = await api.get<DocumentState>(this.path)
    this.revision = remote.revision
    this.loaded = true
    if (remote.history?.length) {
      // A response may have been lost after the server committed the save.
      // Legacy arrays lack revision metadata: recognize an already saved
      // version, but preserve any divergent history rather than guessing.
      const last = draft?.history.at(-1)
      if (
        !draft ||
        sameHistory(draft.history, remote.history) ||
        (draft.revision === null &&
          last &&
          remote.history.some((v) => sameVersion(v, last)))
      ) {
        this.pending = null
        this.persist(null)
        return remote.history
      }
    }
    if (
      draft &&
      draft.revision !== remote.revision &&
      (draft.revision !== null || remote.history?.length)
    ) {
      this.conflicted = true
      this.persist(draft)
      this.failed()
      return draft.history
    }
    const history = draft?.history ?? local
    this.pending = history
    this.draftRevision = this.revision
    this.persistPending()
    // Opening the local draft must succeed even if its first PUT fails.
    await this.flush().catch(this.failed)
    return history
  }

  private persistPending() {
    this.persist(
      this.pending
        ? { history: this.pending, revision: this.draftRevision }
        : null
    )
  }

  schedule(history: Version[]) {
    this.pending = history
    if (this.loaded && !this.conflicted) this.draftRevision = this.revision
    this.persistPending()
    clearTimeout(this.timer)
    this.timer = setTimeout(() => void this.flush().catch(this.failed), 450)
  }

  flush() {
    clearTimeout(this.timer)
    const attempt = this.queue.then(async () => {
      if (!this.loaded || this.conflicted)
        throw new Error("Canvas sync blocked")
      const history = this.pending
      if (!history) return
      try {
        const result = await api.put<{ revision: number }>(this.path, {
          revision: this.revision,
          history,
        })
        this.revision = result.revision
        this.draftRevision = result.revision
        if (history === this.pending) this.pending = null
        this.persistPending()
        this.saved()
      } catch (error) {
        if (error instanceof APIError && error.status === 409)
          this.conflicted = true
        throw error
      }
    })
    // Keep an individual failure observable, but let later writes retry using
    // the last acknowledged revision and the newest pending history.
    this.queue = attempt.catch(() => {})
    return attempt
  }

  async retry(local: Version[]) {
    if (!this.loaded) {
      return this.load(
        local,
        this.pending
          ? { history: this.pending, revision: this.draftRevision }
          : null
      )
    }
    await this.flush()
    return null
  }

  // Explicit local-draft discard. Fetch first so a failed read never removes
  // a recoverable draft. This method does not write to the server.
  async useServerVersion() {
    await this.queue
    const remote = await api.get<DocumentState>(this.path)
    if (!remote.history?.length) throw new Error("Canvas not found")
    this.revision = remote.revision
    this.draftRevision = remote.revision
    this.loaded = true
    this.conflicted = false
    this.pending = null
    this.persist(null)
    this.saved()
    return remote.history
  }
}
