import assert from "node:assert/strict"
import test from "node:test"

import { conversationBranches } from "../lib/conversation-branches.ts"

const item = (id: string, parentId?: string) => ({ parentId, message: { id } })
const path = (...ids: string[]) => ids.map((id) => ({ id }))

test("a chat without versions needs no tree", () => {
  const items = [item("u1"), item("a1", "u1"), item("u2", "a1")]
  assert.equal(conversationBranches(items, path("u1", "a1", "u2")), undefined)
  assert.equal(conversationBranches([], []), undefined)
})

test("keeps every version of a regenerated answer", () => {
  const items = [item("u1"), item("a1", "u1"), item("a2", "u1")]
  assert.deepEqual(conversationBranches(items, path("u1", "a2")), {
    headId: "a2",
    messages: [
      { parentId: null, message: { id: "u1" } },
      { parentId: "u1", message: { id: "a1" } },
      { parentId: "u1", message: { id: "a2" } },
    ],
  })
})

test("keeps the versions of an edited first question", () => {
  const items = [item("u1"), item("a1", "u1"), item("u2"), item("a2", "u2")]
  assert.equal(
    conversationBranches(items, path("u2", "a2"))?.messages.length,
    4
  )
})

test("starts at the oldest listed message when its parent is not listed", () => {
  const items = [
    item("lost", "gone"),
    item("u2", "older"),
    item("a2", "u2"),
    item("a3", "u2"),
  ]
  const tree = conversationBranches(items, path("u2", "a3"))
  assert.deepEqual(
    tree?.messages.map((entry) => [entry.message.id, entry.parentId]),
    [
      ["u2", null],
      ["a2", "u2"],
      ["a3", "u2"],
    ]
  )
})
