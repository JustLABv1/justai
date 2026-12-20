import assert from "node:assert/strict"
import test from "node:test"
import { editCanvas, replaceSelection } from "../lib/canvas.ts"

test("revision only replaces the selected occurrence, preserving links and Unicode", () => {
  const before =
    "## 🚨 Incident\nSee [runbook](https://example.org)\n\n## Impact\n"
  const after = "\n\n[PR](https://example.org/1)"
  assert.equal(
    replaceSelection(
      before + "Incident" + after,
      before.length,
      before.length + 8,
      "Resolved"
    ),
    before + "Resolved" + after
  )
})

test("typing groups persist and restoring appends a version", () => {
  const original = [{ text: "answer", time: 1 }]
  const edited = editCanvas(editCanvas(original, "draft"), "final", true)
  const loaded = JSON.parse(JSON.stringify(edited))
  const restored = editCanvas(loaded, loaded[0].text)
  assert.deepEqual(
    restored.map((v) => v.text),
    ["answer", "final", "answer"]
  )
})
