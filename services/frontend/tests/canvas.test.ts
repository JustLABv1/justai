import assert from "node:assert/strict"
import test from "node:test"
import {
  canvasBlocks,
  editCanvas,
  replaceSelection,
  versionAt,
} from "../lib/canvas.ts"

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

import { $getRoot, $isElementNode, $isTextNode, createEditor } from "lexical"
import {
  $convertFromMarkdownString,
  $convertToMarkdownString,
  $generateNodesFromMarkdownString,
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

import {
  $trimSelection,
  restoreLiterals,
  tidyLists,
} from "../lib/canvas-markdown.ts"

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
      result = restoreLiterals($convertToMarkdownString(transformers))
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

test("editing keeps checklists, footnotes and literal angle brackets", () => {
  for (const source of [
    "- [ ] offen\n- [x] erledigt",
    "Text[^1]\n\n[^1]: Notiz",
    "<b>x</b> und a < b",
    "`&#60;` bleibt\n\n```html\n&#60;p>\n```",
  ])
    assert.equal(roundTrip(source).result, source)
})

test("replacing a triple-clicked paragraph keeps the next heading", () => {
  const editor = createEditor({
    nodes: [
      ...new Set(
        transformers.flatMap((t) =>
          "dependencies" in t ? [...t.dependencies] : []
        )
      ),
    ],
    onError(error) {
      throw error
    },
  })
  editor.update(
    () => {
      $convertFromMarkdownString("### A\n\nAlt.\n\n### B\n\nC", transformers)
      const [, paragraph, heading] = $getRoot().getChildren()
      const text = $isElementNode(paragraph) ? paragraph.getFirstChild() : null
      assert.ok($isTextNode(text))
      const selection = text.select(0, 4)
      selection.focus.set(heading.getKey(), 0, "element")
      $trimSelection(selection).insertNodes(
        $generateNodesFromMarkdownString("Neu.", transformers)
      )
      assert.equal(
        $convertToMarkdownString(transformers),
        "### A\n\nNeu.\n\n### B\n\nC"
      )
    },
    { discrete: true }
  )
})

test("an answer finds the version it left behind", () => {
  const versions = [10, 20, 30]
  assert.equal(versionAt(versions, 20), 1)
  assert.equal(versionAt(versions, 0), 0)
  for (const time of [undefined, 30, 99])
    assert.equal(versionAt(versions, time), null)
  assert.equal(versionAt([10], 0), null)
})

import { blend, readableColor } from "../lib/design-contrast.ts"

test("only text that cannot be read is recolored", () => {
  const slate: [number, number, number, number] = [30, 41, 59, 1]
  assert.equal(readableColor([24, 24, 27, 1], slate), "#ffffff")
  assert.equal(readableColor([255, 255, 255, 1], [250, 250, 250, 1]), "#18181b")
  // Quiet grey on white and gradient text are left alone.
  assert.equal(readableColor([161, 161, 170, 1], [255, 255, 255, 1]), null)
  assert.equal(readableColor([0, 0, 0, 0], slate), null)
  assert.deepEqual(
    blend([0, 0, 0, 0.5], [255, 255, 255, 1]),
    [127.5, 127.5, 127.5, 1]
  )
})
