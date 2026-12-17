import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import test from "node:test"
import ts from "typescript"

// Load only the summary helper; the import panel needs a browser.
const source = readFileSync(
  new URL("../components/speaker-import.tsx", import.meta.url),
  "utf8"
)
const js = ts.transpileModule(
  source.slice(
    source.indexOf("/** The summary of the nightly"),
    source.indexOf("/**\n * Builds the Bundestag library")
  ),
  { compilerOptions: { module: ts.ModuleKind.CommonJS } }
).outputText
type Run = { total: number; done: number; error?: string; canceled?: boolean }
const exports: {
  lastNightly: (
    schedule: { lastRun?: Run; lastError?: string } | undefined,
    l: (de: string, en: string) => string
  ) => string | null
} = {} as never
new Function("exports", js)(exports)
const de = (text: string) => text

test("the nightly import says how its last run went", () => {
  assert.equal(exports.lastNightly(undefined, de), null)
  assert.equal(exports.lastNightly({}, de), null)
  assert.equal(
    exports.lastNightly({ lastRun: { total: 12, done: 12 } }, de),
    "Letzter Lauf: 12 neue Reden analysiert"
  )
  assert.equal(
    exports.lastNightly({ lastRun: { total: 0, done: 0 } }, de),
    "Letzter Lauf: keine neuen Reden"
  )
  assert.match(
    exports.lastNightly(
      { lastRun: { total: 20, done: 4, canceled: true } },
      de
    ) ?? "",
    /abgebrochen nach 4 von 20/
  )
  // A run that could not start wins over the one before it.
  assert.match(
    exports.lastNightly(
      { lastRun: { total: 3, done: 3 }, lastError: "endpoint gone" },
      de
    ) ?? "",
    /nicht gestartet: endpoint gone/
  )
})
