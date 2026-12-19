import assert from "node:assert/strict"
import test from "node:test"
import { speechLevel, createSpeechMeter } from "../lib/justy-audio.ts"
import {
  createNoticeFeed,
  noticePath,
  type NotificationItem,
} from "../lib/justy-notifications.ts"

function notice(n: number, kind = "transcript_done"): NotificationItem {
  return {
    id: String(n),
    createdAt: new Date(1000 * n).toISOString(),
    kind,
    title: "Done",
    body: "",
    link: "/live-transcription/example",
  }
}

test("first poll is silent, subsequent completions are announced once in order", () => {
  const poll = createNoticeFeed()
  assert.deepEqual(poll([notice(1)]), [])
  const fresh = [
    notice(3, "agent_completed"),
    notice(2, "topic_done"),
    notice(1),
  ]
  assert.deepEqual(
    poll(fresh).map((item) => item.id),
    ["2", "3"]
  )
  assert.deepEqual(poll(fresh), [])
  assert.deepEqual(poll([notice(3), notice(0)]), [])
})
test("errors and approvals are surfaced, read items and reminders stay in the bell", () => {
  const poll = createNoticeFeed()
  poll([])
  assert.deepEqual(
    poll([
      { ...notice(5), readAt: "now" },
      notice(4, "reminder"),
      notice(3, "agent_failed"),
      notice(2, "processing_failed"),
      notice(1, "agent_approval"),
    ]).map((item) => item.id),
    ["1", "2", "3"]
  )
})
test("notification actions stay in the app", () => {
  assert.equal(noticePath("/agents?tab=tasks"), "/agents?tab=tasks")
  for (const link of [
    "",
    "https://example.org",
    "//example.org",
    "/\\example.org",
    "/\t/example.org",
  ])
    assert.equal(noticePath(link), null)
})
test("speech energy follows amplitude regardless of sign and stays bounded", () => {
  assert.equal(speechLevel(new Float32Array()), 0)
  assert.equal(speechLevel(new Float32Array(20)), 0)
  assert.equal(speechLevel(new Float32Array([0.125, -0.125])), 0.4)
  assert.equal(speechLevel(new Float32Array([1, -1])), 1)
})
test("no audio routing when Justy is disabled", () => {
  const meter = createSpeechMeter()
  assert.equal(meter.watch({} as HTMLAudioElement), undefined)
  assert.equal(meter.read(), 0)
})
test("live avatar owns the screen when a transcript chat button is also present", async () => {
  const { resolveJustySignal } = await import("../lib/justy.ts")
  assert.equal(resolveJustySignal(["inline", "transcript"]), "inline")
})

test("playback follows analyser samples, connects the output and releases it once", () => {
  const original = new Map<string, PropertyDescriptor | undefined>()
  const stub = (key: string, value: unknown) => {
    original.set(key, Object.getOwnPropertyDescriptor(globalThis, key))
    Object.defineProperty(globalThis, key, { configurable: true, value })
  }
  let closed = 0,
    cancelled = 0
  const outputs: unknown[] = []
  const destination = {}
  const analyser = {
    fftSize: 0,
    getFloatTimeDomainData: (buffer: Float32Array) => buffer.fill(0.125),
  }
  class Context {
    state = "running"
    destination = destination
    createAnalyser() {
      return analyser
    }
    createMediaElementSource() {
      return { connect: (target: unknown) => outputs.push(target) }
    }
    async close() {
      closed++
    }
  }
  try {
    stub("window", { AudioContext: Context })
    stub("AudioContext", Context)
    stub("requestAnimationFrame", () => 43)
    stub("cancelAnimationFrame", (id: number) => {
      cancelled = id
    })
    const meter = createSpeechMeter()
    const levels: number[] = []
    const unsubscribe = meter.subscribe(() => levels.push(meter.read()))
    const stop = meter.watch({ ended: false } as HTMLAudioElement)
    assert.deepEqual(outputs, [destination, analyser])
    assert.equal(meter.read(), 0.4)
    stop?.()
    stop?.()
    assert.deepEqual(levels, [0.4, 0])
    assert.equal(closed, 1)
    assert.equal(cancelled, 43)
    unsubscribe()
  } finally {
    for (const [key, descriptor] of original) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor)
      else Reflect.deleteProperty(globalThis, key)
    }
  }
})
