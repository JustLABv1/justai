import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import test from "node:test"
import ts from "typescript"

// Load only the name helper; the card itself needs a browser.
const source = readFileSync(
  new URL("../components/speaker-profile-card.tsx", import.meta.url),
  "utf8"
)
const start = source.indexOf("const ROLE")
const end = source.indexOf("function duration")
const js = ts.transpileModule(source.slice(start, end), {
  compilerOptions: { module: ts.ModuleKind.CommonJS },
}).outputText
const exports: {
  splitSpeakerName: (value: string) => {
    name: string
    role: string
    party: string
  }
  voiceCheck: (speaker: object) => string | undefined
  nameCheck: (speaker: object) => string | undefined
} = {} as never
new Function("exports", js)(exports)

test("speaker names split into name and party or role", () => {
  assert.deepEqual(exports.splitSpeakerName("Felix Döring (SPD)"), {
    name: "Felix Döring",
    role: "",
    party: "SPD",
  })
  assert.deepEqual(exports.splitSpeakerName("Bodo Ramelow (Vizepräsident)"), {
    name: "Bodo Ramelow",
    role: "Vizepräsident",
    party: "",
  })
  assert.deepEqual(exports.splitSpeakerName(" Anna Beispiel "), {
    name: "Anna Beispiel",
    role: "",
    party: "",
  })
  assert.equal(
    exports.splitSpeakerName("Britta Haßelmann (BÜNDNIS 90/DIE GRÜNEN)").party,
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
    exports.voiceCheck({
      displayName: "Bodo Ramelow (Die Linke)",
      profile: { id: "p1" },
      voice,
    }),
    "agrees"
  )
  assert.equal(
    exports.voiceCheck({
      displayName: "Julia Klöckner",
      profile: { id: "p2" },
      voice,
    }),
    "conflict"
  )
  assert.equal(
    exports.voiceCheck({ displayName: "Unbekannt", voice }),
    "conflict"
  )
  assert.equal(exports.voiceCheck({ displayName: "", voice }), undefined)
  assert.equal(exports.voiceCheck({ displayName: "Bodo Ramelow" }), undefined)
})

test("names are checked against every source", () => {
  const protocol = { source: "protocol", name: "Bodo Ramelow (Die Linke)" }
  const caption = { source: "caption", name: "bodo ramelow" }
  assert.equal(
    exports.nameCheck({
      displayName: "Bodo Ramelow",
      sources: [protocol, caption],
    }),
    "agrees"
  )
  assert.equal(
    exports.nameCheck({ displayName: "Bodo Ramelow", sources: [protocol] }),
    undefined
  )
  assert.equal(
    exports.nameCheck({
      displayName: "Bodo Ramelow",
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
    exports.nameCheck({
      displayName: "Bodo Ramelow",
      profile: { id: "p1" },
      voice,
      sources: [protocol],
    }),
    "agrees"
  )
  assert.equal(
    exports.nameCheck({
      displayName: "Bodo Ramelow",
      profile: { id: "p2" },
      voice,
      sources: [protocol],
    }),
    "conflict"
  )
})
