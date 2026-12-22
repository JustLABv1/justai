"use client"

import { useTranslations } from "@/components/locale-provider"
import { Alert } from "@/components/panelui/alert"
import { Chip } from "@/components/panelui/chip"
import { Field } from "@/components/panelui/field"
import { Input } from "@/components/panelui/input"
import type { DiscoveredChatModel } from "@/lib/endpoint-logic"
import { outputTokenAdvice } from "@/lib/output-tokens"

/** "Max output tokens" with suggestions that fit the chosen model. */
export function OutputTokensField({
  value,
  onChange,
  model,
}: {
  value: number
  onChange: (value: number) => void
  /** What the provider says about the chosen chat model, if anything. */
  model?: DiscoveredChatModel
}) {
  const { t, locale } = useTranslations()
  const advice = outputTokenAdvice(value, model)
  const format = (count: number) => count.toLocaleString(locale)

  const warning =
    advice.warning === "over-limit"
      ? t(
          "This model writes at most {limit} tokens. The provider may refuse requests with a higher value.",
          { limit: format(advice.limit ?? 0) }
        )
      : advice.warning === "over-context"
        ? t(
            "This model has {context} tokens for question and answer together. The provider may refuse requests with this value.",
            { context: format(advice.context ?? 0) }
          )
        : advice.warning === "tight"
          ? t(
              "Long answers may stop midway. A model that thinks first can use up the limit before it answers."
            )
          : ""

  return (
    <Field>
      <Field.Label>{t("Max output tokens")}</Field.Label>
      <div className="flex flex-wrap items-center gap-2">
        <Input
          id="endpoint-max-tokens"
          className="w-32"
          type="number"
          min={1}
          step={1}
          value={value}
          onChange={(event) => onChange(Number(event.target.value))}
        />
        <Chip.Group
          aria-label={t("Suggested values")}
          multiple={false}
          value={[String(value)]}
          onValueChange={([next]) => {
            if (next) onChange(Number(next))
          }}
        >
          {advice.choices.map((choice) => (
            <Chip key={choice} size="lg" value={String(choice)}>
              {choice === advice.recommended
                ? t("{count} · recommended", { count: format(choice) })
                : format(choice)}
            </Chip>
          ))}
        </Chip.Group>
      </div>
      <Field.Description>
        {t(
          "The most a single answer may use: about {words} words here. Thinking counts too.",
          { words: format(advice.words) }
        )}
        {advice.limit && advice.warning !== "over-limit"
          ? ` ${t("This model writes at most {limit} tokens.", {
              limit: format(advice.limit),
            })}`
          : advice.context && advice.warning !== "over-context"
            ? ` ${t(
                "This model has {context} tokens for question and answer together.",
                { context: format(advice.context) }
              )}`
            : ""}
      </Field.Description>
      {warning && (
        <Alert tone="warning" variant="plain">
          <Alert.Description>{warning}</Alert.Description>
        </Alert>
      )}
    </Field>
  )
}
