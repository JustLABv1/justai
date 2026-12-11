import assert from "node:assert/strict"
import test from "node:test"
import {
  fillPromptVariables,
  filterPrompts,
  insertPromptText,
  adjacentBlank,
  blankAt,
  blankRanges,
  promptVariables,
  type SavedPrompt,
} from "../lib/prompt-library.ts"

test("variables are listed once, in order, with spaces trimmed", () => {
  assert.deepEqual(
    promptVariables(
      "Translate {{text}} into {{ language }}. Keep {{text}} short. {{}} {not}"
    ),
    ["text", "language"]
  )
  assert.deepEqual(promptVariables("No blanks here"), [])
  assert.deepEqual(promptVariables("{{line\nbreak}}"), [])
})

test("filling replaces every occurrence and keeps empty blanks", () => {
  assert.equal(
    fillPromptVariables("Hi {{name}}, {{ name }}! Tone: {{tone}}", {
      name: " Alex ",
      tone: "",
    }),
    "Hi Alex, Alex! Tone: {{tone}}"
  )
  // A value is inserted as text, never read as another placeholder pattern.
  assert.equal(fillPromptVariables("{{a}}", { a: "$& {{b}}" }), "$& {{b}}")
  assert.equal(fillPromptVariables("{{constructor}}", {}), "{{constructor}}")
})

test("inserting replaces a typed command and appends to other text", () => {
  assert.equal(insertPromptText("", "Prompt"), "Prompt")
  assert.equal(insertPromptText("/summ", "Prompt"), "Prompt")
  assert.equal(
    insertPromptText("Context here  \n", "Prompt"),
    "Context here\n\nPrompt"
  )
})

test("search matches title, description and text", () => {
  const prompt = (title: string, description: string, content: string) =>
    ({ id: title, title, description, content }) as SavedPrompt
  const prompts = [
    prompt("Summary", "", "Summarize"),
    prompt("Email", "Polite reply", "Write"),
    prompt("Code", "", "Review this diff"),
  ]
  assert.equal(filterPrompts(prompts, "  ").length, 3)
  assert.deepEqual(
    filterPrompts(prompts, "POLITE").map((p) => p.id),
    ["Email"]
  )
  assert.deepEqual(
    filterPrompts(prompts, "diff").map((p) => p.id),
    ["Code"]
  )
})

test("blank ranges cover only the inserted prompt's blanks", () => {
  const text = "Write {{topic}} for {{ who }}; keep {{code}} and {{topic}}."
  const ranges = blankRanges(text, new Set(["topic", "who"]))
  assert.deepEqual(
    ranges.map((range) => [range.name, text.slice(range.start, range.end)]),
    [
      ["topic", "{{topic}}"],
      ["who", "{{ who }}"],
      ["topic", "{{topic}}"],
    ]
  )
  assert.deepEqual(blankRanges(text, new Set()), [])
})

test("Tab moves to the next blank and goes round", () => {
  const ranges = [
    { name: "a", start: 5, end: 10 },
    { name: "b", start: 20, end: 25 },
  ]
  // From the cursor before, on and after the blanks.
  assert.equal(adjacentBlank(ranges, 0, 0)?.name, "a")
  assert.equal(adjacentBlank(ranges, 5, 10)?.name, "b")
  assert.equal(adjacentBlank(ranges, 30, 30)?.name, "a")
  // Shift+Tab goes back.
  assert.equal(adjacentBlank(ranges, 20, 25, true)?.name, "a")
  assert.equal(adjacentBlank(ranges, 0, 0, true)?.name, "b")
  assert.equal(adjacentBlank([], 0, 0), null)
})

test("a click or selection inside a blank finds that blank", () => {
  const ranges = [
    { name: "a", start: 5, end: 10 },
    { name: "b", start: 20, end: 25 },
  ]
  assert.equal(blankAt(ranges, 7, 7)?.name, "a")
  // On either edge, and a word selected inside it.
  assert.equal(blankAt(ranges, 5, 5)?.name, "a")
  assert.equal(blankAt(ranges, 25, 25)?.name, "b")
  assert.equal(blankAt(ranges, 22, 24)?.name, "b")
  // Outside, or a selection reaching beyond it.
  assert.equal(blankAt(ranges, 12, 12), null)
  assert.equal(blankAt(ranges, 3, 8), null)
})
