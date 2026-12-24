import assert from "node:assert/strict"
import test from "node:test"
import { api, APIError } from "../lib/api.ts"
import {
  CanvasSession,
  readCanvasDraft,
  type CanvasDraft,
} from "../lib/canvas-session.ts"

const original = [{ text: "original", time: 1 }]
const edited = [...original, { text: "first draft", time: 2 }]
const newest = [...edited, { text: "latest draft", time: 3 }]

test("retry after a rejected PUT sends newest pending edits at the acknowledged revision", async (t) => {
  t.mock.method(api, "get", async () => ({ history: original, revision: 3 }))
  const calls: unknown[] = []
  t.mock.method(api, "put", async (_path: string, body: unknown) => {
    calls.push(body)
    if (calls.length === 1) throw new Error("network unavailable")
    return { revision: 4 }
  })
  let persisted: CanvasDraft | null = null
  let saved = 0
  const client = new CanvasSession(
    "/canvas",
    () => {},
    (draft) => {
      persisted = draft
    },
    () => saved++
  )
  await client.load(original)
  client.schedule(edited)
  await assert.rejects(client.flush(), /network unavailable/)
  assert.deepEqual(persisted, { history: edited, revision: 3 })
  client.schedule(newest)
  await client.flush()
  assert.deepEqual(calls, [
    { revision: 3, history: edited },
    { revision: 3, history: newest },
  ])
  assert.equal(client.revision, 4)
  assert.equal(client.pending, null)
  assert.equal(persisted, null)
  assert.equal(saved, 1)
})

test("reopening recovers an unsynced draft over older server history", async (t) => {
  t.mock.method(api, "get", async () => ({ history: original, revision: 3 }))
  const put = t.mock.method(api, "put", async () => ({ revision: 4 }))
  const draft = readCanvasDraft(
    JSON.stringify({ history: newest, revision: 3 })
  )
  assert.ok(draft)
  const client = new CanvasSession("/canvas", () => {})
  assert.deepEqual(await client.load(draft.history, draft), newest)
  assert.deepEqual(put.mock.calls[0].arguments, [
    "/canvas",
    { revision: 3, history: newest },
  ])
  assert.equal(client.pending, null)
})

test("initial recovery PUT can fail without hiding the draft or preventing later retry", async (t) => {
  t.mock.method(api, "get", async () => ({ history: original, revision: 3 }))
  let attempts = 0
  t.mock.method(api, "put", async () => {
    if (++attempts === 1) throw new Error("offline")
    return { revision: 4 }
  })
  const client = new CanvasSession("/canvas", () => {})
  assert.deepEqual(
    await client.load(edited, { history: edited, revision: 3 }),
    edited
  )
  assert.deepEqual(client.pending, edited)
  await client.retry(edited)
  assert.equal(client.pending, null)
  assert.equal(attempts, 2)
})

test("a stale local draft remains visible and is never automatically written over the server", async (t) => {
  const other = [...original, { text: "another session", time: 4 }]
  t.mock.method(api, "get", async () => ({ history: other, revision: 5 }))
  const put = t.mock.method(api, "put", async () => ({ revision: 6 }))
  let persisted: CanvasDraft | null = null
  const client = new CanvasSession(
    "/canvas",
    () => {},
    (draft) => {
      persisted = draft
    }
  )
  assert.deepEqual(
    await client.load(edited, { history: edited, revision: 3 }),
    edited
  )
  assert.equal(client.conflicted, true)
  client.schedule(newest)
  await assert.rejects(client.flush(), /blocked/)
  assert.equal(put.mock.callCount(), 0)
  assert.deepEqual(persisted, { history: newest, revision: 3 })
  assert.deepEqual(await client.useServerVersion(), other)
  assert.equal(client.conflicted, false)
  assert.equal(persisted, null)
  assert.equal(put.mock.callCount(), 0)
})

test("409 blocks subsequent PUTs, including manual retries, without clearing the draft", async (t) => {
  t.mock.method(api, "get", async () => ({ history: original, revision: 3 }))
  const put = t.mock.method(api, "put", async () => {
    throw new APIError("conflict", 409)
  })
  const client = new CanvasSession("/canvas", () => {})
  await client.load(original)
  client.schedule(edited)
  await assert.rejects(client.flush(), /conflict/)
  client.schedule(newest)
  await assert.rejects(client.flush(), /blocked/)
  assert.equal(put.mock.callCount(), 1)
  assert.deepEqual(client.pending, newest)
  assert.equal(client.revision, 3)
})

test("in-flight save advances the base revision of later unsaved edits", async (t) => {
  t.mock.method(api, "get", async () => ({ history: original, revision: 3 }))
  let finish: (reply: { revision: number }) => void = () => {}
  let start: () => void = () => {}
  const started = new Promise<void>((resolve) => {
    start = resolve
  })
  let attempts = 0
  t.mock.method(api, "put", async () => {
    if (++attempts > 1) return { revision: 5 }
    start()
    return new Promise<{ revision: number }>((resolve) => {
      finish = resolve
    })
  })
  let persisted: CanvasDraft | null = null
  const client = new CanvasSession(
    "/canvas",
    () => {},
    (draft) => {
      persisted = draft
    }
  )
  await client.load(original)
  client.schedule(edited)
  const first = client.flush()
  await started
  client.schedule(newest)
  finish({ revision: 4 })
  await first
  assert.deepEqual(persisted, { history: newest, revision: 4 })
  await client.flush()
  assert.equal(client.revision, 5)
  assert.equal(persisted, null)
})

test("lost acknowledgement is reconciled from matching server history on reopen", async (t) => {
  t.mock.method(api, "get", async () => ({ history: edited, revision: 4 }))
  const put = t.mock.method(api, "put", async () => ({ revision: 5 }))
  let persisted: CanvasDraft | null = { history: edited, revision: 3 }
  const client = new CanvasSession(
    "/canvas",
    () => {},
    (draft) => {
      persisted = draft
    }
  )
  assert.deepEqual(await client.load(edited, persisted), edited)
  assert.equal(put.mock.callCount(), 0)
  assert.equal(persisted, null)
})

test("legacy local history is recovered conservatively and invalid storage is ignored", async (t) => {
  const legacy = readCanvasDraft(JSON.stringify(edited))
  assert.deepEqual(legacy, { history: edited, revision: null })
  assert.equal(readCanvasDraft('{"history":[]}'), null)
  t.mock.method(api, "get", async () => ({ history: original, revision: 3 }))
  const put = t.mock.method(api, "put", async () => ({ revision: 4 }))
  const client = new CanvasSession("/canvas", () => {})
  assert.deepEqual(await client.load(edited, legacy), edited)
  assert.equal(client.conflicted, true)
  assert.equal(put.mock.callCount(), 0)
})

test("failed initial GET does not send an unvalidated revision; retry reconnects", async (t) => {
  let reads = 0
  t.mock.method(api, "get", async () => {
    if (++reads === 1) throw new Error("offline")
    return { history: original, revision: 3 }
  })
  const put = t.mock.method(api, "put", async () => ({ revision: 4 }))
  const client = new CanvasSession("/canvas", () => {})
  await assert.rejects(client.load(original), /offline/)
  await assert.rejects(client.flush(), /blocked/)
  assert.equal(put.mock.callCount(), 0)
  assert.deepEqual(await client.retry(original), original)
  client.schedule(edited)
  await client.flush()
  assert.deepEqual(put.mock.calls[0].arguments, [
    "/canvas",
    { revision: 3, history: edited },
  ])
})

test("a failed server reload cannot discard conflicting local edits", async (t) => {
  let reads = 0
  t.mock.method(api, "get", async () => {
    if (++reads > 1) throw new Error("offline")
    return { history: original, revision: 4 }
  })
  const client = new CanvasSession("/canvas", () => {})
  await client.load(newest, { history: newest, revision: 3 })
  await assert.rejects(client.useServerVersion(), /offline/)
  assert.equal(client.conflicted, true)
  assert.deepEqual(client.pending, newest)
})
