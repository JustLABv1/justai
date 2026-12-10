"use client"

import { motion } from "motion/react"
import { useRef } from "react"
import { ParticleField } from "./particle-field"
import { GITHUB_URL, INSTALL_URL, JUSTLAB_URL } from "./links"
import { GithubIcon } from "./nav"

const pills = ["Chat & Agenten", "Live-Transkription", "Wissen mit Quellen", "MCP-Werkzeuge", "OpenAI-kompatible API"]
const ease = [0.2, 0.7, 0.2, 1] as const

export function Hero() {
  const anchorRef = useRef<HTMLDivElement>(null)

  return (
    <section className="relative isolate flex min-h-svh items-center overflow-hidden pt-24 pb-16">
      <ParticleField anchorRef={anchorRef} />

      <div className="relative mx-auto grid w-full max-w-6xl items-center gap-10 px-4 sm:px-6 lg:grid-cols-[1.45fr_1fr]">
        <div>
          <motion.a
            href={JUSTLAB_URL}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5 }}
            className="inline-flex items-center gap-2 rounded-full border border-line bg-card px-3 py-1 text-xs text-muted shadow-card transition hover:border-line-strong"
          >
            <span className="size-1.5 rounded-full bg-success" />
            Ein Produkt von <span className="font-semibold text-fg">JustLAB</span>
            <span className="text-subtle">· Open Source · Self-hosted</span>
          </motion.a>

          <h1 className="mt-6 text-5xl leading-[1.04] font-semibold tracking-tight sm:text-6xl xl:text-7xl">
            {["Deine KI.", "Deine Infrastruktur."].map((line, i) => (
              <motion.span
                key={line}
                initial={{ opacity: 0, y: 24, filter: "blur(8px)" }}
                animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
                transition={{ duration: 0.8, delay: 0.1 + i * 0.15, ease }}
                className={`block ${i === 1 ? "text-muted" : "text-fg"}`}
              >
                {line}
              </motion.span>
            ))}
          </h1>

          <motion.p
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, delay: 0.45, ease }}
            className="mt-6 max-w-xl text-lg leading-relaxed text-muted"
          >
            JustAI bündelt Chat, Agenten, Live-Transkription, Wissen und Werkzeuge in einer Oberfläche – mit den
            Modellen, die du anbindest, auf Servern, die du kontrollierst.
          </motion.p>

          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, delay: 0.6, ease }}
            className="mt-8 flex flex-wrap gap-3"
          >
            <a
              href={INSTALL_URL}
              className="group inline-flex items-center gap-2 rounded-lg bg-primary px-5 py-2.5 font-medium text-white transition hover:opacity-90"
            >
              Jetzt installieren
              <span className="transition-transform group-hover:translate-x-0.5">→</span>
            </a>
            <a
              href={GITHUB_URL}
              className="inline-flex items-center gap-2 rounded-lg border border-line bg-card px-5 py-2.5 font-medium text-fg shadow-card transition hover:border-line-strong"
            >
              <GithubIcon className="size-4" />
              Quellcode ansehen
            </a>
          </motion.div>

          <motion.ul
            initial="hidden"
            animate="show"
            variants={{ show: { transition: { staggerChildren: 0.05, delayChildren: 0.8 } } }}
            className="mt-10 flex flex-wrap gap-x-5 gap-y-2 text-sm text-subtle"
          >
            {pills.map((pill) => (
              <motion.li
                key={pill}
                variants={{ hidden: { opacity: 0, y: 4 }, show: { opacity: 1, y: 0 } }}
                className="flex items-center gap-2"
              >
                <span className="size-1 rounded-full bg-primary" />
                {pill}
              </motion.li>
            ))}
          </motion.ul>
        </div>

        <div className="relative mx-auto aspect-square w-full max-w-[240px] sm:max-w-[340px] lg:max-w-[460px]">
          <div ref={anchorRef} className="absolute inset-0" />
        </div>
      </div>
    </section>
  )
}
