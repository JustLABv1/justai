import assert from "node:assert/strict"
import test from "node:test"
import { easterSunday, outfitFor } from "../lib/justy-outfits.ts"
import { readSettings } from "../lib/justy-settings.ts"
import { getSeason } from "../lib/season.ts"

const on = (year: number, month: number, day: number) => {
  const date = new Date(year, month - 1, day, 12)
  return outfitFor(date, getSeason(date))
}

test("Easter Sunday is computed for every year", () => {
  for (const [year, month, day] of [
    [2024, 3, 31],
    [2025, 4, 20],
    [2026, 4, 5],
    [2027, 3, 28],
    [2038, 4, 25],
  ])
    assert.deepEqual(easterSunday(year), new Date(year, month - 1, day))
})

test("Justy dresses for the day", () => {
  assert.equal(on(2026, 11, 30), "scarf")
  assert.equal(on(2026, 12, 1), "santa")
  assert.equal(on(2026, 12, 26), "santa")
  assert.equal(on(2026, 12, 27), "beanie")
  assert.equal(on(2026, 12, 31), "party")
  assert.equal(on(2027, 1, 1), "party")
  assert.equal(on(2027, 1, 2), "beanie")
  assert.equal(on(2027, 3, 1), "flowers")
  assert.equal(on(2027, 3, 21), "bunny")
  assert.equal(on(2027, 3, 29), "bunny")
  assert.equal(on(2027, 3, 30), "flowers")
  assert.equal(on(2027, 7, 1), "strawhat")
  assert.equal(on(2027, 10, 23), "scarf")
  assert.equal(on(2027, 10, 31), "witch")
  assert.equal(on(2027, 11, 1), "scarf")
})

test("only known outfits are read from storage", () => {
  assert.equal(readSettings('{"outfit":"witch"}').outfit, "witch")
  assert.equal(readSettings('{"outfit":"none"}').outfit, "none")
  assert.equal(readSettings('{"outfit":"toString"}').outfit, "auto")
  assert.equal(readSettings("{}").outfit, "auto")
})
