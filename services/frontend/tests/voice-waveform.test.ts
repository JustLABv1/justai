import test from "node:test"
import assert from "node:assert/strict"
import { waveformLevels } from "../lib/voice-waveform.ts"
test("voice waveform retains silent windows and follows normalized RMS", () => {
  assert.deepEqual(waveformLevels(Float32Array.of(0, 0, 1, -1), 2), [0, 1])
  assert.deepEqual(
    waveformLevels(Float32Array.of(0.1, -0.1), 1),
    waveformLevels(Float32Array.of(1, -1), 1)
  )
  assert.ok(waveformLevels(new Float32Array(0)).every((v) => v === 0))
})
