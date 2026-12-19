"use client"

import { motion, useReducedMotion } from "motion/react"

import { useJustySettings } from "@/lib/mascot-preference"

const colors = ["#ff4f9a", "#ffd84d", "#4fdcff", "#7dea7a", "#b075ff"]

/** Plays once when mounted: confetti all around, or a few hearts drifting up. */
export function JustyBurst({ kind }: { kind: "confetti" | "hearts" }) {
  const settings = useJustySettings()
  const reduced = useReducedMotion() || settings.reduced
  if (reduced) return null
  return (
    <span
      aria-hidden="true"
      className="pointer-events-none absolute top-1/2 left-1/2 z-10"
    >
      {kind === "confetti"
        ? Array.from({ length: 20 }, (_, i) => {
            const angle = (i / 20) * Math.PI * 2
            const far = 46 + ((i * 17) % 34)
            const x = Math.cos(angle) * far
            const y = Math.sin(angle) * far
            return (
              <motion.i
                animate={{
                  x: [0, x, x * 1.1],
                  y: [0, y - 14, y + 34],
                  rotate: 200 + i * 40,
                  opacity: [1, 1, 0],
                }}
                className="absolute h-2 w-1 rounded-sm"
                key={i}
                style={{ background: colors[i % colors.length] }}
                transition={{ duration: 1.5, times: [0, 0.35, 1] }}
              />
            )
          })
        : [-22, 6, 24, -8].map((x, i) => (
            <motion.svg
              animate={{
                x: [x * 0.6, x, x * 0.8],
                y: [-16, -40, -62 - i * 4],
                scale: [0, 1, 0.8],
                opacity: [0, 1, 0],
              }}
              className="absolute -ml-1.5 size-3"
              fill="#ff6f9f"
              initial={{ opacity: 0 }}
              key={x}
              transition={{ duration: 1.4, delay: i * 0.18 }}
              viewBox="0 0 24 24"
            >
              <path d="M12 21C5 15.5 2 12 2 8a5.5 5.5 0 0 1 10-3 5.5 5.5 0 0 1 10 3c0 4-3 7.5-10 13Z" />
            </motion.svg>
          ))}
    </span>
  )
}
