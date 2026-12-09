import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import test from "node:test"

import { helpArticles } from "../lib/help-articles.ts"
import { searchHelp } from "../lib/help-search.ts"

const contentRoot = new URL("../public/help-content/", import.meta.url)
const documents = (locale: string) =>
  helpArticles.map((article) => ({
    id: article.id,
    title: article.title,
    summary: article.summary,
    markdown: readFileSync(
      new URL(`${locale}/${article.id}.md`, contentRoot),
      "utf8"
    ),
  }))

test("searching for Git finds the Git article first, with its sections", () => {
  const hits = searchHelp(documents("en"), "git")
  assert.equal(hits[0]?.id, "user/git")
  assert.ok(hits.some((hit) => hit.id === "owner/models-and-tools"))
  assert.ok(hits[0].sections.some((section) => section.anchor === "connect"))
})

test("every word must match, accents and case do not matter", () => {
  const hits = searchHelp(documents("de"), "git TOKEN")
  assert.ok(hits.length > 0)
  assert.equal(searchHelp(documents("de"), "git zzzz-nothing").length, 0)
  assert.ok(searchHelp(documents("de"), "uberblick").length > 0)
})

test("without loaded text only title and summary are searched", () => {
  const hits = searchHelp(
    [{ id: "user/git", title: "Git repositories", summary: "GitHub" }],
    "repositories"
  )
  assert.equal(hits.length, 1)
  assert.deepEqual(hits[0].sections, [])
  assert.equal(searchHelp([], "x").length, 0)
  assert.equal(searchHelp(documents("en"), "   ").length, 0)
})

test("snippets are plain text without Markdown", () => {
  for (const hit of searchHelp(documents("en"), "token")) {
    for (const section of hit.sections) {
      assert.ok(!/\*\*|\]\(/.test(section.snippet), section.snippet)
    }
  }
})
