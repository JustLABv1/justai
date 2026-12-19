import assert from "node:assert/strict"
import test from "node:test"
import {
  createJustyDraft,
  resolveJustySignal,
  type Signal,
} from "../lib/justy.ts"

test("Justy restores the previous activity when a higher priority one ends", () => {
  const states = new Set<Signal>(["searching", "confused", "inline"])
  assert.equal(resolveJustySignal(states), "inline")
  states.delete("inline")
  assert.equal(resolveJustySignal(states), "confused")
  states.delete("confused")
  assert.equal(resolveJustySignal(states), "searching")
  states.clear()
  assert.equal(resolveJustySignal(states), "default")
})
test("transcript dock owns the floating position even during voice activity", () => {
  assert.equal(resolveJustySignal(["speaking", "transcript"]), "transcript")
})
test("Justy hands off a draft once and never between users or workspaces", () => {
  const draft = createJustyDraft()
  draft.prepare("first", "org:a")
  assert.equal(draft.take("org:a"), "first")
  assert.equal(draft.take("org:a"), undefined)
  for (const other of ["org:b", "other:a"]) {
    draft.prepare("private", "org:a")
    assert.equal(draft.take(other), undefined)
    assert.equal(draft.take("org:a"), undefined)
  }
})
test("a stale question does not populate a later conversation", (t) => {
  const now = t.mock.method(Date, "now", () => 1000)
  const draft = createJustyDraft()
  draft.prepare("question", "org:a")
  now.mock.mockImplementation(() => 62000)
  assert.equal(draft.take("org:a"), undefined)
})
