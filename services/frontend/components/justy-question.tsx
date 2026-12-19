"use client"

import { useAuiState } from "@assistant-ui/react"
import { useEffect, useRef } from "react"

import { useJustyQuestion } from "@/components/justy-state"

/** Tells Justy what was asked in the chat, once the answer is there. */
export function JustyQuestion() {
  const { setQuestion } = useJustyQuestion()
  const running = useAuiState((state) => state.thread.isRunning)
  const text = useAuiState((state) => {
    const message = state.thread.messages.findLast(
      (item) => item.role === "user"
    )
    return (message?.content ?? [])
      .map((part) => (part.type === "text" ? part.text : ""))
      .join(" ")
  })
  const ran = useRef(false)
  useEffect(() => {
    if (running) {
      ran.current = true
      setQuestion(null)
      return
    }
    setQuestion(text ? { text, fresh: ran.current } : null)
    ran.current = false
  }, [running, text, setQuestion])
  useEffect(() => () => setQuestion(null), [setQuestion])
  return null
}
