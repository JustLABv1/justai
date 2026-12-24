import type { DiscoveredChatModel } from "./endpoint-logic"

type ModelLimits = Pick<
  DiscoveredChatModel,
  "maxOutputTokens" | "contextWindow"
>

const RECOMMENDED = 8192
const CHOICES = [2048, RECOMMENDED, 16384, 32768]
/** Below this, longer answers and models that think first run out of room. */
const TIGHT = 4096

export type OutputTokenWarning = "over-limit" | "over-context" | "tight"

export type OutputTokenAdvice = {
  /** The most the model can write at once, when the provider says so. */
  limit?: number
  /** Set instead when question and answer share this many tokens. */
  context?: number
  recommended: number
  choices: number[]
  warning?: OutputTokenWarning
  /** Roughly how many words fit, rounded so it does not look exact. */
  words: number
}

/** What to suggest for "max output tokens", from what is known of the model. */
export function outputTokenAdvice(
  value: number,
  model?: ModelLimits
): OutputTokenAdvice {
  const window = model?.contextWindow || undefined
  const reported = model?.maxOutputTokens || undefined
  // Gateways often repeat the context window as the output limit. The answer
  // then shares it with the question, so at most half of it is suggested.
  const shared = window !== undefined && (!reported || reported >= window)
  const limit = shared ? undefined : reported
  const context = shared ? window : undefined
  const ceiling = limit ?? (context ? Math.floor(context / 2) : Infinity)
  const recommended = Math.min(RECOMMENDED, ceiling)
  const choices = CHOICES.filter((choice) => choice <= ceiling)
  if (!choices.includes(recommended)) choices.push(recommended)

  let warning: OutputTokenWarning | undefined
  if (limit && value > limit) warning = "over-limit"
  else if (context && value >= context) warning = "over-context"
  else if (value < Math.min(TIGHT, ceiling)) warning = "tight"

  return {
    limit,
    context,
    recommended,
    choices,
    warning,
    words: roughWords(value),
  }
}

/** The value a new endpoint starts with, or undefined without known limits. */
export function suggestedOutputTokens(model?: ModelLimits) {
  return model?.maxOutputTokens || model?.contextWindow
    ? outputTokenAdvice(RECOMMENDED, model).recommended
    : undefined
}

function roughWords(tokens: number) {
  if (!Number.isFinite(tokens) || tokens < 1) return 0
  // English needs about 1.3 tokens a word and German closer to 2.
  const words = tokens * 0.6
  const step = 10 ** Math.max(0, Math.floor(Math.log10(words)) - 1)
  return Math.round(words / step) * step
}
