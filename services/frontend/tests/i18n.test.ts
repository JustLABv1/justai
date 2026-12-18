import assert from "node:assert/strict"
import test from "node:test"
import { de } from "../lib/i18n/de.ts"
import { isLocale, resolveLocale } from "../lib/i18n/locale.ts"
import { translate, translateMessages } from "../lib/i18n/translate.ts"

test("explicit supported language takes precedence over browser preferences", () => {
  assert.equal(resolveLocale("de", "en-US,en;q=0.9"), "de")
  assert.equal(resolveLocale("en", "de-DE"), "en")
  assert.equal(isLocale("fr"), false)
  assert.equal(isLocale(undefined), false)
})

test("browser negotiation supports regional tags, quality weights and fallback", () => {
  assert.equal(resolveLocale(null, "de-DE,de;q=0.9,en;q=0.8"), "de")
  assert.equal(resolveLocale(null, "en-US;q=0.5,de-AT;q=0.9"), "de")
  assert.equal(resolveLocale("invalid", "fr-FR,de-CH;q=0.5"), "de")
  assert.equal(resolveLocale(null, "de;q=0,en;q=0.8"), "en")
  assert.equal(resolveLocale(null, "de;q=invalid,en;q=0.5"), "en")
  assert.equal(resolveLocale(null, "de;q=2,en;q=0.5"), "en")
  assert.equal(resolveLocale(null, "EN-gb,DE;q=0.9"), "en")
  assert.equal(resolveLocale(null, "fr,ja;q=0.9"), "en")
  assert.equal(resolveLocale(), "en")
})

test("German messages translate and English source messages remain available", () => {
  assert.equal(translate("de", "New chat"), "Neuer Chat")
  assert.equal(translate("en", "New chat"), "New chat")
  assert.equal(
    translate("de", "An unknown new message"),
    "An unknown new message"
  )
  assert.equal(translate("de", "constructor"), "constructor")
  assert.equal(translate("de", "__proto__"), "__proto__")
  assert.equal(translate("de", null), "")
  assert.equal(translate("en", undefined), "")
})

test("interpolation supports reordered values without evaluating their content", () => {
  assert.equal(
    translate("de", "Continue with {name}", { name: "Company SSO" }),
    "Mit Company SSO fortfahren"
  )
  assert.equal(
    translate("en", "Continue with {name}", { name: "Company SSO" }),
    "Continue with Company SSO"
  )
  assert.equal(translate("de", "Continue with {name}"), "Mit {name} fortfahren")
  assert.equal(
    translate("de", "Continue with {name}", { name: "{other}" }),
    "Mit {other} fortfahren"
  )
  assert.equal(translate("en", "{count} items", { count: 0 }), "0 items")
})

test("every translation preserves its interpolation placeholders", () => {
  const placeholders = (value: string) =>
    [...value.matchAll(/\{(\w+)\}/g)].map((match) => match[1]).sort()
  for (const [source, translated] of Object.entries(de)) {
    assert.ok(translated.trim(), `Empty translation: ${source}`)
    assert.deepEqual(placeholders(translated), placeholders(source), source)
  }
})

test("static UI definitions translate without mutating machine identifiers", () => {
  const definitions = [
    {
      id: "Sources",
      value: "Private",
      label: "Sources",
      description: "New chat",
      icon: () => null,
    },
  ]
  const translated = translateMessages("de", definitions)
  assert.equal(translated[0].id, "Sources")
  assert.equal(translated[0].value, "Private")
  assert.equal(translated[0].label, "Quellen")
  assert.equal(translated[0].description, "Neuer Chat")
  assert.equal(translated[0].icon, definitions[0].icon)
  assert.equal(definitions[0].label, "Sources")
})

test("option keys stay identifiers even when they match a translated word", () => {
  // "stream" is also a German message ("Stream"); a translated key broke the livestream source.
  const [option] = translateMessages("de", [
    { key: "stream", label: "Livestream link" },
  ])
  assert.equal(option.key, "stream")
  assert.equal(option.label, "Livestream-Link")
})

test("server-written stream alerts are translated, including ones with values", async () => {
  const { translateStreamAlert } = await import("../lib/transcription.ts")
  const tDe = (message: string, values?: Record<string, string | number>) =>
    translate("de", message, values)
  assert.equal(
    translateStreamAlert(
      tDe,
      "Schedule updated from the Bundestag plan: 110. Sitzung des Deutschen Bundestages starts 24.11. 10:00 (Berlin time)."
    ),
    "Zeitplan aus dem Bundestagsplan aktualisiert: 110. Sitzung des Deutschen Bundestages beginnt 24.11. 10:00 (Berliner Zeit)."
  )
  assert.equal(
    translateStreamAlert(
      tDe,
      "Capture ended automatically: no speech was heard for 30 minutes."
    ),
    "Die Aufnahme wurde automatisch beendet: 30 Minuten lang war keine Sprache zu hören."
  )
  assert.match(
    translateStreamAlert(
      tDe,
      "This session is no longer listed in the Bundestag plan. It may have been cancelled or renamed; check the schedule."
    ),
    /Bundestagsplan/
  )
  assert.match(
    translateStreamAlert(
      tDe,
      "The stream was unstable during this capture. The transcript can have gaps or repetitions."
    ),
    /instabil/
  )
  assert.equal(
    translateStreamAlert(tDe, "Something unknown"),
    "Something unknown"
  )
})
