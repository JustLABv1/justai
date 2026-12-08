"use client"

import { useMemo, useState } from "react"
import { Brain, Clock3, GitBranch, Layers, Search } from "lucide-react"

import { AgentAvatar } from "@/components/agent-avatar"
import {
  type WorkflowTemplateId,
  workflowTemplateDraft,
  workflowTemplatesMessages,
} from "@/components/agents/agent-shared"
import { useTranslations } from "@/components/locale-provider"
import { Card } from "@/components/panelui/card"
import { Input } from "@/components/panelui/input"
import { Tabs } from "@/components/panelui/tabs"
import {
  type AgentTemplate,
  agentTemplates,
  routineTemplateCategory,
  type TemplateCategory,
  templateCategories,
} from "@/lib/agent-templates"
import { workflowScheduleDescription } from "@/lib/agent-workflow-logic"

type GalleryItem = {
  id: string
  category: TemplateCategory
  name: string
  description: string
  open: () => void
  /** Small facts on the card's top right. */
  meta: Array<{ icon: typeof Brain; label: string }>
  avatar: "agent" | "routine"
}

/**
 * Ready-made agents or routines to start from: a searchable grid, grouped
 * by what the work is about. A card opens its builder, prefilled.
 */
export function TemplateGallery({
  kind,
  disabled = false,
  onUseAgent,
  onUseRoutine,
}: {
  kind: "agent" | "routine"
  disabled?: boolean
  onUseAgent?: (template: AgentTemplate) => void
  onUseRoutine?: (id: WorkflowTemplateId) => void
}) {
  const { t } = useTranslations()
  const [query, setQuery] = useState("")
  const [category, setCategory] = useState<TemplateCategory | "all">("all")

  const items = useMemo<GalleryItem[]>(
    () =>
      kind === "agent"
        ? agentTemplates.map((template) => ({
            id: template.id,
            category: template.category,
            name: t(template.name),
            description: t(template.description),
            open: () => onUseAgent?.(template),
            avatar: "agent",
            meta: [
              ...(template.useMemory
                ? [{ icon: Brain, label: t("Memory") }]
                : []),
              ...(template.deepContext
                ? [{ icon: Layers, label: t("Context") }]
                : []),
            ],
          }))
        : workflowTemplatesMessages.map((template) => {
            const draft = workflowTemplateDraft(template.id)
            const steps = draft.definition.nodes.length
            return {
              id: template.id,
              category: routineTemplateCategory[template.id] ?? "operations",
              name: t(template.name),
              description: t(template.description),
              open: () => onUseRoutine?.(template.id),
              avatar: "routine",
              meta: [
                {
                  icon: GitBranch,
                  label:
                    steps === 1
                      ? t("1 step")
                      : t("{value0} steps", { value0: steps }),
                },
                ...(draft.schedule.kind !== "manual"
                  ? [
                      {
                        icon: Clock3,
                        label: workflowScheduleDescription(draft.schedule, t),
                      },
                    ]
                  : []),
              ],
            }
          }),
    [kind, onUseAgent, onUseRoutine, t]
  )

  const categories = templateCategories.filter((entry) =>
    items.some((item) => item.category === entry.id)
  )
  const needle = query.trim().toLowerCase()
  const visible = items.filter(
    (item) =>
      (category === "all" || item.category === category) &&
      `${item.name} ${item.description}`.toLowerCase().includes(needle)
  )

  return (
    <Card>
      <Card.Header>
        <Card.Title>
          {kind === "agent" ? t("Agent templates") : t("Routine templates")}
        </Card.Title>
        <Card.Description>
          {kind === "agent"
            ? t("Ready-made agents to start from. Adjust them before saving.")
            : t("Ready-made routines. Pick agents and a schedule, then save.")}
        </Card.Description>
        <Card.Action>
          <Input.Group className="hidden w-60 sm:flex" size="sm">
            <Input.Addon>
              <Search aria-hidden="true" />
            </Input.Addon>
            <Input
              aria-label={t("Search templates")}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={t("Search templates…")}
              value={query}
            />
          </Input.Group>
        </Card.Action>
      </Card.Header>
      <Card.Content className="flex flex-col gap-4">
        {categories.length > 1 && (
          <Tabs
            onValueChange={(value) =>
              setCategory(value as TemplateCategory | "all")
            }
            value={category}
            variant="pills"
          >
            <Tabs.List className="max-w-full overflow-x-auto">
              <Tabs.Trigger value="all">{t("All")}</Tabs.Trigger>
              {categories.map((entry) => (
                <Tabs.Trigger key={entry.id} value={entry.id}>
                  {t(entry.label)}
                </Tabs.Trigger>
              ))}
            </Tabs.List>
          </Tabs>
        )}
        {visible.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">
            {t("No templates match your search.")}
          </p>
        ) : (
          <ul className="grid gap-3 md:grid-cols-2">
            {visible.map((item) => (
              <li key={item.id}>
                <button
                  className="flex h-full w-full cursor-pointer flex-col gap-3 rounded-xl bg-muted/40 p-4 text-left transition-colors outline-none hover:bg-muted/70 focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-60"
                  disabled={disabled}
                  onClick={item.open}
                  type="button"
                >
                  <span className="flex items-center justify-between gap-3">
                    {item.avatar === "agent" ? (
                      <AgentAvatar seedKey={item.id} size={28} />
                    ) : (
                      <span className="flex size-7 items-center justify-center rounded-lg bg-background text-muted-foreground">
                        <GitBranch aria-hidden="true" className="size-4" />
                      </span>
                    )}
                    <span className="flex min-w-0 flex-wrap justify-end gap-x-3 gap-y-1 text-xs text-muted-foreground">
                      {item.meta.map(({ icon: Icon, label }) => (
                        <span
                          className="inline-flex items-center gap-1"
                          key={label}
                        >
                          <Icon aria-hidden="true" className="size-3.5" />
                          {label}
                        </span>
                      ))}
                    </span>
                  </span>
                  <span className="flex flex-col gap-1">
                    <span className="text-sm font-medium">{item.name}</span>
                    <span className="line-clamp-2 text-sm text-muted-foreground">
                      {item.description}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </Card.Content>
    </Card>
  )
}
