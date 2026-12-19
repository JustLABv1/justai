import assert from "node:assert/strict"
import test from "node:test"
import {
  createClickCounter,
  createPetting,
  finishTour,
} from "../lib/justy-play.ts"

test("only many quick clicks make Justy dizzy", () => {
  const quick = createClickCounter()
  const results = [0, 200, 400, 600, 800, 1000, 1200].map(quick)
  assert.deepEqual(results, [false, false, false, false, false, true, false])
  const slow = createClickCounter()
  assert.ok([0, 700, 1400, 2100, 2800, 3500, 4200].every((at) => !slow(at)))
})

test("petting is rubbing, not passing over or resting on Justy", () => {
  const rub = createPetting()
  const path = [0, 20, 40, 20, 0, 20, 40, 20, 0, 20, 40]
  assert.ok(path.some((x, i) => rub(x, i * 60)))
  const pass = createPetting()
  assert.ok([0, 10, 20, 30, 40, 50].every((x, i) => !pass(x, i * 60)))
  const jitter = createPetting()
  assert.ok([0, 3, 0, 4, 1, 5, 2, 0, 3].every((x, i) => !jitter(x, i * 60)))
  const slow = createPetting()
  assert.ok(path.every((x, i) => !slow(x, i * 600)))
})

test("finishing the last open tour is celebrated once", () => {
  const tours = [{ id: "a" }, { id: "b" }]
  const first = finishTour([], "a", tours)
  assert.equal(first.all, false)
  assert.equal(finishTour(first.seen, "a", tours).all, false)
  const last = finishTour(first.seen, "b", tours)
  assert.equal(last.all, true)
  assert.equal(finishTour(last.seen, "b", tours).all, false)
})
