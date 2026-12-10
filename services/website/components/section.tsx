"use client"

import { motion } from "motion/react"

export function Reveal({
  children,
  className = "",
  delay = 0,
}: {
  children: React.ReactNode
  className?: string
  delay?: number
}) {
  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y: 32 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-80px" }}
      transition={{ duration: 0.7, delay, ease: [0.2, 0.7, 0.2, 1] }}
    >
      {children}
    </motion.div>
  )
}

export function SectionHeading({
  eyebrow,
  title,
  text,
}: {
  eyebrow: string
  title: React.ReactNode
  text?: string
}) {
  return (
    <Reveal className="mx-auto max-w-3xl text-center">
      <div className="text-sm font-medium tracking-wider text-primary uppercase">{eyebrow}</div>
      <h2 className="mt-4 text-4xl font-semibold tracking-tight text-fg sm:text-5xl">{title}</h2>
      {text && <p className="mt-5 text-lg leading-relaxed text-muted">{text}</p>}
    </Reveal>
  )
}
