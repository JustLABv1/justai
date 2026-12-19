import assert from "node:assert/strict"
import { readdirSync, readFileSync } from "node:fs"
import test from "node:test"
import { de } from "../lib/i18n/de.ts"
import { helpArticles } from "../lib/help-articles.ts"
import {
  availableTours,
  justyTours,
  placeTourBubble,
  resolveTourStep,
  searchTours,
} from "../lib/justy-tours.ts"

const ids = (query: string) =>
  searchTours(justyTours, query).map((tour) => tour.id)

test("whole questions find their tour in both languages", () => {
  assert.deepEqual(ids("Wie erstelle ich einen Agenten?"), ["agent"])
  assert.deepEqual(ids("Wie verbinde ich einen KI-Anbieter?"), ["provider"])
  assert.deepEqual(ids("Anbieter verbinden"), ["provider"])
  assert.deepEqual(ids("API-Schlüssel"), ["provider"])
  assert.equal(ids("start a live transcription")[0], "live")
  assert.equal(ids("Wie lade ich ein Video hoch?")[0], "video")
  assert.equal(ids("Transkript zusammenfassen")[0], "transcript")
  assert.equal(ids("Bundestagssitzung aufzeichnen")[0], "bundestag")
  assert.deepEqual(ids("Abo"), ["subscription"])
  assert.equal(ids("Stimme eines Sprechers speichern")[0], "speakers")
  assert.deepEqual(ids("Tell me about it"), [])
  assert.deepEqual(ids("Wetter"), [])
  assert.deepEqual(ids(""), [])
})

test("switched-off features have no tour", () => {
  assert.deepEqual(
    availableTours({ agents: "off" }).map((tour) => tour.id),
    ["provider", "live", "video", "transcript"]
  )
  const all = availableTours({}, { bundestag: true, speakerLibrary: true })
  assert.equal(all.length, justyTours.length)
  assert.ok(
    availableTours({ transcription: "off" }, { bundestag: true }).every(
      (tour) => tour.feature !== "transcription"
    )
  )
})

test("a tour follows what is on screen", () => {
  assert.equal(resolveTourStep(1, [true, true, false]), 1)
  assert.equal(resolveTourStep(1, [true, false, false, true]), 3)
  assert.equal(resolveTourStep(2, [true, true, false]), 1)
  assert.equal(resolveTourStep(0, [false, false]), null)
})

test("the bubble stays on screen and off the control", () => {
  const bubble = { width: 320, height: 180 }
  const screen = { width: 1440, height: 900 }
  const button = { left: 1280, top: 20, width: 140, height: 36 }
  assert.deepEqual(placeTourBubble(button, bubble, screen), { x: 1108, y: 72 })
  // Beside the sheet, not over its form.
  const sheet = { left: 700, top: 0, width: 740, height: 900 }
  const field = { left: 1100, top: 400, width: 256, height: 36 }
  assert.deepEqual(placeTourBubble(field, bubble, screen, sheet), {
    x: 364,
    y: 328,
  })
  const phone = { width: 375, height: 700 }
  const tall = { left: 10, top: 20, width: 355, height: 600 }
  assert.deepEqual(placeTourBubble(tall, bubble, phone, tall), {
    x: 27.5,
    y: 508,
  })
})

test("every step has a control in the interface and a German text", () => {
  const source = readdirSync("components", { recursive: true })
    .map(String)
    .filter((name) => name.endsWith(".tsx"))
    .map((name) => readFileSync(`components/${name}`, "utf8"))
    .join("\n")
  for (const tour of justyTours) {
    assert.ok(tour.title in de, tour.title)
    if (tour.missing) assert.ok(tour.missing in de, tour.missing)
    assert.ok(helpArticles.some((article) => article.id === tour.article))
    for (const step of tour.steps) {
      assert.ok(step.text in de, step.text)
      const prefix = step.target.replace(/(continue-).*/, "$1")
      assert.ok(
        source.includes(`data-justy="${step.target}"`) ||
          source.includes(`"${step.target}"`) ||
          (prefix !== step.target && source.includes("`" + prefix + "${")),
        step.target
      )
    }
  }
})
