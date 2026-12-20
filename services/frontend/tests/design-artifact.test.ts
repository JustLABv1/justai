import test from "node:test"
import assert from "node:assert/strict"
import {
  canvasFiles,
  designDocument,
  designFile,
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
