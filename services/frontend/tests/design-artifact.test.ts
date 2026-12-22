import test from "node:test"
import assert from "node:assert/strict"
import {
  canvasFiles,
  changedSlide,
  designDocument,
  designFile,
  repairImports,
  revisedFiles,
} from "../lib/design-artifact.ts"

const first =
  "```tsx Light\nexport default function App(){return <h1>Hi</h1>}\n```"
const second = "```jsx Dark\nexport default () => <main/>\n```"
test("streamed designs expose finished variants while the next file is being written", () => {
  const value = first + "\n" + second.slice(0, -3)
  assert.deepEqual(
    canvasFiles(value, true).map((f) => [f.name, f.complete]),
    [
      ["Light", true],
      ["Dark", false],
    ]
  )
  assert.deepEqual(canvasFiles(value), [])
})
test("editing one file leaves the other variant intact", () => {
  const text = first + "\n\n" + second
  const [a, b] = canvasFiles(text)
  assert.ok(designFile(a) && designFile(b))
  const edited = text.slice(0, b.start) + "new source" + text.slice(b.end)
  assert.deepEqual(
    canvasFiles(edited).map((f) => f.code),
    [a.code, "new source"]
  )
  assert.deepEqual(canvasFiles("A document\n" + first), [])
})
test("code, slides and Mermaid stay distinct from executable designs", () => {
  for (const lang of ["python", "mermaid", "slides"]) {
    const [file] = canvasFiles(
      "```" + lang + " Title\n# First\n---\n# Second\n```"
    )
    assert.equal(file.language, lang)
    assert.equal(designFile(file), false)
    assert.equal(file.code, "# First\n---\n# Second")
  }
})
test("preview source cannot introduce a script tag into the sandbox template", () => {
  const input = '</script><script>alert("unsafe")</script>'
  const doc = designDocument("/* local bundle */", input)
  assert.ok(!doc.includes(input))
  assert.equal(doc.match(/<script/g)?.length, 2)
  assert.ok(doc.includes("connect-src 'none'"))
})
test("variant names written as attributes are shown without the syntax", () => {
  for (const [header, name] of [
    ['variant="Modern Enterprise"', "Modern Enterprise"],
    ["Dark Analytics", "Dark Analytics"],
    ["title='Minimal'", "Minimal"],
    ["variant-dark-glass", "Dark glass"],
    ["", "Design 1"],
  ])
    assert.equal(canvasFiles("```tsx " + header + "\nx\n```")[0].name, name)
})
test("exported imports point at the module that has each component", () => {
  const files = {
    "components/ui/card.tsx": "export {\n  Card,\n  CardTitle,\n}",
    "components/ui/button.tsx": "export { Button, buttonVariants }",
  }
  assert.equal(
    repairImports(
      `import { Card, Button as B } from '@/components/ui/card';\nimport x from "react"`,
      files
    ),
    `import { Card } from "@/components/ui/card"\nimport { Button as B } from "@/components/ui/button"\nimport x from "react"`
  )
})
test("a revised presentation opens on the first slide that changed", () => {
  const deck = (...pages: string[]) =>
    "```slides Talk\n" + pages.join("\n---\n") + "\n```"
  const before = deck("# A", "# B", "# C")
  assert.equal(changedSlide(before, deck("# A", "# B", "# C", "# D")), 3)
  assert.equal(changedSlide(before, deck("# A", "# X", "# C")), 1)
  assert.equal(changedSlide(before, deck("# A", "# B")), 1)
  assert.equal(changedSlide(before, first), 0)
})
test("a revision of one variant keeps the others in the preview", () => {
  const saved = canvasFiles(first + "\n" + second)
  const written = canvasFiles("```jsx Dark\nconst next", true)
  assert.deepEqual(
    revisedFiles(saved, written).map((f) => [f.name, f.complete]),
    [
      ["Light", true],
      ["Dark", false],
    ]
  )
  assert.equal(revisedFiles([], written), written)
})
