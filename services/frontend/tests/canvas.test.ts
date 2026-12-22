import assert from "node:assert/strict"
import test from "node:test"
import { canvasBlocks, editCanvas, replaceSelection } from "../lib/canvas.ts"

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

import { createEditor, $getRoot } from "lexical"
import {
  $convertFromMarkdownString,
  $convertToMarkdownString,
} from "@lexical/markdown"
import { transformers } from "../lib/canvas-markdown.ts"

test("Canvas renders article blocks and exports their formatting", () => {
  const nodes = [
    ...new Set(
      transformers.flatMap((t) =>
        "dependencies" in t ? [...t.dependencies] : []
      )
    ),
  ]
  const editor = createEditor({
    nodes,
    onError(error) {
      throw error
    },
  })
  editor.update(
    () => {
      $convertFromMarkdownString(
        "Einleitung\n\n***\n\n# Titel\n\n- **Text**",
        transformers
      )
      assert.deepEqual(
        $getRoot()
          .getChildren()
          .map((node) => node.getType()),
        ["paragraph", "horizontalrule", "heading", "list"]
      )
      assert.equal(
        $convertToMarkdownString(transformers),
        "Einleitung\n\n---\n\n# Titel\n\n- **Text**"
      )
    },
    { discrete: true }
  )
})

test("equivalent Markdown separators compare equally outside fenced code", () => {
  assert.deepEqual(
    canvasBlocks("# Titel\n\n***\n\nText"),
    canvasBlocks("# Titel\n\n---\n\nText")
  )
  assert.deepEqual(canvasBlocks("~~~md\n\n***\n\n~~~"), ["~~~md\n\n***\n\n~~~"])
})

import { tidyLists } from "../lib/canvas-markdown.ts"

function roundTrip(markdown: string) {
  const nodes = [
    ...new Set(
      transformers.flatMap((t) =>
        "dependencies" in t ? [...t.dependencies] : []
      )
    ),
  ]
  const editor = createEditor({
    nodes,
    onError(error) {
      throw error
    },
  })
  let result = ""
  let types: string[] = []
  editor.update(
    () => {
      $convertFromMarkdownString(markdown, transformers)
      types = $getRoot()
        .getChildren()
        .map((node) => node.getType())
      result = $convertToMarkdownString(transformers)
    },
    { discrete: true }
  )
  return { result, types }
}

test("Canvas keeps tables, their alignment, formatting and escaped pipes", () => {
  const source =
    "Vorher\n\n| Metrik | Zielwert |\n| :--- | ---: |\n| **Conversion** | 3.5% |\n| a \\| b | [x](https://example.org) |\n\nNachher"
  const { result, types } = roundTrip(source)
  assert.deepEqual(types, ["paragraph", "table", "paragraph"])
  assert.equal(result, source)
  assert.deepEqual(roundTrip("| kein | Divider |").types, ["paragraph"])
})

test("padded list markers are tidied outside code", () => {
  assert.equal(
    tidyLists("*   A\n1.  B\n```\n*   code\n```\n*   C"),
    "* A\n1. B\n```\n*   code\n```\n* C"
  )
})
