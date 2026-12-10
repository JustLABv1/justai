"use client"

import { motion } from "motion/react"
import { GITHUB_URL, INSTALL_URL, JUSTLAB_CONTACT_URL } from "./links"
import { Reveal, SectionHeading } from "./section"

const offers = [
  {
    name: "Selbst hosten",
    price: "Kostenlos",
    note: "Open Source unter AGPL-3.0",
    text: "Der volle Funktionsumfang auf deiner eigenen Infrastruktur – mit Docker Compose oder Helm.",
    items: ["Alle Funktionen, keine Limits", "Docker Compose & Helm-Chart", "Updates über GHCR-Images", "Hilfe über GitHub-Issues"],
    cta: { label: "Installationsanleitung", href: INSTALL_URL },
    secondary: { label: "Quellcode", href: GITHUB_URL },
    highlight: false,
  },
  {
    name: "Betrieb durch JustLAB",
    price: "Auf Anfrage",
    note: "Monatlich, ohne eigenen Betriebsaufwand",
    text: "JustLAB richtet JustAI für dich ein und betreibt es – du nutzt es einfach.",
    items: ["Einrichtung & Anmeldung per OIDC", "Updates, Backups & Monitoring", "Anbindung deiner KI-Modelle", "Ein fester Ansprechpartner"],
    cta: { label: "Anfrage stellen", href: JUSTLAB_CONTACT_URL },
    highlight: true,
  },
  {
    name: "Support & Anpassung",
    price: "Auf Anfrage",
    note: "Für Teams, die selbst betreiben",
    text: "Für eigene Installationen: verlässliche Hilfe, Integrationen und Anpassungen an deine Abläufe.",
    items: ["Support mit vereinbarten Reaktionszeiten", "Eigene MCP-Werkzeuge & Integrationen", "Schulungen für dein Team", "Kommerzielle Lizenz, wenn AGPL nicht passt"],
    cta: { label: "Gespräch vereinbaren", href: JUSTLAB_CONTACT_URL },
    highlight: false,
  },
]

export function Offers() {
  return (
    <section id="angebote" className="px-4 py-28 sm:px-6">
      <SectionHeading
        eyebrow="Angebote"
        title={
          <>
            Frei nutzbar. <span className="text-muted">Mit Unterstützung, wenn du sie brauchst.</span>
          </>
        }
        text="JustAI ist und bleibt Open Source. Wer es nicht selbst betreiben will oder mehr braucht, bekommt beides direkt von JustLAB."
      />
      <div className="mx-auto mt-16 grid max-w-6xl gap-4 lg:grid-cols-3">
        {offers.map((o, i) => (
          <Reveal key={o.name} delay={i * 0.08}>
            <div
              className="card relative flex h-full flex-col p-6 sm:p-8"
              style={o.highlight ? { borderColor: "var(--primary)" } : undefined}
            >
              <div className="flex items-center justify-between gap-3">
                <h3 className="text-lg font-semibold text-fg">{o.name}</h3>
                {o.highlight && (
                  <span className="shrink-0 rounded-full bg-primary-soft px-2.5 py-0.5 text-xs font-medium text-primary">
                    Empfohlen
                  </span>
                )}
              </div>
              <div className="mt-4 text-3xl font-semibold tracking-tight text-fg">{o.price}</div>
              <div className="mt-1 text-sm text-subtle">{o.note}</div>
              <p className="mt-5 text-sm leading-relaxed text-muted">{o.text}</p>
              <ul className="mt-6 flex-1 space-y-2.5 text-sm">
                {o.items.map((item, j) => (
                  <motion.li
                    key={item}
                    initial={{ opacity: 0, x: -6 }}
                    whileInView={{ opacity: 1, x: 0 }}
                    viewport={{ once: true }}
                    transition={{ delay: 0.15 + j * 0.06 }}
                    className="flex gap-2.5 text-fg"
                  >
                    <span className="text-success">✓</span>
                    {item}
                  </motion.li>
                ))}
              </ul>
              <div className="mt-8 flex flex-wrap items-center gap-4">
                <a
                  href={o.cta.href}
                  className={`rounded-lg px-5 py-2.5 text-sm font-medium transition ${
                    o.highlight
                      ? "bg-primary text-white hover:opacity-90"
                      : "border border-line bg-card text-fg shadow-card hover:border-line-strong"
                  }`}
                >
                  {o.cta.label}
                </a>
                {o.secondary && (
                  <a href={o.secondary.href} className="text-sm text-muted hover:text-fg">
                    {o.secondary.label} →
                  </a>
                )}
              </div>
            </div>
          </Reveal>
        ))}
      </div>
    </section>
  )
}
