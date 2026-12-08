import assert from "node:assert/strict"
import test from "node:test"

import { parseWorkspaceRoute, workspacePath } from "../lib/workspace-routes.ts"

const tabOf = (path: string, query = "") =>
  parseWorkspaceRoute(path, new URLSearchParams(query)).agentTab

test("every agents tab survives a round trip through its path", () => {
  for (const tab of ["tasks", "approvals", "routines", "agents"] as const) {
    const path = workspacePath(
      "agents",
      null,
      null,
      "workspace",
      "overview",
      tab
    )
    const [pathname, query = ""] = path.split("?")
    assert.equal(tabOf(pathname, query), tab, path)
  }
  // Tasks is the default, so it needs no query.
  assert.equal(
    workspacePath("agents", null, null, "workspace", "overview", "tasks"),
    "/agents"
  )
})

test("old assistant addresses open the agents tab", () => {
  const route = parseWorkspaceRoute("/assistants", new URLSearchParams())
  assert.equal(route.agentTab, "agents")
  assert.equal(route.legacyRedirect, "/agents?tab=agents")
  const query = parseWorkspaceRoute("/", new URLSearchParams("view=assistants"))
  assert.equal(query.agentTab, "agents")
  assert.equal(query.legacyRedirect, "/agents?tab=agents")
})
