import assert from "node:assert/strict"
import { existsSync, readFileSync } from "node:fs"
import test from "node:test"

import {
  headingAnchor,
  helpArticles,
  helpPath,
  visibleHelpArticles,
  visibleHelpSections,
} from "../lib/help-articles.ts"
import { de } from "../lib/i18n/de.ts"
import { locales } from "../lib/i18n/locale.ts"
import {
  isKnownWorkspaceRoute,
  parseWorkspaceRoute,
  workspacePath,
} from "../lib/workspace-routes.ts"

const contentRoot = new URL("../public/help-content/", import.meta.url)
const read = (locale: string, id: string) =>
  readFileSync(new URL(`${locale}/${id}.md`, contentRoot), "utf8")

/** Anchors of every heading, as the help view renders them. */
const anchors = (markdown: string) =>
  new Set(
    markdown
      .split("\n")
      .filter((line) => /^#{1,6} /.test(line))
      .map((line) => headingAnchor(line.replace(/^#+ /, "")).id)
  )

test("every article exists in every language", () => {
  for (const locale of locales) {
    for (const article of helpArticles) {
      assert.ok(
        existsSync(new URL(`${locale}/${article.id}.md`, contentRoot)),
        `Missing ${locale}/${article.id}.md`
      )
    }
  }
})

test("article ids are unique and belong to their section", () => {
  const ids = helpArticles.map((article) => article.id)
  assert.equal(new Set(ids).size, ids.length)
  for (const article of helpArticles) {
    assert.ok(article.id.startsWith(`${article.section}/`), article.id)
  }
})

test("each article opens with its title in that language", () => {
  for (const article of helpArticles) {
    const titles = {
      en: article.title,
      de: (de as Record<string, string>)[article.title] ?? article.title,
    }
    for (const locale of locales) {
      const first = read(locale, article.id).split("\n")[0]
      assert.equal(first, `# ${titles[locale]}`, `${locale}/${article.id}`)
    }
  }
})

test("help titles and summaries have German translations", () => {
  for (const article of helpArticles) {
    for (const key of [article.title, article.summary]) {
      assert.ok(key in de, `Missing German translation: ${key}`)
    }
  }
})

test("links between articles point to existing articles and headings", () => {
  const ids = new Set(helpArticles.map((article) => article.id))
  for (const locale of locales) {
    for (const article of helpArticles) {
      const markdown = read(locale, article.id)
      for (const [, href] of markdown.matchAll(/\]\(([^)\s]+)\)/g)) {
        if (/^https:\/\//.test(href)) continue
        assert.ok(href.startsWith("/help"), `${locale}/${article.id}: ${href}`)
        const [path, anchor] = href.split("#")
        const target = path.replace(/^\/help\/?/, "")
        if (!target) continue
        assert.ok(ids.has(target), `${locale}/${article.id}: ${href}`)
        if (anchor) {
          assert.ok(
            anchors(read(locale, target)).has(anchor),
            `${locale}/${article.id}: ${href}`
          )
        }
      }
    }
  }
})

test("anchors used by help links in the app exist in every language", () => {
  const used: Array<[string, string]> = [
    ["user/bundestag", "topic-list"],
    ["user/live-transcription", "new-session"],
    ["owner/models-and-tools", "endpoints"],
    ["owner/models-and-tools", "mcp"],
    ["owner/models-and-tools", "git"],
    ["user/profile", "your-data"],
  ]
  for (const locale of locales) {
    for (const [id, anchor] of used) {
      assert.ok(
        anchors(read(locale, id)).has(anchor),
        `${locale}/${id}#${anchor}`
      )
    }
  }
})

test("explicit heading anchors are stable across languages", () => {
  assert.deepEqual(headingAnchor("Themen abonnieren {#subscriptions}"), {
    id: "subscriptions",
    text: "Themen abonnieren",
  })
  assert.equal(headingAnchor("Ein Video hochladen").id, "ein-video-hochladen")
  for (const article of helpArticles) {
    const explicit = (markdown: string) =>
      [...markdown.matchAll(/\{#([a-z0-9-]+)\}/g)].map((match) => match[1])
    assert.deepEqual(
      explicit(read("de", article.id)),
      explicit(read("en", article.id)),
      article.id
    )
  }
})

test("sections follow the person's role", () => {
  const ids = (audience: Parameters<typeof visibleHelpSections>[0]) =>
    visibleHelpSections(audience).map((section) => section.id)
  assert.deepEqual(ids({ workspaceRole: "member" }), ["user"])
  assert.deepEqual(ids({ workspaceRole: "admin" }), ["user", "owner"])
  assert.deepEqual(ids({ workspaceRole: "owner" }), ["user", "owner"])
  assert.deepEqual(ids({ workspaceRole: "member", platformAdmin: true }), [
    "user",
    "owner",
    "admin",
  ])
})

test("the Bundestag article follows the module", () => {
  const has = (bundestagEnabled: boolean) =>
    visibleHelpArticles({ bundestagEnabled }).some(
      (article) => article.id === "user/bundestag"
    )
  assert.equal(has(false), false)
  assert.equal(has(true), true)
})

test("help articles have their own address", () => {
  assert.equal(workspacePath("help"), "/help")
  assert.equal(workspacePath("help", "user/chat"), "/help/user/chat")
  assert.equal(
    helpPath("user/bundestag", "record"),
    "/help/user/bundestag#record"
  )
  const route = parseWorkspaceRoute(
    "/help/user/bundestag",
    new URLSearchParams()
  )
  assert.equal(route.view, "help")
  assert.equal(route.targetId, "user/bundestag")
  assert.equal(
    parseWorkspaceRoute("/help", new URLSearchParams()).targetId,
    null
  )
  assert.equal(isKnownWorkspaceRoute("/help"), true)
  assert.equal(isKnownWorkspaceRoute("/help/user/bundestag"), true)
  assert.equal(isKnownWorkspaceRoute("/help/user/bundestag/more"), false)
})
