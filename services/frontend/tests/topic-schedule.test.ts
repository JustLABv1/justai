import assert from "node:assert/strict"
import test from "node:test"

import { plannedMinutes, topicSchedule } from "../lib/topic-schedule.ts"
import type { TranscriptionTopic } from "../lib/types.ts"

const at = (hhmm: string) => `2026-12-10T${hhmm}:00Z`

function topic(
  order: number,
  start: string,
  end: string,
  extra: Partial<TranscriptionTopic> = {}
): TranscriptionTopic {
  return {
    id: `t${order}`,
    sessionId: "s",
    key: `k${order}`,
    order,
    kind: "TOP",
    label: `TOP ${order}`,
    title: `Item ${order}`,
    plannedStartAt: at(start),
    plannedEndAt: at(end),
    status: "planned",
    starred: false,
    summaryStatus: "none",
    recorded: false,
    updatedAt: at(start),
    ...extra,
  } as TranscriptionTopic
}

// Sitting 115: TOP 11 was planned for 14:45 and called at 15:23, an hour after plan
// the selected TOP 15 (planned 17:10) is expected later by the same amount.
test("the delay of the latest call carries over to the next selected item", () => {
  const topics = [
    topic(1, "13:05", "14:10", { status: "done", calledAt: at("13:47") }),
    topic(2, "14:10", "14:45", { status: "done", calledAt: at("14:49") }),
    topic(3, "14:45", "15:20", { status: "active", calledAt: at("15:23") }),
    topic(4, "17:10", "17:45", { starred: true }),
  ]
  const now = Date.parse(at("15:35"))
  const schedule = topicSchedule(topics, now)
  assert.equal(schedule.current?.label, "TOP 3")
  assert.equal(schedule.delayMs, 38 * 60_000)
  assert.equal(schedule.next?.topic.label, "TOP 4")
  assert.equal(schedule.next?.expectedAt, Date.parse(at("17:48")))
  // The plan is further along than the plenary.
  assert.ok(schedule.planShare! > schedule.plenaryShare!)
})

test("without a known call there is no delay, and the plan alone decides", () => {
  const schedule = topicSchedule(
    [topic(1, "09:00", "10:00"), topic(2, "10:00", "11:00", { starred: true })],
    Date.parse(at("09:30"))
  )
  assert.equal(schedule.delayMs, null)
  assert.equal(schedule.planShare, 0.25)
  assert.equal(schedule.plenaryShare, null)
  assert.equal(schedule.next?.expectedAt, Date.parse(at("10:00")))
})

test("an item without planned times counts ten minutes on the track", () => {
  assert.equal(plannedMinutes(topic(1, "09:00", "09:35")), 35)
  assert.equal(
    plannedMinutes({ ...topic(1, "09:00", "09:35"), plannedEndAt: undefined }),
    10
  )
})
