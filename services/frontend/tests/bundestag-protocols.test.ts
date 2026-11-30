import assert from "node:assert/strict"
import test from "node:test"
import {
  filterProtocolSittings,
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
