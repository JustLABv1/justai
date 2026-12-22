import assert from "node:assert/strict"
import test from "node:test"

import {
  outputTokenAdvice,
  suggestedOutputTokens,
} from "../lib/output-tokens.ts"

test("offers the usual sizes when nothing is known of the model", () => {
  const advice = outputTokenAdvice(8192)
  assert.deepEqual(advice.choices, [2048, 8192, 16384, 32768])
  assert.equal(advice.recommended, 8192)
  assert.equal(advice.limit, undefined)
  assert.equal(advice.warning, undefined)
  assert.equal(advice.words, 4900)
})

test("warns when the limit is too small for long answers", () => {
  assert.equal(outputTokenAdvice(2048).warning, "tight")
  assert.equal(outputTokenAdvice(4096).warning, undefined)
  // Nothing to gain when the model cannot write more anyway.
  assert.equal(
    outputTokenAdvice(2048, { maxOutputTokens: 2048 }).warning,
    undefined
  )
})

test("never suggests more than the model can write", () => {
  const advice = outputTokenAdvice(8192, { maxOutputTokens: 4096 })
  assert.deepEqual(advice.choices, [2048, 4096])
  assert.equal(advice.recommended, 4096)
  assert.equal(advice.warning, "over-limit")
})

test("leaves room for the question when only the context window is known", () => {
  const advice = outputTokenAdvice(8192, { contextWindow: 8192 })
  assert.deepEqual(advice.choices, [2048, 4096])
  assert.equal(advice.warning, "over-context")
})

test("does not take a repeated context window for an output limit", () => {
  const model = { contextWindow: 32768, maxOutputTokens: 32768 }
  const advice = outputTokenAdvice(8192, model)
  assert.deepEqual(advice.choices, [2048, 8192, 16384])
  assert.equal(advice.limit, undefined)
  assert.equal(advice.context, 32768)
  assert.equal(outputTokenAdvice(32768, model).warning, "over-context")
})

test("suggests a start value only when the provider names a limit", () => {
  assert.equal(suggestedOutputTokens(), undefined)
  assert.equal(suggestedOutputTokens({}), undefined)
  assert.equal(suggestedOutputTokens({ maxOutputTokens: 128000 }), 8192)
  assert.equal(suggestedOutputTokens({ maxOutputTokens: 4096 }), 4096)
})

test("an empty field does not produce a word count", () => {
  assert.equal(outputTokenAdvice(0).words, 0)
  assert.equal(outputTokenAdvice(Number.NaN).words, 0)
})
