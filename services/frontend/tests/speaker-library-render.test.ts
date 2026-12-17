import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { createRequire } from "node:module"
import test from "node:test"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import ts from "typescript"

test("speaker library renders before policy and directory requests resolve", () => {
  const require = createRequire(import.meta.url)
  const source = readFileSync(
    new URL("../components/voice-controls.tsx", import.meta.url),
    "utf8"
  )
  const js = ts.transpileModule(source, {
    compilerOptions: {
      jsx: ts.JsxEmit.ReactJSX,
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
  }).outputText
  const exports: Record<string, React.ComponentType> = {}
  // Leave all effects pending and render only the directory's own markup.
  function load(id: string) {
    if (id === "react" || id === "react/jsx-runtime") return require(id)
    if (id === "@/lib/api") return { api: { getOrganizationId: () => null } }
    if (id === "@/components/locale-provider")
      return {
        useTranslations: () => ({ locale: "de", t: (key: string) => key }),
      }
    if (id === "next/navigation")
      return {
        useRouter: () => ({ replace: () => undefined }),
        useSearchParams: () => new URLSearchParams(),
      }
    if (id === "@/components/panelui/scroll-area")
      return { ScrollArea: require("react").Fragment }
    return new Proxy({}, { get: () => () => null })
  }
  new Function("require", "exports", js)(load, exports)
  const html = renderToStaticMarkup(createElement(exports.VoiceDirectory))
  assert.match(html, /Loading…/)
})
