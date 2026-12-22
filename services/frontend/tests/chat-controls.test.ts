import assert from "node:assert/strict"
import test from "node:test"

import { purgeConversationStorage } from "../lib/conversation-cache.ts"
import { exportFilename } from "../lib/conversation-export.ts"
import { supportsReasoningEffort } from "../lib/endpoint-logic.ts"

test("a chat title becomes a safe file name", () => {
  assert.equal(exportFilename('Plan: A/B "neu"?', "md"), "Plan A B neu.md")
  assert.equal(exportFilename(" ... ", "pdf"), "Chat.pdf")
  assert.equal(exportFilename("New conversation", "md"), "Chat.md")
  assert.equal(exportFilename("x".repeat(200), "md").length, 83)
})

test("only what belongs to the deleted chat leaves the browser storage", () => {
  const data = new Map([
    ["justai:canvas:chat-1:a", "1"],
    ["theme", "dark"],
    ["justai:resumable:chat-1", "2"],
    ["justai:canvas:chat-2:a", "3"],
  ])
  purgeConversationStorage("chat-1", [
    {
      get length() {
        return data.size
      },
      key: (index) => [...data.keys()][index] ?? null,
      removeItem: (key) => void data.delete(key),
    },
  ])
  assert.deepEqual([...data.keys()], ["theme", "justai:canvas:chat-2:a"])
})

test("the thinking time is offered unless the provider cannot take it", () => {
  assert.equal(supportsReasoningEffort("anthropic"), false)
  assert.equal(supportsReasoningEffort("gemini"), false)
  assert.equal(supportsReasoningEffort(undefined), false)
  assert.equal(supportsReasoningEffort("ollama"), true)
  assert.equal(supportsReasoningEffort("openai-compatible"), true)
})
