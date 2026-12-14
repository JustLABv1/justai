import assert from "node:assert/strict"
import test from "node:test"
import {
  compareTexts,
  normalizeCompareText,
  summaryChanges,
} from "../lib/document-compare.ts"

test("line wrapping and spacing are no changes", () => {
  const original = normalizeCompareText("Die Frist beträgt\r\n30  Tage.")
  const revised = normalizeCompareText("Die Frist beträgt 30 Tage.")
  assert.equal(compareTexts(original, revised).changes.length, 0)
})

test("neighbouring removals and additions form one change with context", () => {
  const { parts, changes } = compareTexts(
    "Die Frist beträgt 30 Tage ab Zugang. Es gilt § 5.",
    "Die Frist beträgt 14 Tage ab Zugang. Es gilt § 5 und § 6."
  )
  assert.equal(changes.length, 2)
  assert.equal(changes[0].removed, "30")
  assert.equal(changes[0].added, "14")
  assert.match(changes[0].before, /beträgt $/)
  assert.match(changes[0].after, /^ Tage/)
  assert.equal(changes[1].removed, "")
  assert.equal(changes[1].added, "und § 6")
  // Unchanged text and additions make up the revised text.
  assert.equal(
    parts
      .filter((part) => part.kind !== "removed")
      .map((part) => part.text)
      .join(""),
    "Die Frist beträgt 14 Tage ab Zugang. Es gilt § 5 und § 6."
  )
  assert.ok(parts.every((part) => part.kind === "same" || part.change))
})

test("the summary keeps changes in order within its budget", () => {
  const changes = Array.from({ length: 5 }, (_, index) => ({
    id: index + 1,
    removed: "x".repeat(4000),
    added: "",
    before: "",
    after: "",
  }))
  const result = summaryChanges(changes, 4000)
  assert.equal(result.changes.length, 2)
  assert.equal(result.shortened, true)
  assert.ok(result.changes[0].removed.length <= 1500)
  assert.match(result.changes[0].removed, / … /)
})
