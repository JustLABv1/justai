"use client"

import { ExternalLink } from "lucide-react"

import { useTranslations } from "@/components/locale-provider"
import type { ChatGPTPlanStatus, ChatGPTPlanUsageTotal } from "@/lib/types"

const chatGPTUsageURL = "https://chatgpt.com/settings/usage"

/**
 * What JustAI used of a person's ChatGPT plan. OpenAI does not tell apps how
 * much of the plan is left, so this counts JustAI's own requests and shows
 * when OpenAI last stopped one because the usage limit was reached.
 */
export function ChatGPTPlanUsage({ plan }: { plan: ChatGPTPlanStatus }) {
  const { t, locale } = useTranslations()
  const compact = new Intl.NumberFormat(locale, {
    notation: "compact",
    maximumFractionDigits: 1,
  })
  const exact = new Intl.NumberFormat(locale)
  const periods: { label: string; total: ChatGPTPlanUsageTotal }[] = [
    { label: t("Today"), total: plan.today },
    { label: t("7 days"), total: plan.last7Days },
    { label: t("30 days"), total: plan.last30Days },
  ]

  return (
    <div className="flex flex-col gap-2">
      {plan.limitReachedAt && (
        <p className="rounded-lg border border-[color-mix(in_oklab,var(--destructive)_25%,var(--background))] bg-[color-mix(in_oklab,var(--destructive)_8%,var(--background))] px-2.5 py-2 text-xs text-pretty">
          <span className="font-medium">
            {t("Usage limit reached {time}.", {
              time: new Date(plan.limitReachedAt).toLocaleString(locale, {
                dateStyle: "short",
                timeStyle: "short",
              }),
            })}
          </span>{" "}
          <span className="text-muted-foreground">
            {t(
              "OpenAI does not say when it resets; the marker clears after the next request that goes through."
            )}
          </span>{" "}
          <a
            className="inline-flex items-center gap-1 underline underline-offset-2 hover:text-foreground"
            href={chatGPTUsageURL}
            target="_blank"
            rel="noopener noreferrer"
          >
            {t("Usage in ChatGPT")}
            <ExternalLink className="size-3" aria-hidden="true" />
          </a>
        </p>
      )}
      <div>
        <p className="mb-1.5 text-xs text-muted-foreground">
          {t("Tokens JustAI used of your plan")}
        </p>
        <dl className="grid grid-cols-3 gap-1.5">
          {periods.map(({ label, total }) => {
            const tokens = total.inputTokens + total.outputTokens
            return (
              <div
                key={label}
                className="min-w-0 rounded-lg bg-muted/60 px-2.5 py-1.5"
                title={t(
                  "{input} in ({cached} cached) · {output} out · {requests} requests",
                  {
                    input: exact.format(total.inputTokens),
                    cached: exact.format(total.cachedInputTokens ?? 0),
                    output: exact.format(total.outputTokens),
                    requests: exact.format(total.requests),
                  }
                )}
              >
                <dt className="truncate text-[11px] text-muted-foreground">
                  {label}
                </dt>
                <dd className="truncate text-sm font-medium tabular-nums">
                  {compact.format(tokens)}
                  <span className="ms-1 text-[11px] font-normal text-muted-foreground">
                    {t("{count} req.", {
                      count: compact.format(total.requests),
                    })}
                  </span>
                </dd>
              </div>
            )
          })}
        </dl>
      </div>
    </div>
  )
}
