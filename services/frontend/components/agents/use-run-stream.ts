"use client"

import { useEffect, useRef } from "react"

import { api, resolveAPIURL } from "@/lib/api"
import type { AgentRunEvent } from "@/lib/types"

const finishedStatuses = ["completed", "failed", "cancelled"]

/**
 * Follows a run's event stream while `runId` is set: hands each new event to
 * `onEvent`, calls `onActivity` once per burst so the run can be reloaded, and
 * reconnects (from the last event) until `status()` says the run has ended.
 */
export function useRunEventStream({
  runId,
  status,
  onEvent,
  onActivity,
}: {
  runId: string | null
  status: () => string | undefined
  onEvent: (event: AgentRunEvent) => void
  onActivity: () => void
}) {
  const handlers = useRef({ status, onEvent, onActivity })
  useEffect(() => {
    handlers.current = { status, onEvent, onActivity }
  })

  useEffect(() => {
    if (!runId) return
    let stopped = false
    let retryTimer: number | undefined
    let reloadTimer: number | undefined
    let lastEventID = 0
    const controller = new AbortController()
    // A reconnect replays every past event; refresh the run once per burst.
    const scheduleReload = () => {
      if (reloadTimer) return
      reloadTimer = window.setTimeout(() => {
        reloadTimer = undefined
        if (!stopped) handlers.current.onActivity()
      }, 250)
    }
    const connect = async () => {
      if (stopped) return
      try {
        const query = lastEventID ? `?after=${lastEventID}` : ""
        const headers: Record<string, string> = {}
        const organizationID = api.getOrganizationId()
        if (organizationID) headers["X-Organization-ID"] = organizationID
        const response = await fetch(
          resolveAPIURL(`/api/v1/agent-runs/${runId}/events${query}`),
          { credentials: "include", headers, signal: controller.signal }
        )
        if (!response.ok || !response.body)
          throw new Error("Run event stream unavailable")
        const reader = response.body.getReader()
        const decoder = new TextDecoder()
        let buffer = ""
        while (!stopped) {
          const chunk = await reader.read()
          if (chunk.done) break
          buffer += decoder.decode(chunk.value, { stream: true })
          const blocks = buffer.split(/\r?\n\r?\n/)
          buffer = blocks.pop() ?? ""
          for (const block of blocks) {
            const idLine = block
              .split(/\r?\n/)
              .find((line) => line.startsWith("id:"))
            if (idLine)
              lastEventID = Number(idLine.slice(3).trim()) || lastEventID
            const data = block
              .split(/\r?\n/)
              .filter((line) => line.startsWith("data:"))
              .map((line) => line.slice(5).trim())
              .join("\n")
            if (data) {
              try {
                const event = JSON.parse(data) as Partial<AgentRunEvent>
                if (
                  typeof event.id === "number" &&
                  typeof event.eventType === "string"
                ) {
                  handlers.current.onEvent(event as AgentRunEvent)
                }
              } catch {
                /* reconnectable event payload */
              }
              scheduleReload()
            }
          }
        }
        if (
          !stopped &&
          !finishedStatuses.includes(handlers.current.status() ?? "")
        ) {
          retryTimer = window.setTimeout(() => void connect(), 1200)
        }
      } catch {
        if (!stopped) retryTimer = window.setTimeout(() => void connect(), 1200)
      }
    }
    void connect()
    return () => {
      stopped = true
      controller.abort()
      if (retryTimer) window.clearTimeout(retryTimer)
      if (reloadTimer) window.clearTimeout(reloadTimer)
    }
  }, [runId])
}
