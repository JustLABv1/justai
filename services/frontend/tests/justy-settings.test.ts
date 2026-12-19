import assert from "node:assert/strict"
import test from "node:test"
import { defaults, readSettings, wantsNotice } from "../lib/justy-settings.ts"

test("saved Justy preferences round-trip independently of defaults", () => {
  const custom = {
    ...defaults,
    enabled: false,
    palette: "custom",
    color: "#19d192",
    side: "left",
    glow: 0,
    personality: "quiet",
    size: "large",
    seconds: 20,
    track: false,
    audio: false,
    intro: false,
    sleep: false,
    reduced: true,
  }
  assert.deepEqual(readSettings(JSON.stringify(custom)), custom)
  assert.deepEqual(readSettings('{"enabled":false}'), {
    ...defaults,
    enabled: false,
  })
  assert.equal(defaults.enabled, true)
})
test("invalid saved settings cannot produce unsafe styles or endless bubbles", () => {
  assert.deepEqual(readSettings("invalid"), defaults)
  assert.deepEqual(
    readSettings(
      JSON.stringify({
        size: ["small"],
        palette: "constructor",
        color: "url(bad)",
        enabled: 0,
        track: "false",
        side: "other",
        personality: "unknown",
        seconds: -10,
        glow: 200,
      })
    ),
    { ...defaults, seconds: 3, glow: 100 }
  )
  assert.equal(readSettings('{"seconds":50}').seconds, 30)
})
test("errors have a separate switch from agent and transcription successes", () => {
  const filtered = { ...defaults, agents: false, transcripts: false }
  for (const kind of [
    "agent_completed",
    "agent_approval",
    "transcript_done",
    "topic_done",
  ])
    assert.equal(wantsNotice(filtered, kind), false)
  for (const kind of ["agent_failed", "stream_outage", "processing_failed"]) {
    assert.equal(wantsNotice(filtered, kind), true)
    assert.equal(wantsNotice({ ...defaults, errors: false }, kind), false)
  }
  for (const change of [{ enabled: false }, { notices: false }]) {
    for (const kind of [
      "topic_done",
      "agent_completed",
      "transcription_failed",
    ])
      assert.equal(wantsNotice({ ...defaults, ...change }, kind), false)
  }
})
