import type { ViewId } from "./types"
import { normalizeHelpText } from "./help-search.ts"

/**
 * The tours Justy gives through the interface. He only points at controls:
 * the person clicks and types, a tour never triggers anything itself.
 * Texts are English translation keys (see lib/i18n/de.ts).
 */
export type TourStep = {
  /** The `data-justy` value of the control this step is about. */
  target: string
  text: string
  /** `click` waits for a click on the control, `next` for the button in the bubble. */
  advance: "click" | "next"
}

export type JustyTour = {
  id: string
  title: string
  path: string
  /** The areas the tour belongs to, where it is suggested first. */
  views: ViewId[]
  /** Not offered while the platform has this feature switched off. */
  feature: string
  /** Offered only while this optional module is on. */
  module?: "bundestag" | "speakerLibrary"
  /** Says what is needed when the next control is not on screen. */
  missing?: string
  /** The help article that covers the same task. */
  article: string
  /** Beginnings of words, in both languages, that a question about it contains. */
  keywords: string[]
  steps: TourStep[]
}

export const justyTours: JustyTour[] = [
  {
    id: "provider",
    title: "Connect an AI provider",
    path: "/workspace-settings?tab=endpoints",
    views: ["settings"],
    feature: "endpoints",
    article: "owner/models-and-tools",
    keywords: [
      "anbieter",
      "provider",
      "endpoint",
      "endpunkt",
      "schlussel",
      "modell",
      "model",
      "openai",
      "ollama",
      "apikey",
    ],
    steps: [
      {
        target: "provider-add",
        text: "AI models live here. Click “Add endpoint” to connect a new one.",
        advance: "click",
      },
      {
        target: "provider-choice",
        text: "Choose what you are connecting and which provider it comes from.",
        advance: "next",
      },
      {
        target: "provider-continue-provider",
        text: "Got your provider? Then continue to the connection.",
        advance: "click",
      },
      {
        target: "provider-connection",
        text: "Give the connection a name and enter the access details. Keys are stored encrypted.",
        advance: "next",
      },
      {
        target: "provider-continue-connection",
        text: "When you continue, JustAI checks whether the provider can be reached.",
        advance: "click",
      },
      {
        target: "provider-save",
        text: "Pick the models above, then save. After that the endpoint is ready for chats.",
        advance: "click",
      },
    ],
  },
  {
    id: "agent",
    title: "Create your first agent",
    path: "/agents?tab=agents",
    views: ["agents"],
    feature: "agents",
    article: "user/agents",
    keywords: ["agent"],
    steps: [
      {
        target: "agent-new",
        text: "This is where your agents live. Click here to create a new one.",
        advance: "click",
      },
      {
        target: "agent-name",
        text: "Give your agent a name that tells you what it is for.",
        advance: "next",
      },
      {
        target: "agent-model",
        text: "Choose the model it works with. The workspace default is a good start.",
        advance: "next",
      },
      {
        target: "agent-instructions",
        text: "Most important: describe its task, its tone and what it must not do.",
        advance: "next",
      },
      {
        target: "agent-save",
        text: "With a name and instructions filled in, you can create your agent here.",
        advance: "click",
      },
    ],
  },
  {
    id: "live",
    title: "Set up a live transcription",
    path: "/live-transcription",
    views: ["transcription"],
    feature: "transcription",
    article: "user/live-transcription",
    keywords: [
      "live",
      "transkription",
      "transkrib",
      "transcription",
      "transcrib",
      "aufnahme",
      "recording",
      "meeting",
      "besprechung",
      "mitschnitt",
      "mikrofon",
      "microphone",
    ],
    steps: [
      {
        target: "live-new",
        text: "Every recording starts here. Click “New live session”.",
        advance: "click",
      },
      {
        target: "live-source",
        text: "What should I listen to? For a conversation in the room, choose the microphone.",
        advance: "next",
      },
      {
        target: "live-continue-source",
        text: "Continue to set up the source.",
        advance: "click",
      },
      {
        target: "live-setup",
        text: "Check the settings of your source. Nothing is recorded yet.",
        advance: "next",
      },
      {
        target: "live-continue-setup",
        text: "All set? Then continue.",
        advance: "click",
      },
      {
        target: "live-continue-when",
        text: "Choose when to record the stream, then continue.",
        advance: "click",
      },
      {
        target: "live-start",
        text: "The recording only begins when you click here. The button stays locked while no transcription endpoint is available.",
        advance: "click",
      },
    ],
  },
  {
    id: "video",
    title: "Transcribe a video",
    path: "/video-transcription",
    views: ["video-transcription"],
    feature: "transcription",
    article: "user/video-transcription",
    keywords: [
      "video",
      "audio",
      "aufnahme",
      "recording",
      "transkription",
      "transkrib",
      "transcription",
      "transcrib",
    ],
    steps: [
      {
        target: "video-new",
        text: "Your recordings live here. Click “Add recording” to upload a new one.",
        advance: "click",
      },
      {
        target: "video-file",
        text: "Choose your video, or drop it right here.",
        advance: "next",
      },
      {
        target: "video-options",
        text: "JustAI can separate speakers and recognize their names. The defaults work for most recordings.",
        advance: "next",
      },
      {
        target: "video-start",
        text: "With a video chosen, the upload starts here. The button stays locked while no transcription endpoint is available.",
        advance: "click",
      },
    ],
  },
  {
    id: "transcript",
    title: "Get more out of a transcript",
    path: "/video-transcription",
    views: ["video-transcription", "transcription"],
    feature: "transcription",
    missing:
      "This tour needs a finished transcript. Transcribe a recording first, or choose another one from the list.",
    article: "user/transcripts",
    keywords: [
      "transkript",
      "transcript",
      "zusammenfass",
      "summar",
      "export",
      "herunterlad",
      "runterlad",
      "download",
      "auswert",
      "sprecher",
      "speaker",
      "umbenenn",
      "rename",
    ],
    steps: [
      {
        target: "transcript-open",
        text: "Open a finished transcript.",
        advance: "click",
      },
      {
        target: "transcript-speakers-tab",
        text: "Who said what? Open the speakers here.",
        advance: "click",
      },
      {
        target: "transcript-speakers",
        text: "Check the speakers and give them their real names. The names then appear everywhere in the transcript.",
        advance: "next",
      },
      {
        target: "transcript-summary-tab",
        text: "Now open the summary.",
        advance: "click",
      },
      {
        target: "transcript-summary",
        text: "Create a summary here or adjust the one you have. You choose what goes into it.",
        advance: "next",
      },
      {
        target: "transcript-download",
        text: "And this is where you download the transcript, with the summary if you like.",
        advance: "next",
      },
    ],
  },
  {
    id: "bundestag",
    title: "Record a Bundestag sitting",
    path: "/bundestag",
    views: ["bundestag"],
    feature: "transcription",
    module: "bundestag",
    article: "user/bundestag",
    keywords: [
      "bundestag",
      "sitzung",
      "sitting",
      "plenar",
      "debatte",
      "debate",
    ],
    steps: [
      {
        target: "bundestag-record",
        text: "JustAI can follow a sitting on its own. Click “Record a sitting”.",
        advance: "click",
      },
      {
        target: "live-source",
        text: "Choose the livestream as the source for a sitting.",
        advance: "next",
      },
      {
        target: "live-continue-source",
        text: "Continue to choose the stream.",
        advance: "click",
      },
      {
        target: "live-setup",
        text: "Pick the Bundestag stream or paste its link. JustAI checks it right away.",
        advance: "next",
      },
      {
        target: "live-continue-setup",
        text: "Stream ready? Then continue.",
        advance: "click",
      },
      {
        target: "live-when",
        text: "Choose the Bundestag sitting. You can record all of it or tick only the topics you care about.",
        advance: "next",
      },
      {
        target: "live-continue-when",
        text: "Continue to the last options.",
        advance: "click",
      },
      {
        target: "live-start",
        text: "Create the session here. JustAI records on the server, so you can close the browser.",
        advance: "click",
      },
    ],
  },
  {
    id: "subscription",
    title: "Subscribe to Bundestag topics",
    path: "/bundestag",
    views: ["bundestag"],
    feature: "transcription",
    module: "bundestag",
    missing:
      "A subscription starts from a sitting that you recorded from the livestream. Record one first, or open another one.",
    article: "user/bundestag",
    keywords: [
      "abo",
      "abos",
      "abonn",
      "subscri",
      "themen",
      "topics",
      "stichw",
      "keyword",
    ],
    steps: [
      {
        target: "sitting-open",
        text: "A subscription takes its stream and settings from a sitting. Open one you recorded from the livestream.",
        advance: "click",
      },
      {
        target: "transcript-topics-tab",
        text: "Open the topics of the sitting.",
        advance: "click",
      },
      {
        target: "subscription-open",
        text: "Here JustAI can record matching topics of coming sittings for you.",
        advance: "click",
      },
      {
        target: "subscription-keywords",
        text: "Enter your keywords, separated by commas. Below you see which coming topics match.",
        advance: "next",
      },
      {
        target: "subscription-save",
        text: "Subscribe here. JustAI then plans the matching recordings on its own.",
        advance: "click",
      },
    ],
  },
  {
    id: "speakers",
    title: "Add a speaker",
    path: "/speaker-library",
    views: ["speaker-library"],
    feature: "transcription",
    module: "speakerLibrary",
    missing:
      "I can't find this here. You may not be allowed to edit this library. Your workspace admins can change that.",
    article: "user/transcripts",
    keywords: ["sprecher", "speaker", "stimm", "voice", "horprobe"],
    steps: [
      {
        target: "speaker-new",
        text: "The library recognizes voices in later recordings. Click “New speaker”.",
        advance: "click",
      },
      {
        target: "speaker-name",
        text: "Enter the name that should appear in transcripts. The other details are optional.",
        advance: "next",
      },
      {
        target: "speaker-save",
        text: "Save the profile. The voice sample comes next.",
        advance: "click",
      },
      {
        target: "speaker-open",
        text: "Open the profile that should get a voice sample.",
        advance: "click",
      },
      {
        target: "speaker-sample",
        text: "Upload or record a clear sample with only this voice. Please ask the person for consent first.",
        advance: "next",
      },
    ],
  },
]

export function availableTours(
  disabledFeatures: Record<string, unknown>,
  modules: Partial<Record<string, boolean>> = {}
) {
  return justyTours.filter(
    (tour) =>
      !disabledFeatures[tour.feature] &&
      (!tour.module || modules[tour.module] === true)
  )
}

function scoreTours(tours: JustyTour[], query: string) {
  const words = normalizeHelpText(query)
    .replace(/\bapi[ -]?key/g, "apikey")
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
  // German splits its verbs: "fasse … zusammen" means "zusammenfasse".
  const last = words.at(-1) ?? ""
  if (/^(zusammen|herunter|runter|um)$/.test(last))
    words.push(...words.slice(0, -1).map((word) => last + word))
  const scores = new Map<JustyTour, number>()
  for (const word of new Set(words)) {
    const hits = tours.filter((tour) =>
      tour.keywords.some(
        (keyword) =>
          word === keyword || (keyword.length > 3 && word.startsWith(keyword))
      )
    )
    for (const tour of hits)
      scores.set(tour, (scores.get(tour) ?? 0) + 1 / hits.length)
  }
  return tours
    .map((tour) => ({ tour, score: scores.get(tour) ?? 0 }))
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score)
}

/**
 * Tours a question is about, best first. Any matching word counts, so whole
 * sentences work. A word several tours share says less than one of its own:
 * "Bundestag transcription" is about the Bundestag. Short keywords match whole
 * words only: "abo" is not "about".
 */
export function searchTours(tours: JustyTour[], query: string) {
  return scoreTours(tours, query).map(({ tour }) => tour)
}

const asksHow =
  /\b(wie|wo|womit)\b.*\b(ich|man|wir)\b|\b(kann|konnen) (ich|man|wir)\b|\bzeig\w* mir\b|\bhow (do|can|to|would|should)\b|\bwhere (do|can)\b|\bcan (i|we)\b|\bshow me how\b/
const doesSomething =
  /\b(start|erstell|anleg|leg|einricht|richt|trag|bind|bau|bekomm|aufnehm|aufnahm|nehm|aufzeichn|zeichn|mitschn|hinzuf|fug|verbind|hochlad|lad|transkri|transcri|abonn|speicher|export|zusammenfass|fass|herunterlad|runterlad|download|auswert|umbenenn|benenn|konfigur|nutz|benutz|verwend|creat|mak|build|set|record|captur|add|connect|upload|subscri|sav|summar|renam|configur|us(e|ing)\b)/

/** Questions about other software, not about JustAI. */
const elsewhere =
  /\b(python|java|javascript|typescript|django|react|rust|golang|php|sql|html|css|code|excel|word|powerpoint|photoshop|youtube|ffmpeg)\b/

/**
 * Tours Justy offers after a chat answer: only for questions on how to do
 * something, not for ones about a topic ("How did the Bundestag vote?").
 */
export function toursForQuestion(tours: JustyTour[], question: string) {
  const text = normalizeHelpText(question).replace(/\s+/g, " ")
  // Long messages carry pasted material, not a question about JustAI.
  if (
    text.length > 300 ||
    elsewhere.test(text) ||
    !asksHow.test(text) ||
    !doesSomething.test(text)
  )
    return []
  const found = scoreTours(tours, text)
  return found
    .filter(({ score }) => score === found[0].score)
    .slice(0, 2)
    .map(({ tour }) => tour)
}

/**
 * Where a tour stands given which steps' controls are on screen. People skip
 * ahead, go back or close a dialog, so the screen decides: stay while the
 * current control is there, else take the next one, else the closest earlier.
 */
export function resolveTourStep(current: number, visible: boolean[]) {
  if (visible[current]) return current
  const later = visible.findIndex((shown, index) => shown && index > current)
  if (later >= 0) return later
  for (let index = Math.min(current, visible.length) - 1; index >= 0; index--)
    if (visible[index]) return index
  return null
}

type Box = { left: number; top: number; width: number; height: number }
type Size = { width: number; height: number }
const gap = 16
const margin = 12

/**
 * Where the bubble goes: beside the dialog that holds the control, so it covers
 * neither the form nor its menus, else next to the control, else at the
 * opposite edge of the screen.
 */
export function placeTourBubble(
  target: Box,
  bubble: Size,
  screen: Size,
  dialog?: Box
) {
  const clamp = (value: number, size: number, limit: number) =>
    Math.max(margin, Math.min(value, limit - size - margin))
  const alignedX = clamp(
    target.left + target.width / 2 - bubble.width / 2,
    bubble.width,
    screen.width
  )
  const alignedY = clamp(
    target.top + target.height / 2 - bubble.height / 2,
    bubble.height,
    screen.height
  )
  const beside = (box: Box) => {
    const right = box.left + box.width + gap
    if (right + bubble.width + margin <= screen.width)
      return { x: right, y: alignedY }
    const left = box.left - gap - bubble.width
    if (left >= margin) return { x: left, y: alignedY }
  }
  const outside = dialog && beside(dialog)
  if (outside) return outside
  const below = target.top + target.height + gap
  if (below + bubble.height + margin <= screen.height)
    return { x: alignedX, y: below }
  const side = beside(target)
  if (side) return side
  const above = target.top - gap - bubble.height
  if (above >= margin) return { x: alignedX, y: above }
  const upperHalf = target.top + target.height / 2 < screen.height / 2
  return {
    x: alignedX,
    y: upperHalf
      ? Math.max(margin, screen.height - bubble.height - margin)
      : margin,
  }
}
