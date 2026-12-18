import type { TranscriptionSpeaker } from "@/lib/types"

const ROLE = /präsident|minister|kanzler|staatssekretär|president|chancellor/i

/**
 * "Bodo Ramelow (Vizepräsident)" → name and role, "Felix Döring (SPD)" → name
 * and party. The backend matches names the same way.
 */
export function splitSpeakerName(value: string) {
  const match = /^(.*?)\s*\(([^()]*)\)\s*$/.exec(value.trim())
  if (!match || !match[1]) return { name: value.trim(), role: "", party: "" }
  const extra = match[2].trim()
  return ROLE.test(extra)
    ? { name: match[1], role: extra, party: "" }
    : { name: match[1], role: "", party: extra }
}

/**
 * Whether the recognized voice agrees with the speaker's name, which may come
 * from the protocol, a video caption, an announcement or a person: they agree
 * when both point to the same library profile, or to the same name while the
 * speaker has no profile.
 */
export function voiceCheck(
  speaker: TranscriptionSpeaker
): "agrees" | "conflict" | undefined {
  if (!speaker.voice || !speaker.displayName?.trim()) return undefined
  const same = speaker.profile
    ? speaker.profile.id === speaker.voice.profileId
    : sameSpeakerName(speaker.voice.name, speaker.displayName)
  return same ? "agrees" : "conflict"
}

/** Names compared the way the backend does: without "(Party)", any case. */
export function sameSpeakerName(a: string, b: string) {
  const key = (value: string) => splitSpeakerName(value).name.toLowerCase()
  return key(a) !== "" && key(a) === key(b)
}

/**
 * The names the sources gave. A suggestion made before sources were recorded
 * counts as one, so a named speaker shows it next to the others.
 */
export function speakerSources(speaker: TranscriptionSpeaker) {
  const sources = speaker.sources ?? []
  const name = speaker.suggestedName?.trim()
  if (!name) return sources
  const evidence = speaker.suggestionEvidence
  const source = captionEvidenceText(evidence) ? "caption" : "announcement"
  if (sources.some((s) => s.source === source)) return sources
  return [
    ...sources,
    {
      source,
      name,
      confidence: speaker.suggestionConfidence,
      evidence,
    } as const,
  ]
}

/** Whether a speaker without a name has one waiting for a person. */
export function nameSuggested(speaker: TranscriptionSpeaker) {
  return (
    !speaker.displayName?.trim() &&
    Boolean(
      speaker.suggestedName?.trim() || (speaker.voiceHint && speaker.voice)
    )
  )
}

/** Reads the evidence the server stores for a name from a picture. */
export function captionEvidenceText(evidence?: string) {
  const match = evidence?.match(
    /^Video caption at ([\d:]+): ([\s\S]*) \(\d+ matching images, \d+ speech turns\)$/
  )
  return match ? { time: match[1], caption: match[2] } : undefined
}

/**
 * How the speaker's name stands against every source: the recognized voice
 * and the names from the protocol, captions and announcements. "agrees" needs
 * two signals that agree with the name, "conflict" one that does not while
 * neither a person nor the protocol settled the name.
 */
export function nameCheck(
  speaker: TranscriptionSpeaker
): "agrees" | "conflict" | undefined {
  const name = speaker.displayName?.trim()
  if (!name) return undefined
  const voice = voiceCheck(speaker)
  const sources = speakerSources(speaker)
  if (
    voice === "conflict" ||
    sources.some((s) => !sameSpeakerName(s.name, name))
  )
    // A person's decision and the plenary protocol settle it.
    return speaker.nameSource === "manual" ||
      sources.some(
        (s) => s.source === "protocol" && sameSpeakerName(s.name, name)
      )
      ? undefined
      : "conflict"
  return sources.length + (voice === "agrees" ? 1 : 0) >= 2
    ? "agrees"
    : undefined
}

export type NameSourceKey =
  "person" | "protocol" | "voice" | "transcript" | "picture"

export type NameSourceState =
  /** Led to the speaker's name. */
  | "match"
  /** Gave a different name. */
  | "mismatch"
  /** Gave a name, but the speaker has none yet. */
  | "open"
  /** Gave nothing. */
  | "none"

export type NameSource = {
  key: NameSourceKey
  state: NameSourceState
  name?: string
  /** 0 to 1. */
  confidence?: number
  evidence?: string
}

export type NameFlow = {
  sources: NameSource[]
  /** Why the speaker has its name, or that it has none. */
  reason: "person" | "protocol" | "agree" | "single" | "unknown" | "open"
  matches: number
  mismatches: number
}

/**
 * Where a speaker's name comes from: every source with the name it gave and
 * whether that became the speaker's name. The plenary protocol is listed only
 * for a Bundestag sitting, the only recording that can have one.
 */
export function speakerNameFlow(
  speaker: TranscriptionSpeaker,
  sitting = false
): NameFlow {
  const name = speaker.displayName?.trim() ?? ""
  const given = new Map(speakerSources(speaker).map((s) => [s.source, s]))
  const judge = (
    key: NameSourceKey,
    value?: { name: string; confidence?: number; evidence?: string },
    same = sameSpeakerName(value?.name ?? "", name)
  ): NameSource => {
    if (!value) return { key, state: "none" }
    const state = !name ? "open" : same ? "match" : "mismatch"
    return { key, state, ...value }
  }
  const voice = speaker.voice
  const sources = [
    judge(
      "voice",
      voice && { name: voice.name, confidence: voice.score },
      voiceCheck(speaker) === "agrees"
    ),
    judge("transcript", given.get("announcement")),
    judge("picture", given.get("caption")),
  ]
  // A transcript made from the plenary protocol stores its names as fixed, like
  // names set by a person; the label still holds the protocol's name.
  const fromProtocol =
    speaker.nameSource === "manual" &&
    !speaker.sources?.length &&
    speaker.label === `Bundestag · ${name}`
  const protocol =
    given.get("protocol") ?? (fromProtocol ? { name } : undefined)
  if (protocol || sitting) sources.push(judge("protocol", protocol))
  if (name && speaker.nameSource === "manual" && !fromProtocol)
    sources.push({ key: "person", state: "match", name })

  const matching = sources.filter((s) => s.state === "match")
  const has = (key: NameSourceKey) => matching.some((s) => s.key === key)
  return {
    sources,
    reason: !name
      ? "open"
      : has("person")
        ? "person"
        : has("protocol")
          ? "protocol"
          : matching.length > 1
            ? "agree"
            : matching.length
              ? "single"
              : "unknown",
    matches: matching.length,
    mismatches: sources.filter((s) => s.state === "mismatch").length,
  }
}
