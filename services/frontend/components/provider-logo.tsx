"use client"

import { HugeiconsIcon } from "@hugeicons/react"
import {
  AiMagicIcon,
  ApiGatewayIcon,
  ChatGptIcon,
  ClaudeIcon,
  GoogleGeminiIcon,
  ServerStack01Icon,
  UserGroup03Icon,
} from "@hugeicons/core-free-icons"

import { cn } from "@/lib/utils"

type IconData = React.ComponentProps<typeof HugeiconsIcon>["icon"]

/**
 * The mark of each provider type. Brand marks identify the hosted services;
 * self-hosted and generic providers use a neutral symbol of what they are.
 */
const providerMarks: Record<string, { icon: IconData; className: string }> = {
  openai: { icon: ChatGptIcon, className: "text-foreground" },
  chatgpt: { icon: ChatGptIcon, className: "text-[#10a37f]" },
  anthropic: { icon: ClaudeIcon, className: "text-[#d97757]" },
  gemini: {
    icon: GoogleGeminiIcon,
    className: "text-[#3c7bf4] dark:text-[#7aa7ff]",
  },
  ollama: { icon: ServerStack01Icon, className: "text-foreground" },
  "openai-compatible": { icon: ApiGatewayIcon, className: "text-primary" },
  pyannote: {
    icon: UserGroup03Icon,
    className: "text-violet-600 dark:text-violet-400",
  },
  mock: { icon: AiMagicIcon, className: "text-muted-foreground" },
}

export function ProviderLogo({
  provider,
  className,
  strokeWidth = 1.6,
}: {
  provider: string
  className?: string
  strokeWidth?: number
}) {
  const mark = providerMarks[provider] ?? providerMarks["openai-compatible"]
  return (
    <HugeiconsIcon
      aria-hidden="true"
      icon={mark.icon}
      strokeWidth={strokeWidth}
      className={cn("size-5 shrink-0", mark.className, className)}
    />
  )
}
