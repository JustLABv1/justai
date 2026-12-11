"use client"

import { useState } from "react"
import { useTranslations } from "@/components/locale-provider"
import { ToastFeedback } from "@/components/toast-feedback"
import { Button } from "@/components/panelui/button"
import { Dialog } from "@/components/panelui/dialog"
import { Field, FieldDescription, FieldLabel } from "@/components/panelui/field"
import { Input } from "@/components/panelui/input"
import { Switch } from "@/components/panelui/switch"
import { Textarea } from "@/components/panelui/textarea"
import { api } from "@/lib/api"
import {
  PROMPT_CONTENT_MAX,
  PROMPT_DESCRIPTION_MAX,
  PROMPT_TITLE_MAX,
  promptVariables,
  type SavedPrompt,
  type SavedPromptInput,
} from "@/lib/prompt-library"

/** Load the prompts the current user can use in this workspace. */
export async function loadPrompts(): Promise<SavedPrompt[]> {
  const result = await api.get<{ prompts: SavedPrompt[] }>("/api/v1/prompts")
  return result.prompts
}

/**
 * Creates or edits a saved prompt. `initial` without an id starts a new one
 * from the given text (for example, the message being written).
 */
export function PromptEditorDialog({
  open,
  initial,
  onOpenChange,
  onSaved,
}: {
  open: boolean
  initial: SavedPrompt | Partial<SavedPromptInput> | null
  onOpenChange: (open: boolean) => void
  onSaved: (prompt: SavedPrompt) => void
}) {
  const { t } = useTranslations()
  const existing = initial && "id" in initial ? initial : null
  const [form, setForm] = useState<SavedPromptInput>({
    title: "",
    description: "",
    content: "",
    visibility: "private",
  })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")

  // Each time the dialog opens for a prompt, the form starts from it.
  const [formFor, setFormFor] = useState<typeof initial>(null)
  if (open && initial !== formFor) {
    setFormFor(initial)
    setForm({
      title: initial?.title ?? "",
      description: initial?.description ?? "",
      content: initial?.content ?? "",
      visibility: initial?.visibility ?? "private",
    })
    setError("")
  } else if (!open && formFor !== null) {
    setFormFor(null)
  }

  const variables = promptVariables(form.content)
  // Someone else's shared prompt stays shared: only its owner decides that.
  const canChangeSharing = !existing || existing.isOwner

  async function save() {
    setBusy(true)
    setError("")
    try {
      const result = existing
        ? await api.put<{ prompt: SavedPrompt }>(
            `/api/v1/prompts/${existing.id}`,
            { ...form, revision: existing.updatedAt }
          )
        : await api.post<{ prompt: SavedPrompt }>("/api/v1/prompts", form)
      onSaved({ ...existing, ...result.prompt })
      onOpenChange(false)
    } catch (err) {
      setError(err instanceof Error ? err.message : t("Could not save prompt"))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(value) => {
        if (!value && busy) return
        onOpenChange(value)
      }}
    >
      <Dialog.Content className="sm:max-w-2xl">
        <Dialog.Header
          title={existing ? t("Edit prompt") : t("New prompt")}
          description={t(
            "Type / in any chat to use it. Write {value0} where something changes each time; you fill it in when you use the prompt.",
            { value0: `{{${t("blank")}}}` }
          )}
        />
        <Dialog.Body>
          {error && <ToastFeedback message={t(error)} type="destructive" />}
          <Field>
            <FieldLabel>{t("Name")}</FieldLabel>
            <Input
              autoFocus
              disabled={busy}
              maxLength={PROMPT_TITLE_MAX}
              onChange={(event) =>
                setForm({ ...form, title: event.target.value })
              }
              placeholder={t("Summarize as action items")}
              value={form.title}
            />
          </Field>
          <Field>
            <FieldLabel>{t("Prompt")}</FieldLabel>
            <Textarea
              disabled={busy}
              maxLength={PROMPT_CONTENT_MAX}
              onChange={(event) =>
                setForm({ ...form, content: event.target.value })
              }
              placeholder={t(
                "Summarize the following text as a list of action items with owners and due dates. Write in {value0}.",
                { value0: `{{${t("language")}}}` }
              )}
              minRows={6}
              maxRows={16}
              value={form.content}
            />
            <FieldDescription>
              {variables.length
                ? t("Blanks to fill in: {value0}", {
                    value0: variables.join(", "),
                  })
                : t("No blanks. The prompt is inserted as it is.")}
            </FieldDescription>
          </Field>
          <Field>
            <FieldLabel>{t("Description (optional)")}</FieldLabel>
            <Input
              disabled={busy}
              maxLength={PROMPT_DESCRIPTION_MAX}
              onChange={(event) =>
                setForm({ ...form, description: event.target.value })
              }
              placeholder={t("When to use it, shown in the list")}
              value={form.description}
            />
          </Field>
          <div className="flex items-start gap-3">
            <Switch
              aria-label={t("Share with the workspace")}
              checked={form.visibility === "workspace"}
              disabled={busy || !canChangeSharing}
              onCheckedChange={(checked) =>
                setForm({
                  ...form,
                  visibility: checked ? "workspace" : "private",
                })
              }
            />
            <div className="flex flex-col gap-1">
              <span className="text-sm font-medium">
                {t("Share with the workspace")}
              </span>
              <span className="text-sm text-muted-foreground">
                {canChangeSharing
                  ? t(
                      "Everyone in this workspace can use it. Workspace admins can also edit or remove it."
                    )
                  : t("Only the owner can change who sees this prompt.")}
              </span>
            </div>
          </div>
        </Dialog.Body>
        <Dialog.Footer>
          <Button
            disabled={busy}
            onClick={() => onOpenChange(false)}
            variant="secondary"
          >
            {t("Cancel")}
          </Button>
          <Button
            disabled={busy || !form.title.trim() || !form.content.trim()}
            onClick={() => void save()}
          >
            {busy ? t("Saving…") : t("Save prompt")}
          </Button>
        </Dialog.Footer>
      </Dialog.Content>
    </Dialog>
  )
}
