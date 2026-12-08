"use client"

import { useState } from "react"
import { Play } from "lucide-react"

import { AgentAvatar } from "@/components/agent-avatar"
import { useTranslations } from "@/components/locale-provider"
import { Button } from "@/components/panelui/button"
import { Micro } from "@/components/panelui/micro"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/panelui/select"
import { api } from "@/lib/api"
import { notifyError } from "@/lib/feedback"
import type { Agent, AgentRun } from "@/lib/types"

/**
 * Starts a task: describe it, pick the agent, and it runs. The new run opens
 * in the task list like any other.
 */
export function TaskComposer({
  agents,
  disabled = false,
  onStarted,
}: {
  agents: Agent[]
  disabled?: boolean
  onStarted: (run: AgentRun) => void
}) {
  const { t } = useTranslations()
  const ready = agents.filter((agent) => agent.status !== "disabled")
  const [agentID, setAgentID] = useState("")
  const [prompt, setPrompt] = useState("")
  const [starting, setStarting] = useState(false)
  const agent = ready.find((item) => item.id === agentID) ?? ready[0]
  const canStart = Boolean(agent && prompt.trim()) && !starting && !disabled

  async function start() {
    if (!canStart || !agent) return
    setStarting(true)
    try {
      const result = await api.post<{ run: AgentRun }>(
        `/api/v1/agents/${agent.id}/runs`,
        { prompt }
      )
      setPrompt("")
      onStarted(result.run)
    } catch (caught) {
      notifyError(
        "Task could not be started",
        caught,
        "The task could not be started."
      )
    } finally {
      setStarting(false)
    }
  }

  if (!ready.length) return null

  return (
    <form
      className="flex flex-col gap-2 rounded-2xl bg-muted/40 p-3 focus-within:bg-muted/60"
      onSubmit={(event) => {
        event.preventDefault()
        void start()
      }}
    >
      <textarea
        aria-label={t("Describe a task")}
        className="min-h-16 w-full resize-none bg-transparent px-2 py-1.5 text-sm outline-none placeholder:text-muted-foreground"
        disabled={disabled}
        onChange={(event) => setPrompt(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
            event.preventDefault()
            void start()
          }
        }}
        placeholder={t("Describe a task…")}
        rows={2}
        value={prompt}
      />
      <div className="flex items-center justify-between gap-3">
        <Select
          onValueChange={(value) => setAgentID(value ?? "")}
          value={agent?.id ?? ""}
        >
          <SelectTrigger
            aria-label={t("Agent")}
            className="w-auto max-w-64 gap-2"
            size="sm"
          >
            <SelectValue>
              {agent && (
                <span className="inline-flex min-w-0 items-center gap-2">
                  <AgentAvatar seedKey={agent.id} size={16} />
                  <span className="truncate">{agent.name}</span>
                </span>
              )}
            </SelectValue>
          </SelectTrigger>
          <SelectContent>
            <SelectGroup>
              {ready.map((item) => (
                <SelectItem key={item.id} value={item.id}>
                  <span className="inline-flex items-center gap-2">
                    <AgentAvatar seedKey={item.id} size={16} />
                    {item.name}
                  </span>
                </SelectItem>
              ))}
            </SelectGroup>
          </SelectContent>
        </Select>
        <div className="flex items-center gap-2">
          <span aria-hidden="true" className="hidden gap-1 sm:flex">
            <Micro.Kbd>⌘</Micro.Kbd>
            <Micro.Kbd>↵</Micro.Kbd>
          </span>
          <Button disabled={!canStart} size="sm" type="submit">
            <Play data-icon="inline-start" />
            {starting ? t("Starting…") : t("Start")}
          </Button>
        </div>
      </div>
    </form>
  )
}
