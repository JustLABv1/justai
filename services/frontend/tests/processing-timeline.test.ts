import assert from "node:assert/strict"
import test from "node:test"
import {
  liveTimeline,
  parallelLanes,
  topicSpeakerSteps,
  topicSpeakerTimeline,
  videoTimeline,
} from "../lib/processing-timeline.ts"
import type {
  TranscriptionSegment,
  TranscriptionVideoPipelineStep,
  TranscriptionVideoUpload,
} from "../lib/types.ts"

const upload = {
  expectedBytes: 100 * 1048576,
  bytes: 100 * 1048576,
} as TranscriptionVideoUpload
const segment = (text: string, polishedText?: string) =>
  ({ text, polishedText }) as TranscriptionSegment
const pipeline = (
  active: string,
  parallel?: TranscriptionVideoPipelineStep["parallel"]
): TranscriptionVideoPipelineStep[] => {
  const keys = [
    "upload",
    "transcription",
    "diarization",
    "grammar",
    "finalization",
  ]
  const at = keys.indexOf(active)
  return keys.map((key, index) => ({
    key,
    status: index < at ? "completed" : index === at ? "active" : "pending",
    parallel: index === at ? parallel : undefined,
  }))
}

test("parallel lanes split completed slices round-robin so every lane fills", () => {
  const lanes = parallelLanes(10, 6, 4)
  assert.equal(lanes.length, 4)
  // slices 0..9 over 4 lanes: 3,3,2,2 slices; the first 6 are done.
  assert.deepEqual(
    lanes.map((lane) => lane.value),
    [2 / 3, 2 / 3, 1 / 2, 1 / 2]
  )
  assert.deepEqual(
    parallelLanes(10, 10, 4).map((lane) => lane.value),
    [1, 1, 1, 1]
  )
  assert.deepEqual(
    parallelLanes(10, 0, 4).map((lane) => lane.value),
    [0, 0, 0, 0]
  )
})

test("parallel lanes never outnumber slices and stay readable", () => {
  assert.equal(parallelLanes(3, 1, 8).length, 3)
  assert.equal(parallelLanes(40, 1, 16).length, 6)
  assert.equal(parallelLanes(40, 1).length, 4)
  assert.equal(
    parallelLanes(40, 99, 4).every((lane) => lane.value === 1),
    true
  )
})

test("parallel transcription shows lanes and marks the fusing phase", () => {
  const transcribing = videoTimeline(
    pipeline("transcription", {
      phase: "transcribing",
      sliceCount: 8,
      completedSlices: 4,
      workerCount: 4,
    }),
    upload,
    []
  )
  assert.equal(transcribing.laneStepKey, "transcription")
  assert.equal(transcribing.fusing, false)
  assert.deepEqual(
    transcribing.lanes?.map((lane) => lane.value),
    [0.5, 0.5, 0.5, 0.5]
  )
  const active = transcribing.segments.find((s) => s.key === "transcription")
  assert.equal(active?.state, "active")
  assert.equal(active?.progress, 0.5)

  const fusing = videoTimeline(
    pipeline("transcription", {
      phase: "fusing",
      sliceCount: 8,
      completedSlices: 6,
      workerCount: 4,
    }),
    upload,
    []
  )
  assert.equal(fusing.fusing, true)
  assert.equal(
    fusing.lanes?.every((lane) => lane.value === 1),
    true
  )
})

test("transcription without parallel slices has no lanes", () => {
  for (const parallel of [
    undefined,
    { phase: "preparing", sliceCount: 8 },
    { phase: "transcribing", sliceCount: 1, completedSlices: 0 },
  ]) {
    const model = videoTimeline(pipeline("transcription", parallel), upload, [])
    assert.equal(model.lanes, null)
    assert.equal(model.laneStepKey, null)
  }
})

test("polishing draws raw and polished text as lanes that merge into the step", () => {
  const model = videoTimeline(pipeline("grammar"), upload, [
    segment("eins", "Eins."),
    segment("zwei"),
    segment("drei", "Drei."),
    segment("  "),
    segment("vier"),
  ])
  assert.equal(model.laneStepKey, "grammar")
  assert.deepEqual(
    model.lanes?.map((lane) => [lane.id, lane.tone, lane.value]),
    [
      ["raw", "source", 1],
      ["polished", "work", 0.5],
    ]
  )
  assert.equal(model.segments.find((s) => s.key === "grammar")?.progress, 0.5)
})

test("retrying steps draw as active and finished steps keep their state", () => {
  const steps = pipeline("diarization")
  steps[2] = { ...steps[2], status: "retrying" }
  steps[1] = { ...steps[1], status: "skipped" }
  const model = videoTimeline(steps, upload, [])
  assert.deepEqual(
    model.segments.map((s) => s.state),
    ["completed", "skipped", "active", "pending", "pending"]
  )
  assert.equal(model.segments[2].progress, null)
  assert.equal(model.segments.at(-1)?.label, "Save transcript")
})

test("live processing polishes raw text into the final transcript", () => {
  const segments = [
    segment("a", "A."),
    segment("b"),
    segment("c"),
    segment("d"),
  ]
  const polishing = liveTimeline(
    {
      status: "processing",
      stage: "grammar",
      diarizationStatus: "completed",
      polishStatus: "processing",
    },
    segments
  )
  assert.deepEqual(
    polishing.segments.map((s) => s.state),
    ["completed", "completed", "active"]
  )
  assert.equal(polishing.laneStepKey, "grammar")
  assert.equal(polishing.lanes?.[1].value, 0.25)

  const diarizing = liveTimeline(
    {
      status: "processing",
      stage: "diarization",
      diarizationStatus: "processing",
      polishStatus: "queued",
    },
    segments
  )
  assert.deepEqual(
    diarizing.segments.map((s) => s.state),
    ["completed", "active", "pending"]
  )
  assert.equal(diarizing.lanes, null)

  const done = liveTimeline(
    {
      status: "completed",
      stage: "completed",
      diarizationStatus: "skipped",
      polishStatus: "completed",
    },
    segments
  )
  assert.deepEqual(
    done.segments.map((s) => s.state),
    ["completed", "skipped", "completed"]
  )
  assert.equal(done.lanes, null)
})

test("a single transcription stream shows audio and transcribed text catching up", () => {
  const timed = { ...upload, durationMs: 240_000 } as TranscriptionVideoUpload
  const at = (end: number) =>
    ({ text: "x", startOffsetMs: 0, endOffsetMs: end }) as TranscriptionSegment
  const model = videoTimeline(pipeline("transcription"), timed, [
    at(30_000),
    at(60_000),
    { ...at(200_000), text: " " },
  ])
  assert.equal(model.laneStepKey, "transcription")
  assert.deepEqual(
    model.lanes?.map((lane) => [lane.id, lane.tone, lane.value]),
    [
      ["audio", "source", 1],
      ["text", "work", 0.25],
    ]
  )
  assert.equal(
    model.segments.find((s) => s.key === "transcription")?.progress,
    0.25
  )
  const preparing = videoTimeline(
    pipeline("transcription", { phase: "preparing" }),
    timed,
    []
  )
  assert.equal(preparing.lanes, null)
})

test("topic speaker steps follow the item's own run", () => {
  const states = (progress: Parameters<typeof topicSpeakerSteps>[0]) =>
    topicSpeakerSteps(progress).map((step) => step.state)
  assert.deepEqual(states({ status: "waiting" }), [
    "active",
    "pending",
    "pending",
    "pending",
  ])
  assert.deepEqual(states({ status: "processing", stage: "separation" }), [
    "completed",
    "completed",
    "active",
    "pending",
  ])
  assert.deepEqual(states({ status: "failed", stage: "audio" }), [
    "completed",
    "failed",
    "pending",
    "pending",
  ])
  // A failure without a step is the sitting's separation.
  assert.deepEqual(states({ status: "failed" }), [
    "completed",
    "completed",
    "failed",
    "pending",
  ])
  assert.deepEqual(states({ status: "skipped" }), [
    "completed",
    "skipped",
    "skipped",
    "skipped",
  ])
  assert.deepEqual(states({ status: "processing", stage: "sitting" }), [
    "completed",
    "skipped",
    "active",
    "pending",
  ])
  assert.deepEqual(states({ status: "waiting", stage: "sitting" }), [
    "completed",
    "pending",
    "pending",
    "pending",
  ])
})

test("the wait for an item's last lines fills over thirty seconds", () => {
  const wait = (ms: number) =>
    topicSpeakerTimeline({ status: "waiting" }, ms).segments[0].progress
  assert.equal(wait(15_000), 0.5)
  assert.equal(wait(90_000), 1)
  assert.equal(
    topicSpeakerTimeline({ status: "processing", stage: "names" }, 5_000)
      .segments[0].progress,
    null
  )
})
