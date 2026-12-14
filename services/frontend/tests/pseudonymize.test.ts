import assert from "node:assert/strict"
import test from "node:test"
import {
  assignPseudonyms,
  parsePseudonymKey,
  placeholderWord,
  pseudonymizeText,
  pseudonymBars,
  pseudonymKey,
  restorePseudonyms,
  textReplacements,
} from "../lib/pseudonymize.ts"
import { locateFinding } from "../lib/redaction.ts"

const labels = { name: "Person", address: "Adresse", contact: "Kontakt" }

test("the same wording gets the same placeholder, numbered per kind", () => {
  const text =
    "Jörg Meyer schreibt an Anna Roth.\nJörg\nMeyer wohnt in der Hauptstraße 5."
  const marks = [
    ...locateFinding(text, "Jörg Meyer").map((range) => ({
      ...range,
      kind: "name",
    })),
    ...locateFinding(text, "Anna Roth").map((range) => ({
      ...range,
      kind: "name",
    })),
    ...locateFinding(text, "Jörg\nMeyer").map((range) => ({
      ...range,
      kind: "name",
    })),
    ...locateFinding(text, "Hauptstraße 5").map((range) => ({
      ...range,
      kind: "address",
    })),
  ]
  const { ranges, entries } = assignPseudonyms(text, marks, labels)
  assert.deepEqual(
    entries.map((entry) => [entry.placeholder, entry.text]),
    [
      ["[PERSON_1]", "Jörg Meyer"],
      ["[PERSON_2]", "Anna Roth"],
      ["[ADRESSE_1]", "Hauptstraße 5"],
    ]
  )
  assert.equal(
    pseudonymizeText(text, ranges),
    "[PERSON_1] schreibt an [PERSON_2].\n[PERSON_1] wohnt in der [ADRESSE_1]."
  )
})

test("overlapping passages become one placeholder", () => {
  const text = "Herr Jörg Meyer"
  const { ranges, entries } = assignPseudonyms(
    text,
    [
      { start: 5, end: 15, kind: "name" },
      { start: 10, end: 15, kind: "personal" },
    ],
    labels
  )
  assert.equal(entries.length, 1)
  assert.equal(pseudonymizeText(text, ranges), "Herr [PERSON_1]")
})

test("placeholder words stay plain capitals", () => {
  assert.equal(placeholderWord("Größe"), "GROESSE")
  assert.equal(placeholderWord("Kennung"), "KENNUNG")
  assert.equal(placeholderWord("—"), "ANGABE")
})

test("restoring accepts placeholders a model rewrote", () => {
  const entries = [
    { placeholder: "[PERSON_1]", text: "Jörg Meyer", kind: "name" },
    { placeholder: "[ADRESSE_12]", text: "Hauptstraße 5", kind: "address" },
  ]
  const { text, count } = restorePseudonyms(
    "[PERSON_1] und [Person 1] (PERSON_1) wohnen in [adresse-12]; [PERSON_3] bleibt, XPERSON_1 auch.",
    entries
  )
  assert.equal(
    text,
    "Jörg Meyer und Jörg Meyer (Jörg Meyer) wohnen in Hauptstraße 5; [PERSON_3] bleibt, XPERSON_1 auch."
  )
  assert.equal(count, 4)
})

test("a key file round-trips and other files are refused", () => {
  const entries = [
    { placeholder: "[PERSON_1]", text: "Jörg Meyer", kind: "name" },
  ]
  const key = pseudonymKey(
    "brief.pdf",
    entries,
    new Date("2026-12-14T10:00:00Z")
  )
  assert.deepEqual(parsePseudonymKey(JSON.stringify(key)), key)
  assert.throws(() => parsePseudonymKey('{"entries": []}'))
  assert.throws(() => parsePseudonymKey("not json"))
})

test("a passage carries its placeholder on its first bar only", () => {
  const page = {
    width: 100,
    height: 100,
    image: "",
    words: [
      {
        text: "Jörg",
        x0: 10,
        y0: 10,
        x1: 30,
        y1: 20,
        line: 1,
        block: 1,
        start: 0,
        end: 4,
      },
      {
        text: "Meyer",
        x0: 10,
        y0: 30,
        x1: 40,
        y1: 40,
        line: 2,
        block: 1,
        start: 5,
        end: 10,
      },
      {
        text: "Berlin",
        x0: 50,
        y0: 30,
        x1: 80,
        y1: 40,
        line: 2,
        block: 1,
        start: 11,
        end: 17,
      },
    ],
  }
  const [bars] = pseudonymBars(
    [page],
    [{ start: 0, end: 10, placeholder: "[PERSON_1]" }]
  )
  assert.deepEqual(
    bars.map((bar) => bar.label),
    ["[PERSON_1]", undefined]
  )
  assert.equal(bars[1].x1, 41)
})

test("each wording is replaced once in a Word document", () => {
  const text = "Jörg Meyer, Jörg\nMeyer"
  assert.deepEqual(
    textReplacements(
      text,
      [
        { start: 0, end: 10 },
        { start: 12, end: 22 },
      ],
      () => "████"
    ),
    [{ text: "Jörg Meyer", replacement: "████" }]
  )
})
