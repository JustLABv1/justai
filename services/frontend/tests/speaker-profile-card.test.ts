import assert from "node:assert/strict"
import test from "node:test"
import {
  nameCheck,
  nameSuggested,
  speakerNameFlow,
  splitSpeakerName,
  voiceCheck,
} from "../lib/speaker-names.ts"
import type { TranscriptionSpeaker } from "../lib/types.ts"

// Only the fields a test is about.
const helpers = {
  splitSpeakerName,
  voiceCheck: (speaker: object) => voiceCheck(speaker as TranscriptionSpeaker),
  nameCheck: (speaker: object) => nameCheck(speaker as TranscriptionSpeaker),
}
const flow = (speaker: object, sitting = false) => {
  const result = speakerNameFlow(speaker as TranscriptionSpeaker, sitting)
  return {
    ...result,
    states: Object.fromEntries(result.sources.map((s) => [s.key, s.state])),
  }
}

test("speaker names split into name and party or role", () => {
  assert.deepEqual(helpers.splitSpeakerName("Felix Döring (SPD)"), {
    name: "Felix Döring",
    role: "",
    party: "SPD",
  })
  assert.deepEqual(helpers.splitSpeakerName("Bodo Ramelow (Vizepräsident)"), {
    name: "Bodo Ramelow",
    role: "Vizepräsident",
    party: "",
  })
  assert.deepEqual(helpers.splitSpeakerName(" Anna Beispiel "), {
    name: "Anna Beispiel",
    role: "",
    party: "",
  })
  assert.equal(
    helpers.splitSpeakerName("Britta Haßelmann (BÜNDNIS 90/DIE GRÜNEN)").party,
    "BÜNDNIS 90/DIE GRÜNEN"
  )
})

test("a recognized voice agrees when it is the profile the name points to", () => {
  const voice = {
    profileId: "p1",
    name: "Bodo Ramelow",
    scope: "bundestag",
    score: 0.91,
  }
  assert.equal(
    helpers.voiceCheck({
      displayName: "Bodo Ramelow (Die Linke)",
      profile: { id: "p1" },
      voice,
    }),
    "agrees"
  )
  assert.equal(
    helpers.voiceCheck({
      displayName: "Julia Klöckner",
      profile: { id: "p2" },
      voice,
    }),
    "conflict"
  )
  assert.equal(
    helpers.voiceCheck({ displayName: "Unbekannt", voice }),
    "conflict"
  )
  assert.equal(helpers.voiceCheck({ displayName: "", voice }), undefined)
  assert.equal(helpers.voiceCheck({ displayName: "Bodo Ramelow" }), undefined)
})

test("names are checked against every source", () => {
  const protocol = { source: "protocol", name: "Bodo Ramelow (Die Linke)" }
  const caption = { source: "caption", name: "bodo ramelow" }
  assert.equal(
    helpers.nameCheck({
      displayName: "Bodo Ramelow",
      sources: [protocol, caption],
    }),
    "agrees"
  )
  assert.equal(
    helpers.nameCheck({ displayName: "Bodo Ramelow", sources: [protocol] }),
    undefined
  )
  assert.equal(
    helpers.nameCheck({
      displayName: "Bodo Ramelow",
      sources: [protocol, { source: "announcement", name: "Julia Klöckner" }],
    }),
    undefined
  )
  assert.equal(
    helpers.nameCheck({
      displayName: "Bodo Ramelow",
      sources: [caption, { source: "announcement", name: "Julia Klöckner" }],
    }),
    "conflict"
  )
  // A protocol that names someone else does not settle the name.
  assert.equal(
    helpers.nameCheck({
      displayName: "Julia Klöckner",
      sources: [protocol, { source: "announcement", name: "Julia Klöckner" }],
    }),
    "conflict"
  )
  const voice = {
    profileId: "p1",
    name: "Bodo Ramelow",
    scope: "bundestag",
    score: 0.9,
  }
  assert.equal(
    helpers.nameCheck({
      displayName: "Bodo Ramelow",
      profile: { id: "p1" },
      voice,
      sources: [protocol],
    }),
    "agrees"
  )
  assert.equal(
    helpers.nameCheck({
      displayName: "Bodo Ramelow",
      profile: { id: "p2" },
      voice,
      sources: [protocol],
    }),
    undefined
  )
})

test("the name flow tells what led to the name", () => {
  const voice = {
    profileId: "p1",
    name: "Bodo Ramelow",
    scope: "bundestag",
    score: 0.9,
  }
  const agreed = flow({
    displayName: "Bodo Ramelow (Die Linke)",
    nameSource: "ai",
    voice,
    sources: [
      { source: "announcement", name: "Bodo Ramelow" },
      { source: "caption", name: "Julia Klöckner" },
    ],
  })
  assert.deepEqual(agreed.states, {
    voice: "match",
    transcript: "match",
    picture: "mismatch",
  })
  assert.equal(agreed.reason, "agree")
  assert.equal(agreed.mismatches, 1)

  const person = flow({
    displayName: "Anna",
    nameSource: "manual",
    voice,
    sources: [],
  })
  assert.deepEqual(person.states, {
    voice: "mismatch",
    transcript: "none",
    picture: "none",
    person: "match",
  })
  assert.equal(person.reason, "person")

  const open = flow({
    displayName: "",
    sources: [{ source: "announcement", name: "Cem" }],
  })
  assert.equal(open.states.transcript, "open")
  assert.equal(open.reason, "open")
})

test("the plenary protocol belongs to Bundestag sittings and decides there", () => {
  const speaker = { displayName: "Anna", nameSource: "ai" }
  assert.equal("protocol" in flow(speaker).states, false)
  assert.equal(flow(speaker, true).states.protocol, "none")
  assert.equal(flow(speaker, true).reason, "unknown")
  assert.equal(
    flow({ ...speaker, sources: [{ source: "protocol", name: "Anna (SPD)" }] })
      .reason,
    "protocol"
  )
})

test("names of a protocol transcript come from the protocol, not from a person", () => {
  const speaker = { label: "Bundestag · Anna (SPD)", nameSource: "manual" }
  const original = flow({ ...speaker, displayName: "Anna (SPD)" })
  assert.equal(original.reason, "protocol")
  assert.equal("person" in original.states, false)
  assert.equal(flow({ ...speaker, displayName: "Berta" }).reason, "person")
})

test("a person's confirmation settles a disagreement", () => {
  const speaker = {
    displayName: "Bodo Ramelow (Die Linke)",
    voice: { profileId: "p1", name: "Bodo Ramelow", scope: "x", score: 0.9 },
    sources: [{ source: "caption", name: "Julia Klöckner" }],
  }
  // Without a linked profile the voice is compared by name.
  assert.equal(helpers.voiceCheck(speaker), "agrees")
  assert.equal(helpers.nameCheck({ ...speaker, nameSource: "ai" }), "conflict")
  const confirmed = { ...speaker, nameSource: "manual" }
  assert.equal(helpers.nameCheck(confirmed), undefined)
  assert.equal(flow(confirmed).reason, "person")
  assert.equal(flow(confirmed).states.picture, "mismatch")
})

test("a suggestion next to a name is shown as the source that gave it", () => {
  const speaker = {
    displayName: "Christopher Thorn",
    nameSource: "ai",
    suggestedName: "Sascha Lensing",
    suggestionConfidence: 0.7,
    suggestionEvidence:
      "Video caption at 02:26:56: Sascha Lensing, AfD (1 matching images, 1 speech turns)",
  }
  assert.equal(flow(speaker).states.picture, "mismatch")
  assert.equal(helpers.nameCheck(speaker), "conflict")
  assert.equal(
    flow({ ...speaker, suggestionEvidence: "He is greeted by name." }).states
      .transcript,
    "mismatch"
  )
  // A recorded source wins over the older suggestion.
  assert.equal(
    flow({
      ...speaker,
      sources: [{ source: "caption", name: "Christopher Thorn" }],
    }).states.picture,
    "match"
  )
  assert.equal(helpers.nameCheck({ ...speaker, suggestedName: "" }), undefined)
})

test("only a speaker without a name has a suggestion waiting", () => {
  const suggested = (speaker: object) =>
    nameSuggested(speaker as TranscriptionSpeaker)
  const voice = { profileId: "p", name: "Anna", scope: "x", score: 0.8 }
  assert.equal(suggested({ suggestedName: "Anna" }), true)
  assert.equal(suggested({ voiceHint: "Anna", voice }), true)
  assert.equal(suggested({ voice }), false)
  assert.equal(
    suggested({ displayName: "Berta", suggestedName: "Anna" }),
    false
  )
})
