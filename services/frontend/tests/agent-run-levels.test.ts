import assert from "node:assert/strict"
import test from "node:test"
import { runLevels } from "../lib/agent-run-levels.ts"

test("run levels put side-by-side steps on one level", () => {
  assert.deepEqual(
    runLevels(
      ["plan", "a", "b", "c", "merge"],
      [
        { from: "plan", to: "a" },
        { from: "plan", to: "b" },
        { from: "plan", to: "c" },
        { from: "a", to: "merge" },
        { from: "b", to: "merge" },
        { from: "c", to: "merge" },
      ]
    ),
    [["plan"], ["a", "b", "c"], ["merge"]]
  )
})

test("run levels place a step below its deepest dependency", () => {
  assert.deepEqual(
    runLevels(
      ["a", "b", "c"],
      [
        { from: "a", to: "b" },
        { from: "b", to: "c" },
        { from: "a", to: "c" },
      ]
    ),
    [["a"], ["b"], ["c"]]
  )
})

test("run levels survive unknown edges and cycles", () => {
  const levels = runLevels(
    ["a", "b"],
    [
      { from: "a", to: "b" },
      { from: "b", to: "a" },
      { from: "ghost", to: "a" },
    ]
  )
  assert.deepEqual(levels.flat().sort(), ["a", "b"])
})
