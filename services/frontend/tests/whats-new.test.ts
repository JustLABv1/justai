import assert from "node:assert/strict"
import test from "node:test"

import { findHelpArticle } from "../lib/help-articles.ts"
import { de } from "../lib/i18n/de.ts"
import {
  isKnownWorkspaceRoute,
  parseWorkspaceRoute,
} from "../lib/workspace-routes.ts"
import {
  isWhatsNewUnread,
  unreadWhatsNew,
  visibleWhatsNew,
  whatsNewEntries,
  type WhatsNewEntry,
} from "../lib/whats-new.ts"

const entry = (overrides: Partial<WhatsNewEntry>): WhatsNewEntry => ({
  id: "2026-12-example",
  publishedAt: "2026-12-09",
  title: "t",
  summary: "s",
  audience: "everyone",
  ...overrides,
})

test("entries have unique, server-accepted ids and valid dates", () => {
  const ids = new Set<string>()
  for (const item of whatsNewEntries) {
    assert.match(item.id, /^\d{4}-\d{2}-[a-z0-9-]+$/, item.id)
    assert.ok(item.id.length <= 80, item.id)
    assert.ok(!ids.has(item.id), `duplicate ${item.id}`)
    ids.add(item.id)
    assert.match(item.publishedAt, /^\d{4}-\d{2}-\d{2}$/)
    assert.ok(!Number.isNaN(Date.parse(item.publishedAt)), item.publishedAt)
    assert.ok(item.id.startsWith(item.publishedAt.slice(0, 7)), item.id)
  }
})

test("entries are translated and link to places that exist", () => {
  const keys = de as Record<string, string>
  for (const item of whatsNewEntries) {
    for (const key of [item.title, item.summary, item.action?.label]) {
      if (key) assert.ok(keys[key], `missing German text for "${key}"`)
    }
    if (item.helpArticle) {
      assert.ok(findHelpArticle(item.helpArticle), item.helpArticle)
    }
    if (item.action) {
      const url = new URL(item.action.href, "http://justai.test")
      assert.ok(isKnownWorkspaceRoute(url.pathname), item.action.href)
      if (url.pathname === "/admin") {
        const route = parseWorkspaceRoute(url.pathname, url.searchParams)
        assert.equal(route.adminTab, url.searchParams.get("tab"))
      }
    }
  }
})

test("audience and opt-in features decide what is shown", () => {
  const entries = [
    entry({ id: "2026-12-all" }),
    entry({ id: "2026-12-admin", audience: "admin" }),
    entry({ id: "2026-12-api", requires: "apiAccess" }),
  ]
  const ids = (list: WhatsNewEntry[]) => list.map((item) => item.id)
  assert.deepEqual(ids(visibleWhatsNew({}, entries)), ["2026-12-all"])
  assert.deepEqual(ids(visibleWhatsNew({ platformAdmin: true }, entries)), [
    "2026-12-all",
    "2026-12-admin",
  ])
  assert.deepEqual(
    ids(visibleWhatsNew({ features: { apiAccess: true } }, entries)),
    ["2026-12-all", "2026-12-api"]
  )
})

test("newest entries come first", () => {
  const list = visibleWhatsNew({}, [
    entry({ id: "2026-01-old", publishedAt: "2026-01-02" }),
    entry({ id: "2026-12-new", publishedAt: "2026-12-01" }),
  ])
  assert.deepEqual(
    list.map((item) => item.id),
    ["2026-12-new", "2026-01-old"]
  )
})

test("read entries and ones older than the account are not new", () => {
  const item = entry({ publishedAt: "2026-12-09" })
  const state = (seenIds: string[], accountCreatedAt: string) => ({
    seenIds,
    accountCreatedAt,
  })
  assert.equal(isWhatsNewUnread(item, state([], "2026-01-01T00:00:00Z")), true)
  assert.equal(
    isWhatsNewUnread(item, state([item.id], "2026-01-01T00:00:00Z")),
    false
  )
  // Released on the account's first day: still new.
  assert.equal(isWhatsNewUnread(item, state([], "2026-12-09T15:00:00Z")), true)
  assert.equal(isWhatsNewUnread(item, state([], "2026-12-10T08:00:00Z")), false)
  assert.deepEqual(unreadWhatsNew([item], null), [])
})
