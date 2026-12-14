import assert from "node:assert/strict"
import test from "node:test"
import {
  groupFindings,
  locateFinding,
  placePdfWords,
  redactedWords,
  redactionBars,
  redactText,
  splitRedactionText,
} from "../lib/redaction.ts"

import {
  isKnownWorkspaceRoute,
  parseWorkspaceRoute,
} from "../lib/workspace-routes.ts"

test("the export removes repeated and overlapping redactions", () => {
  const text = "📄 Jörg Meyer\nKontakt: Jörg"
  const matches = [
    ...locateFinding(text, "Jörg"),
    ...locateFinding(text, "Jörg Meyer"),
  ]
  assert.equal(redactText(text, matches), "📄 ████\nKontakt: ████")
})

test("overlapping excerpts retain document offsets for Unicode text", () => {
  const prefix = "📄".repeat(1180)
  const text = prefix + "Jörg Meyer".repeat(20)
  const sections = splitRedactionText(text)
  assert.equal(sections.length, 2)
  for (const section of sections) {
    const [match] = locateFinding(section.text, "Jörg Meyer", section.offset)
    assert.equal(match.start, prefix.length)
    assert.equal(text.slice(match.start, match.end), "Jörg Meyer")
    assert.equal(
      text.slice(section.offset, section.offset + section.text.length),
      section.text
    )
  }
})

test("the redaction editor is reachable from the Tools catalog", () => {
  const query = new URLSearchParams()
  assert.equal(parseWorkspaceRoute("/tools", query).view, "tools")
  const route = parseWorkspaceRoute("/tools/redaction", query)
  assert.equal(route.view, "tools")
  assert.equal(route.targetId, "redaction")
  assert.equal(isKnownWorkspaceRoute("/tools/redaction"), true)
  assert.equal(isKnownWorkspaceRoute("/tools/unknown"), false)
  for (const tool of ["pseudonymize", "compare", "ocr"]) {
    assert.equal(parseWorkspaceRoute(`/tools/${tool}`, query).targetId, tool)
    assert.equal(isKnownWorkspaceRoute(`/tools/${tool}`), true)
  }
})

test("repeated wording becomes one finding with all its places", () => {
  const text = "Meyer, Berlin, Meyer"
  const groups = groupFindings(text, [
    { start: 0, end: 5, kind: "name" },
    { start: 7, end: 13, kind: "address" },
    { start: 15, end: 20, kind: "manual" },
  ])
  assert.deepEqual(
    groups.map((group) => [group.text, group.kind, group.marks.length]),
    [
      ["Meyer", "name", 2],
      ["Berlin", "address", 1],
    ]
  )
})

test("a PDF redaction covers whole words and joins them per line", () => {
  const word = (text: string, x0: number, line: number, block: number) => ({
    text,
    line,
    block,
    x0,
    x1: x0 + 8,
    y0: line * 20,
    y1: line * 20 + 10,
  })
  const { text, pages } = placePdfWords([
    {
      width: 100,
      height: 100,
      image: "",
      words: [
        word("Anna", 10, 1, 1),
        word("Beispiel", 20, 1, 1),
        word("Muster,", 10, 2, 1),
        word("Berlin", 10, 3, 2),
      ],
    },
    { width: 100, height: 100, image: "", words: [word("Ende", 10, 1, 1)] },
  ])
  assert.equal(text, "Anna Beispiel Muster,\nBerlin\n\nEnde")

  const indexes = redactedWords(
    pages[0],
    locateFinding(text, "Anna Beispiel Muster")
  )
  assert.deepEqual(indexes, [0, 1, 2])
  assert.deepEqual(
    redactionBars(pages[0], indexes).map(({ x0, x1 }) => [x0, x1]),
    [
      [9, 29],
      [9, 19],
    ]
  )
  assert.deepEqual(redactedWords(pages[1], [{ start: 0, end: 5 }]), [])
})
