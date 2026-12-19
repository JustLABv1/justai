"use client"

import { useEffect, useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import {
  Copy,
  CopyPlus,
  MessageSquarePlus,
  MoreHorizontal,
  Pencil,
  Plus,
  Search,
  Trash2,
  Users,
} from "lucide-react"
import { HelpLink } from "@/components/help-link"
import { JustySlot } from "@/components/mascot"
import { ToastFeedback } from "@/components/toast-feedback"
import { useTranslations } from "@/components/locale-provider"
import { ConfirmActionDialog } from "@/components/confirm-action-dialog"
import {
  PromptEditorDialog,
  loadPrompts,
} from "@/components/prompt-library-dialogs"
import { Badge } from "@/components/panelui/badge"
import { Button } from "@/components/panelui/button"
import { Card } from "@/components/panelui/card"
import { Input } from "@/components/panelui/input"
import { Menu } from "@/components/panelui/menu"
import { Tabs } from "@/components/panelui/tabs"
import {
  Page,
  PageActions,
  PageDescription,
  PageHeader,
  PageHeading,
  PageTitle,
} from "@/components/ui/page"
import { Skeleton } from "@/components/ui/skeleton"
import { api } from "@/lib/api"
import {
  filterPrompts,
  handOffPrompt,
  promptVariables,
  type SavedPrompt,
  type SavedPromptInput,
} from "@/lib/prompt-library"
import { workspacePath } from "@/lib/workspace-routes"

type Scope = "all" | "mine" | "workspace"

export function PromptsView() {
  const { t } = useTranslations()
  const router = useRouter()
  const [prompts, setPrompts] = useState<SavedPrompt[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [query, setQuery] = useState("")
  const [scope, setScope] = useState<Scope>("all")
  const [editing, setEditing] = useState<
    SavedPrompt | Partial<SavedPromptInput> | null
  >(null)
  const [removing, setRemoving] = useState<SavedPrompt | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let active = true
    loadPrompts()
      .then((items) => {
        if (active) setPrompts(items)
      })
      .catch((err: unknown) => {
        if (active) setError(err instanceof Error ? err.message : String(err))
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  const visible = useMemo(
    () =>
      filterPrompts(
        prompts.filter((prompt) =>
          scope === "mine"
            ? prompt.isOwner
            : scope === "workspace"
              ? prompt.visibility === "workspace"
              : true
        ),
        query
      ),
    [prompts, query, scope]
  )

  function startChat(text: string) {
    handOffPrompt(text)
    router.push(workspacePath("chat"))
  }

  async function copyPrompt(prompt: SavedPrompt) {
    try {
      await navigator.clipboard.writeText(prompt.content)
    } catch {
      setError(t("Could not copy to the clipboard"))
    }
  }

  async function deletePrompt() {
    if (!removing) return
    setBusy(true)
    setError("")
    try {
      await api.delete(`/api/v1/prompts/${removing.id}`)
      setPrompts((current) =>
        current.filter((prompt) => prompt.id !== removing.id)
      )
      setRemoving(null)
    } catch (err) {
      setError(
        err instanceof Error ? err.message : t("Could not delete prompt")
      )
    } finally {
      setBusy(false)
    }
  }

  function saved(prompt: SavedPrompt) {
    setPrompts((current) =>
      [...current.filter((item) => item.id !== prompt.id), prompt].sort(
        (left, right) =>
          left.title.localeCompare(right.title, undefined, {
            sensitivity: "base",
          })
      )
    )
  }

  const hasShared = prompts.some((prompt) => prompt.visibility === "workspace")

  return (
    <Page>
      <PageHeader>
        <PageHeading>
          <PageTitle>{t("Prompts")}</PageTitle>
          <PageDescription>
            {t(
              "Save prompts you use often and insert them in any chat by typing /. Share the good ones with your workspace."
            )}
          </PageDescription>
        </PageHeading>
        <PageActions>
          <HelpLink article="user/prompts" />
          <Button onClick={() => setEditing({})}>
            <Plus data-icon="inline-start" />
            {t("New prompt")}
          </Button>
        </PageActions>
      </PageHeader>
      {error && !removing && (
        <ToastFeedback message={t(error)} type="destructive" />
      )}
      {prompts.length > 0 && (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          {hasShared ? (
            <Tabs
              onValueChange={(value) => setScope(value as Scope)}
              value={scope}
            >
              <Tabs.List>
                <Tabs.Trigger value="all">{t("All")}</Tabs.Trigger>
                <Tabs.Trigger value="mine">{t("Mine")}</Tabs.Trigger>
                <Tabs.Trigger value="workspace">{t("Shared")}</Tabs.Trigger>
              </Tabs.List>
            </Tabs>
          ) : (
            <span />
          )}
          <Input.Group className="w-full sm:w-80">
            <Input.Addon>
              <Search aria-hidden="true" />
            </Input.Addon>
            <Input
              aria-label={t("Search prompts")}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={t("Search prompts…")}
              value={query}
            />
          </Input.Group>
        </div>
      )}
      {loading ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2].map((index) => (
            <Skeleton className="h-44 w-full rounded-[22px]" key={index} />
          ))}
        </div>
      ) : visible.length === 0 ? (
        <Card className="border-dashed">
          <Card.Content className="flex min-h-72 flex-col items-center justify-center gap-4 text-center">
            <JustySlot
              mood={prompts.length ? "searching" : "default"}
              size={64}
            />
            <div className="flex max-w-md flex-col gap-1">
              <p className="font-medium">
                {prompts.length
                  ? t("No matching prompts")
                  : t("Your prompt library")}
              </p>
              <p className="text-sm text-muted-foreground">
                {prompts.length
                  ? t("Try a different word or clear the search.")
                  : t(
                      "Save a prompt once instead of copying it from your notes every time. In a chat, type / and pick it from the list."
                    )}
              </p>
            </div>
            {prompts.length === 0 ? (
              <Button onClick={() => setEditing({})}>
                <Plus data-icon="inline-start" />
                {t("New prompt")}
              </Button>
            ) : (
              <Button
                onClick={() => {
                  setQuery("")
                  setScope("all")
                }}
                variant="outline"
              >
                {t("Clear search")}
              </Button>
            )}
          </Card.Content>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {visible.map((prompt) => {
            const blanks = promptVariables(prompt.content)
            return (
              <Card className="min-w-0" key={prompt.id}>
                <Card.Header>
                  <div className="flex items-start gap-3">
                    <div className="min-w-0 flex-1">
                      <Card.Title className="truncate">
                        {prompt.title}
                      </Card.Title>
                      {prompt.description && (
                        <Card.Description className="line-clamp-2">
                          {prompt.description}
                        </Card.Description>
                      )}
                    </div>
                    <Menu>
                      <Menu.Trigger
                        render={
                          <Button
                            aria-label={t("More actions for {value0}", {
                              value0: prompt.title,
                            })}
                            className="-me-1 -mt-1 shrink-0"
                            size="icon-sm"
                            variant="ghost"
                          />
                        }
                      >
                        <MoreHorizontal />
                      </Menu.Trigger>
                      <Menu.Content align="end">
                        <Menu.Item onClick={() => void copyPrompt(prompt)}>
                          <Copy />
                          {t("Copy text")}
                        </Menu.Item>
                        <Menu.Item
                          onClick={() =>
                            setEditing({
                              title: `${prompt.title} (${t("copy")})`,
                              description: prompt.description,
                              content: prompt.content,
                              visibility: "private",
                            })
                          }
                        >
                          <CopyPlus />
                          {t("Duplicate")}
                        </Menu.Item>
                        {prompt.canEdit && (
                          <>
                            <Menu.Item onClick={() => setEditing(prompt)}>
                              <Pencil />
                              {t("Edit")}
                            </Menu.Item>
                            <Menu.Separator />
                            <Menu.Item
                              onClick={() => {
                                setError("")
                                setRemoving(prompt)
                              }}
                              variant="destructive"
                            >
                              <Trash2 />
                              {t("Delete")}
                            </Menu.Item>
                          </>
                        )}
                      </Menu.Content>
                    </Menu>
                  </div>
                </Card.Header>
                <Card.Content className="flex flex-col gap-3">
                  <p className="line-clamp-4 text-sm whitespace-pre-line text-muted-foreground">
                    {prompt.content}
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {prompt.visibility === "workspace" && (
                      <Badge size="sm" variant="info">
                        <Users aria-hidden="true" />
                        {prompt.isOwner || !prompt.ownerName
                          ? t("Shared")
                          : t("Shared by {value0}", {
                              value0: prompt.ownerName,
                            })}
                      </Badge>
                    )}
                    {blanks.length > 0 && (
                      <Badge size="sm" variant="outline">
                        {blanks.length === 1
                          ? t("1 blank")
                          : t("{value0} blanks", { value0: blanks.length })}
                      </Badge>
                    )}
                  </div>
                </Card.Content>
                <Card.Footer className="justify-end" variant="panel">
                  <Button
                    onClick={() => startChat(prompt.content)}
                    size="sm"
                    variant="outline"
                  >
                    <MessageSquarePlus data-icon="inline-start" />
                    {t("Use in new chat")}
                  </Button>
                </Card.Footer>
              </Card>
            )
          })}
        </div>
      )}

      <PromptEditorDialog
        initial={editing}
        onOpenChange={(open) => {
          if (!open) setEditing(null)
        }}
        onSaved={saved}
        open={editing !== null}
      />
      <ConfirmActionDialog
        confirmLabel={t("Delete prompt")}
        description={
          removing?.visibility === "workspace"
            ? t(
                "The prompt will be removed for everyone in this workspace. Chats that used it are not changed."
              )
            : t(
                "The prompt will be removed. Chats that used it are not changed."
              )
        }
        onConfirm={deletePrompt}
        onOpenChange={(open) => {
          if (!open && !busy) setRemoving(null)
        }}
        open={removing !== null}
        pending={busy}
        title={t("Delete {value0}?", { value0: removing?.title ?? "" })}
      />
    </Page>
  )
}
