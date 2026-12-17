import assert from "node:assert/strict"
import test from "node:test"

import {
  errorReport,
  rememberRequestError,
  requestErrorFor,
  shortened,
} from "../lib/error-details.ts"

test("long toast texts are shortened at a word", () => {
  assert.equal(shortened("short"), "short")
  const long = `${"word ".repeat(50)}end`
  const short = shortened(long)
  assert.ok(short.length <= 162, short)
  assert.ok(short.endsWith("word …"), short)
  // A token without spaces is cut where it has to be.
  assert.equal(shortened("x".repeat(200)), `${"x".repeat(160)} …`)
})

test("a toast finds the failed request it reports", () => {
  const at = 1_000_000
  rememberRequestError({
    message: "choose a pyannote endpoint",
    status: 400,
    requestId: "req-1",
    path: "/api/v1/speaker-library/import/bundestag",
    at,
  })
  assert.equal(
    requestErrorFor(
      ["Import failed: choose a pyannote endpoint"],
      at + 500,
      false
    )?.requestId,
    "req-1"
  )
  // A page's own wording: only an error toast right after it.
  assert.equal(
    requestErrorFor(["Import could not start"], at + 500, true)?.status,
    400
  )
  assert.equal(
    requestErrorFor(["Import could not start"], at + 500, false),
    undefined
  )
  assert.equal(
    requestErrorFor(["Import could not start"], at + 5000, true),
    undefined
  )
  // Too old to be about this toast.
  assert.equal(
    requestErrorFor(["choose a pyannote endpoint"], at + 20000, true),
    undefined
  )
})

test("the report holds everything needed for a ticket", () => {
  const report = errorReport(
    {
      title: "Import could not start",
      message: "choose a pyannote endpoint",
      status: 400,
      code: "bad_request",
      requestId: "req-1",
      path: "/api/v1/x",
      details: { field: "endpointId" },
      at: Date.UTC(2026, 11, 17, 9, 0),
    },
    (name) => (name === "Request ID" ? "Anfrage-ID" : name)
  )
  for (const part of [
    "Import could not start",
    "choose a pyannote endpoint",
    "Status: 400",
    "Code: bad_request",
    "Anfrage-ID: req-1",
    "Request: /api/v1/x",
    "Time: 2026-12-17T09:00:00.000Z",
    '"field": "endpointId"',
  ]) {
    assert.ok(report.includes(part), part)
  }
})
