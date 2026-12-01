import assert from "node:assert/strict"
import test from "node:test"
import { remarkCitations, type CitationNode } from "../lib/remark-citations.ts"

const text = (value: string): CitationNode => ({ type: "text", value })
const paragraph = (...children: CitationNode[]): CitationNode => ({ type: "paragraph", children })
const link = (title: string, url = "https://docs.example/network"): CitationNode =>
  ({ type: "link", url, children: [text(title)] })
const root = (...children: CitationNode[]): CitationNode => ({ type: "root", children })
const transform = remarkCitations()

test("moves the screenshot's superscript references and numbered link footer inline", () => {
  const tree = root(
    paragraph(text("Backend erlauben¹. Anschließend prüfen².")),
    { type: "thematicBreak" },
    paragraph(text("[1] "), link("Network Policies"), text(" [2] "), link("Prüfung")),
  )
  transform(tree)
  assert.equal(tree.children?.length, 1)
  const citations = tree.children![0].children!.filter((node) => node.type === "link")
  assert.deepEqual(citations.map((node) => node.title), ["Network Policies", "Prüfung"])
  assert.equal(citations[0].data?.hProperties?.["data-justai-citation"], "1")
})

test("supports bracket references and separate bibliography paragraphs", () => {
  const tree = root(paragraph(text("Erklärung [12].")), paragraph(text("[12] "), link("Quelle")))
  transform(tree)
  assert.equal(tree.children?.length, 1)
  assert.equal(tree.children![0].children![1].type, "link")
})

test("keeps ordinary links, code, and unresolved references", () => {
  const tree = root(paragraph(text("Normal ¹ [9]"), link("Website")), { type: "code", value: "a[1]" })
  const before = structuredClone(tree)
  transform(tree)
  assert.deepEqual(tree, before)
})

test("keeps footer entries that cannot be placed instead of losing sources", () => {
  const tree = root(paragraph(text("Aussage [1]")), paragraph(text("[1] "), link("A"), text(" [2] "), link("B")))
  transform(tree)
  assert.equal(tree.children?.length, 2)
})

test("does not turn unsafe links or a numbered list in prose into citations", () => {
  for (const url of ["javascript:alert(1)", "data:text/html,test"]) {
    const tree = root(paragraph(text("Aussage¹")), paragraph(text("[1] "), link("Quelle", url)))
    const before = structuredClone(tree)
    transform(tree)
    assert.deepEqual(tree, before)
  }
  const tree = root(paragraph(text("[1] "), link("Link")), paragraph(text("Später¹")))
  const before = structuredClone(tree)
  transform(tree)
  assert.deepEqual(tree, before)
})

test("supports GFM footnotes without leaving a duplicate footnote section", () => {
  const tree = root(
    paragraph(text("Aussage"), { type: "footnoteReference", identifier: "1" }),
    { type: "footnoteDefinition", identifier: "1", children: [paragraph(link("Quelle"))] },
  )
  transform(tree)
  assert.equal(tree.children?.length, 1)
  assert.equal(tree.children![0].children![1].type, "link")
})

test("leaves mathematical powers and inline code intact alongside citations", () => {
  const tree = root(
    paragraph(text("x² und 10², Beleg²"), { type: "inlineCode", value: "array[2]" }),
    paragraph(text("[2] "), link("Quelle")),
  )
  transform(tree)
  assert.equal(tree.children![0].children![0].value, "x² und 10², Beleg")
  assert.equal(tree.children![0].children!.at(-1)?.value, "array[2]")
})

test("the real Markdown renderer receives inline citations and no duplicate bibliography", async () => {
  const { createElement } = await import("react")
  const { renderToStaticMarkup } = await import("react-dom/server")
  const { default: Markdown } = await import("react-markdown")
  const html = renderToStaticMarkup(createElement(Markdown, {
    remarkPlugins: [remarkCitations],
    components: {
      a: ({ node, title }) => createElement("span", {
        "data-citation": node?.properties["data-justai-citation"],
      }, title),
    },
  }, "Backend erlauben¹. Prüfen².\n\n---\n\n[1] [Network Policies](https://docs.example/network) [2] [Prüfung](https://docs.example/check)"))
  assert.match(html, /data-citation="1"/)
  assert.match(html, /data-citation="2"/)
  assert.doesNotMatch(html, /<hr|\[1\]|\[2\]/)
})
