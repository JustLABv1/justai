import assert from "node:assert/strict"
import test from "node:test"
import {
  filterProtocolSittings,
  isTopicSearch,
  protocolSearchPath,
  speakerSummary,
  type ProtocolSitting,
} from "../lib/bundestag-protocols.ts"

const sittings: ProtocolSitting[] = [
  { wahlperiode: 21, number: 113, date: "2026-11-27" },
  { wahlperiode: 21, number: 112, date: "2026-11-26" },
  { wahlperiode: 21, number: 40, date: "2026-03-19" },
  { wahlperiode: 21, number: 11, date: "" },
]
const numbers = (query: string, locale = "en") =>
  filterProtocolSittings(sittings, query, locale).map((s) => s.number)

test("an empty search keeps every sitting", () => {
  assert.deepEqual(numbers("  "), [113, 112, 40, 11])
})

test("a number finds that sitting, not every sitting starting with it", () => {
  assert.deepEqual(numbers("11"), [11])
  assert.deepEqual(numbers("113."), [113])
})

test("dates match in ISO, German and written form, in either language", () => {
  assert.deepEqual(numbers("27.11.2026"), [113])
  assert.deepEqual(numbers("2026-11"), [113, 112])
  assert.deepEqual(numbers("märz 2026"), [40])
  assert.deepEqual(numbers("March"), [40])
  assert.deepEqual(numbers("donnerstag", "en"), [112, 40])
})

test("topic searches need a word, not a sitting number or a date", () => {
  assert.equal(isTopicSearch("Rente"), true)
  assert.equal(isTopicSearch("Frömming"), true)
  assert.equal(isTopicSearch("113"), false)
  assert.equal(isTopicSearch("27.11.2026"), false)
  assert.equal(isTopicSearch("ab"), false)
})

test("the search path carries the query and each keyword", () => {
  assert.equal(
    protocolSearchPath(" Rente & Pflege ", ["Digitale Infrastruktur", "KI"]),
    "/api/v1/transcription/bundestag/protocols/search?q=Rente+%26+Pflege&keyword=Digitale+Infrastruktur&keyword=KI"
  )
})

test("speaker summaries name the first speakers without their group", () => {
  assert.equal(
    speakerSummary([
      "Nancy Faeser (Bundesministerin BMI)",
      "Dr. Götz Frömming (AfD)",
      "Anna Beispiel (SPD)",
    ]),
    "Nancy Faeser, Dr. Götz Frömming +1"
  )
  assert.equal(speakerSummary([]), "")
})
