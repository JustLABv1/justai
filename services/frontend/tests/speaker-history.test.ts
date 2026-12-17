import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import test from "node:test"
import ts from "typescript"

// Load only the helpers; the history panel needs a browser.
const source = readFileSync(
  new URL("../components/speaker-history.tsx", import.meta.url),
  "utf8"
)
const js = ts.transpileModule(
  source.slice(
    source.indexOf("const PAGE"),
    source.indexOf("export function SpeakerHistory")
  ),
  { compilerOptions: { module: ts.ModuleKind.CommonJS } }
).outputText
const exports: {
  fillMonths: (
    months: { month: string; contributions: number; speakingMs: number }[]
  ) => { month: string; contributions: number }[]
  contributionHref: (c: {
    sessionId: string
    video: boolean
    startMs: number
  }) => string
} = {} as never
new Function("exports", js)(exports)

test("months without contributions are filled in", () => {
  const months = exports.fillMonths([
    { month: "2025-11", contributions: 2, speakingMs: 10 },
    { month: "2026-02", contributions: 1, speakingMs: 5 },
  ])
  assert.deepEqual(
    months.map((m) => `${m.month}:${m.contributions}`),
    ["2025-11:2", "2025-12:0", "2026-01:0", "2026-02:1"]
  )
})

test("contributions link to their moment in the transcript", () => {
  assert.equal(
    exports.contributionHref({
      sessionId: "abc",
      video: true,
      startMs: 12000.4,
    }),
    "/video-transcription/abc?at=12000"
  )
  assert.equal(
    exports.contributionHref({ sessionId: "abc", video: false, startMs: -5 }),
    "/live-transcription/abc?at=0"
  )
})
