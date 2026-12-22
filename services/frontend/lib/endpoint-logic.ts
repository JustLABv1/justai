import type { Endpoint, EndpointKind } from "@/lib/types"

export type EndpointForm = {
  name: string
  endpointKind: EndpointKind
  providerType: string
  scopeType: string
  scopeId: string
  baseUrl: string
  apiPath: string
  apiVersion: string
  chatModel: string
  visionModel: string
  embeddingModel: string
  imageModel: string
  transcriptionModel: string
  diarizationModel: string
  speechModel: string
  timeoutSeconds: number
  maxOutputTokens: number
  temperature: number
  realtimeTranscription: boolean
  chunkedTranscription: boolean
  diarization: boolean
  useForChat: boolean
  toolCalling: boolean
  vision: boolean
  credential: string
  enabled: boolean
  isDefault: boolean
}

export type DiscoveredChatModel = {
  id: string
  name?: string
  ownedBy?: string
  contextWindow?: number
  maxOutputTokens?: number
  inputCostPerToken?: number
  outputCostPerToken?: number
  upstreamModel?: string
  supportsVision?: boolean
  supportsTools?: boolean
  supportsReasoning?: boolean
  supportsPromptCaching?: boolean
}

/** How long the model thinks before it answers; "auto" leaves it to the model. */
export type ReasoningEffort = "auto" | "low" | "high"

/**
 * Whether the thinking time can be chosen. Gateways often do not know which of
 * their models can think, so it is offered for all of them; the server drops
 * the setting when a model refuses it.
 */
export function supportsReasoningEffort(providerType: string | undefined) {
  return !!providerType && !["anthropic", "gemini"].includes(providerType)
}

export type SupportedProvider = {
  id: string
  name?: string
  kind?: string
  examples?: string[]
  capabilities: string[]
  endpointKinds?: EndpointKind[]
}

export type ProviderDetails = {
  label: string
  description: string
  baseUrl: string
  capabilities: string[]
  endpointKinds: EndpointKind[]
  /** A hosted API at a fixed address: the base URL is an advanced override. */
  hosted?: boolean
  /** Where people create an API key for this provider. */
  apiKeyUrl?: string
  keyPlaceholder?: string
}

export const defaults: EndpointForm = {
  name: "My endpoint",
  endpointKind: "llm",
  providerType: "openai-compatible",
  scopeType: "organization",
  scopeId: "",
  baseUrl: "http://localhost:4000/v1",
  apiPath: "",
  apiVersion: "",
  chatModel: "",
  visionModel: "",
  embeddingModel: "",
  imageModel: "gpt-image-1",
  transcriptionModel: "",
  diarizationModel: "",
  speechModel: "",
  timeoutSeconds: 120,
  maxOutputTokens: 2048,
  temperature: 0.2,
  realtimeTranscription: false,
  chunkedTranscription: false,
  diarization: false,
  useForChat: true,
  toolCalling: false,
  vision: false,
  credential: "",
  enabled: true,
  isDefault: false,
}

// Diarizing a complete video can take far longer than a regular model request.
// Keep the conservative default, while never replacing a timeout an admin has
// deliberately chosen when switching the endpoint to Pyannote.
export const pyannoteTimeoutDefaultSeconds = 30 * 60

export function timeoutForProvider(
  providerType: string,
  currentTimeoutSeconds: number
) {
  if (
    providerType === "pyannote" &&
    currentTimeoutSeconds === defaults.timeoutSeconds
  ) {
    return pyannoteTimeoutDefaultSeconds
  }
  return currentTimeoutSeconds
}

export const providerDetails: Record<string, ProviderDetails> = {
  openai: {
    label: "OpenAI",
    description:
      "GPT models, images, transcription and speech through the OpenAI API.",
    baseUrl: "https://api.openai.com/v1",
    capabilities: [
      "chat",
      "vision",
      "image-generation",
      "embeddings",
      "transcription",
      "realtime-transcription",
      "diarization",
      "tool-calling",
      "tts",
    ],
    endpointKinds: ["llm", "diarization"],
    hosted: true,
    apiKeyUrl: "https://platform.openai.com/api-keys",
    keyPlaceholder: "sk-…",
  },
  gemini: {
    label: "Google Gemini",
    description: "Gemini models through the Google AI API.",
    baseUrl: "https://generativelanguage.googleapis.com",
    hosted: true,
    apiKeyUrl: "https://aistudio.google.com/apikey",
    keyPlaceholder: "AIza…",
    capabilities: [
      "chat",
      "vision",
      "embeddings",
      "transcription",
      "realtime-transcription",
      "diarization",
    ],
    endpointKinds: ["llm", "diarization"],
  },
  anthropic: {
    label: "Anthropic",
    description: "Claude models through the Anthropic API.",
    baseUrl: "https://api.anthropic.com",
    hosted: true,
    apiKeyUrl: "https://console.anthropic.com/settings/keys",
    keyPlaceholder: "sk-ant-…",
    capabilities: ["chat", "vision"],
    endpointKinds: ["llm"],
  },
  ollama: {
    label: "Ollama",
    description: "Models running locally in Ollama, including embeddings.",
    baseUrl: "http://localhost:11434",
    capabilities: ["chat", "vision", "embeddings"],
    endpointKinds: ["llm"],
  },
  "openai-compatible": {
    label: "OpenAI-compatible",
    description: "LiteLLM, vLLM, LM Studio, OpenRouter, or another gateway.",
    baseUrl: "http://localhost:4000/v1",
    capabilities: [
      "chat",
      "vision",
      "image-generation",
      "embeddings",
      "transcription",
      "realtime-transcription",
      "chunked-transcription",
      "diarization",
      "tool-calling",
      "tts",
    ],
    endpointKinds: ["llm", "diarization"],
  },
  pyannote: {
    label: "Pyannote (self-hosted)",
    description: "A dedicated pyannote.audio speaker-diarization service.",
    baseUrl: "http://localhost:8000",
    capabilities: ["diarization"],
    endpointKinds: ["diarization"],
  },
  chatgpt: {
    label: "ChatGPT plan",
    description:
      "Your own ChatGPT plan instead of an API key: chat, images and tools, only for you.",
    baseUrl: "https://api.openai.com/v1",
    capabilities: ["chat", "vision", "tool-calling"],
    endpointKinds: ["llm"],
  },
  mock: {
    label: "JustAI demo",
    description: "A local response stream for exploring the UI.",
    baseUrl: "http://mock.local",
    capabilities: ["chat"],
    endpointKinds: ["llm"],
  },
}

/** The order providers are offered in: hosted services, then self-hosted ones. */
export const providerOrder = [
  "openai",
  "anthropic",
  "gemini",
  "chatgpt",
  "ollama",
  "openai-compatible",
  "pyannote",
  "mock",
]

export function sortProviders(providers: SupportedProvider[]) {
  const rank = (id: string) => {
    const index = providerOrder.indexOf(id)
    return index === -1 ? providerOrder.length : index
  }
  return [...providers].sort((left, right) => rank(left.id) - rank(right.id))
}

const capabilityHighlights: [string[], string][] = [
  [["chat"], "Chat"],
  [["vision"], "Images"],
  [["tool-calling"], "Tools"],
  [["embeddings"], "Embeddings"],
  [
    ["transcription", "realtime-transcription", "chunked-transcription"],
    "Transcription",
  ],
  [["tts"], "Speech"],
  [["diarization"], "Speakers"],
]

/** Short labels for what a provider can do, for provider cards. */
export function providerHighlights(capabilities: string[], limit = 4) {
  const labels = capabilityHighlights
    .filter(([ids]) => ids.some((id) => capabilities.includes(id)))
    .map(([, label]) => label)
  return labels.length > limit
    ? [...labels.slice(0, limit), `+${labels.length - limit}`]
    : labels
}

// The ChatGPT plan is opt-in, so it is offered only when the server lists it.
export const fallbackSupportedProviders: SupportedProvider[] = Object.entries(
  providerDetails
)
  .filter(([id]) => id !== "chatgpt")
  .map(([id, details]) => ({
    id,
    name: details.label,
    capabilities: details.capabilities,
    endpointKinds: details.endpointKinds,
  }))

export function isWhisperGateway(providerType: string, model: string) {
  return providerType === "openai-compatible" && /whisper/i.test(model)
}

export function endpointKindFor(endpoint: Endpoint): EndpointKind {
  if (
    endpoint.endpointKind === "diarization" ||
    endpoint.endpointKind === "llm"
  ) {
    return endpoint.endpointKind
  }
  return endpoint.capabilities.chat ? "llm" : "diarization"
}

export function providerSupports(
  providers: SupportedProvider[],
  providerId: string,
  capability: string
) {
  const provider = providers.find((item) => item.id === providerId)
  if (provider) return provider.capabilities.includes(capability)
  return providerDetails[providerId]?.capabilities.includes(capability) ?? false
}

export function providerSupportsKind(
  providers: SupportedProvider[],
  providerId: string,
  endpointKind: EndpointKind
) {
  const provider = providers.find((item) => item.id === providerId)
  const kinds =
    provider?.endpointKinds ?? providerDetails[providerId]?.endpointKinds
  if (kinds?.length) return kinds.includes(endpointKind)
  return (
    endpointKind === "llm" ||
    providerSupports(providers, providerId, "diarization")
  )
}

export function providersForKind(
  providers: SupportedProvider[],
  endpointKind: EndpointKind
) {
  return providers.filter((provider) =>
    providerSupportsKind(providers, provider.id, endpointKind)
  )
}

export function buildEndpointCapabilities(
  form: EndpointForm,
  supports: (provider: string, capability: string) => boolean
) {
  const chat = form.endpointKind === "llm" || form.useForChat
  const hasRealtimeTranscription =
    supports(form.providerType, "realtime-transcription") &&
    form.realtimeTranscription &&
    Boolean(form.transcriptionModel.trim())
  const hasChunkedTranscription =
    supports(form.providerType, "chunked-transcription") &&
    form.chunkedTranscription &&
    Boolean(form.transcriptionModel.trim())
  const hasTranscription =
    supports(form.providerType, "transcription") &&
    Boolean(form.transcriptionModel.trim()) &&
    (hasRealtimeTranscription || hasChunkedTranscription)

  return {
    chat,
    embeddings:
      supports(form.providerType, "embeddings") &&
      Boolean(form.embeddingModel.trim()),
    "image-generation":
      supports(form.providerType, "image-generation") &&
      Boolean(form.imageModel.trim()),
    transcription: hasTranscription,
    "realtime-transcription": hasRealtimeTranscription,
    "chunked-transcription": hasChunkedTranscription,
    diarization:
      form.endpointKind === "diarization" ||
      (supports(form.providerType, "diarization") &&
        form.diarization &&
        Boolean(form.diarizationModel.trim())),
    "tool-calling":
      supports(form.providerType, "tool-calling") && form.toolCalling,
    vision: supports(form.providerType, "vision") && form.vision,
    tts: supports(form.providerType, "tts") && Boolean(form.speechModel.trim()),
  }
}
