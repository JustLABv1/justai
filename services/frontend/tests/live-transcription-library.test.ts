import assert from "node:assert/strict"
import test from "node:test"

import {
  liveLibraryGroups,
  liveLibrarySource,
  nestedTopicTitle,
  sittingsOf,
  videoLibraryPath,
  type VideoTranscriptionLibraryItem,
} from "../lib/video-transcription-library.ts"

const now = new Date(2026, 10, 27, 15, 0)

function item(
  id: string,
  createdAt: Date,
  status: VideoTranscriptionLibraryItem["status"] = "completed"
): VideoTranscriptionLibraryItem {
  return {
    id,
    title: id,
    fileName: "",
    status,
    language: "de",
    durationMs: 0,
    hasSummary: false,
    createdAt: createdAt.toISOString(),
    updatedAt: createdAt.toISOString(),
  }
}

test("a sitting created days ahead is dated by when its capture started", () => {
  const sitting = {
    ...item("sitting", new Date(2026, 10, 20, 9, 52)),
    startedAt: new Date(2026, 10, 27, 13, 0).toISOString(),
  }
  const groups = liveLibraryGroups([sitting], now)
  assert.deepEqual(
    groups.map((group) => group.key),
    ["today"]
  )
})

test("live sessions are grouped by what runs now, what is planned, then by day and month", () => {
  const groups = liveLibraryGroups(
    [
      item("today-late", new Date(2026, 10, 27, 14, 30)),
      item("running", new Date(2026, 10, 27, 14, 0), "live"),
      item("today-early", new Date(2026, 10, 27, 9, 0)),
      item("yesterday", new Date(2026, 10, 26, 18, 0)),
      item("planned", new Date(2026, 10, 25, 10, 0), "waiting"),
      item("this-week", new Date(2026, 10, 22, 10, 0)),
      item("october", new Date(2026, 9, 30, 10, 0)),
      item("august", new Date(2026, 7, 1, 10, 0)),
      item("paused", new Date(2026, 10, 20, 10, 0), "paused"),
    ],
    now
  )
  assert.deepEqual(
    groups.map((group) => [group.key, group.items.map((entry) => entry.id)]),
    [
      ["now", ["running", "paused"]],
      ["scheduled", ["planned"]],
      ["today", ["today-late", "today-early"]],
      ["yesterday", ["yesterday"]],
      ["week", ["this-week"]],
      ["month:2026-10", ["october"]],
      ["month:2026-08", ["august"]],
    ]
  )
})

test("the source filter lives in the URL of the live list only", () => {
  assert.equal(liveLibrarySource("streams"), "streams")
  assert.equal(liveLibrarySource("podcasts"), "all")
  assert.equal(
    videoLibraryPath(1, "", "open", "live", "meetings"),
    "/live-transcription?source=meetings&status=open"
  )
  assert.equal(
    videoLibraryPath(1, "", "all", "video", "meetings"),
    "/video-transcription"
  )
})

test("a topic transcript below its sitting drops the sitting's name and its label", () => {
  const base = {
    id: "t",
    fileName: "",
    status: "completed" as const,
    language: "de",
    durationMs: 0,
    hasSummary: false,
    createdAt: "2026-11-26T09:54:00Z",
    updatedAt: "2026-11-26T09:54:00Z",
  }
  assert.equal(
    nestedTopicTitle({
      ...base,
      title:
        "hier: Einzelplan 09 Bundesministerium für Wirtschaft und Energie (EPL 09) · 112. Sitzung des Bundestages · 26.11.2026",
      parentTitle: "112. Sitzung des Bundestages · 26.11.2026",
      topicLabel: "EPL 09",
    }),
    "Einzelplan 09 Bundesministerium für Wirtschaft und Energie"
  )
  // A renamed transcript keeps its own title.
  assert.equal(
    nestedTopicTitle({
      ...base,
      title: "Meine Notizen zum Haushalt",
      parentTitle: "112. Sitzung des Bundestages · 26.11.2026",
      topicLabel: "EPL 09",
    }),
    "Meine Notizen zum Haushalt"
  )
})

test("a sitting's live capture and protocol are one entry, opened at the protocol", () => {
  const capture = {
    ...item("capture", new Date(2026, 11, 9, 15, 54)),
    sittingNo: 114,
    sourceKind: "stream",
  }
  const protocol = {
    ...item("protocol", new Date(2026, 11, 10, 9, 36)),
    startedAt: new Date(2026, 11, 9, 14, 0).toISOString(),
    sittingNo: 114,
    sourceKind: "protocol",
  }
  const loose = item("loose", new Date(2026, 11, 8, 10, 0))
  const sittings = sittingsOf([capture, protocol, loose])
  assert.deepEqual(
    sittings.map((sitting) => [
      sitting.key,
      sitting.primary.id,
      sitting.versions.map((version) => version.id),
    ]),
    [
      ["sitting-114", "protocol", ["capture", "protocol"]],
      ["loose", "loose", ["loose"]],
    ]
  )
  assert.equal(
    sittings[0].representative.startedAt,
    new Date(2026, 11, 9, 14, 0).toISOString()
  )
})

test("a running capture is what a sitting opens while it is live", () => {
  const sittings = sittingsOf([
    { ...item("done", new Date(2026, 11, 10, 10, 49)), sittingNo: 115 },
    {
      ...item("running", new Date(2026, 11, 10, 13, 17), "live"),
      sittingNo: 115,
    },
  ])
  assert.equal(sittings.length, 1)
  assert.equal(sittings[0].primary.id, "running")
  assert.equal(sittings[0].representative.status, "live")
})
