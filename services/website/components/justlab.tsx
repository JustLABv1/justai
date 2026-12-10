"use client"

import { motion } from "motion/react"
import { LogoMark } from "./logo"
import { JUSTLAB_CONTACT_URL, JUSTLAB_URL } from "./links"
import { Reveal } from "./section"

const family = [
  { name: "JustAI", what: "KI-Workspace", claim: "Dein Wissen. Ein Workspace.", href: null },
  { name: "JustScan", what: "Container-Sicherheit", claim: "Risiken sehen. Sicher ausliefern.", href: "https://justlab.app/en/justscan" },
  { name: "JustApps", what: "Interner App-Katalog", claim: "Deine Software. Endlich an einem Ort.", href: "https://justlab.app/en/justapps" },
]

export function JustLab() {
  return (
    <section id="justlab" className="px-4 py-28 sm:px-6">
      <div className="mx-auto grid max-w-6xl items-center gap-14 lg:grid-cols-[1fr_1.1fr]">
        <Reveal>
          <div className="text-sm font-medium tracking-wider text-primary uppercase">Von JustLAB</div>
          <h2 className="mt-4 text-4xl font-semibold tracking-tight text-fg sm:text-5xl">
            Gebaut und betrieben von <span className="text-muted">einem Ansprechpartner.</span>
          </h2>
          <p className="mt-5 text-lg leading-relaxed text-muted">
            JustAI ist ein Produkt von JustLAB. JustLAB entwickelt Websites, Apps, SaaS-Produkte und Plattformen
            für Unternehmen und betreibt sie auf Wunsch auch – von der ersten Idee bis zum System in Produktion.
          </p>
          <p className="mt-4 leading-relaxed text-muted">
            Du möchtest JustAI einsetzen, aber nicht selbst einrichten, anpassen oder betreiben? Sprich direkt mit
            der Person, die es plant, baut und betreibt – ohne Übergaben.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <a
              href={JUSTLAB_CONTACT_URL}
              className="inline-flex items-center gap-2 rounded-lg bg-primary px-5 py-2.5 font-medium text-white transition hover:opacity-90"
            >
              Projekt mit JustLAB besprechen →
            </a>
            <a
              href={JUSTLAB_URL}
              className="inline-flex items-center gap-2 rounded-lg border border-line bg-card px-5 py-2.5 font-medium text-fg shadow-card transition hover:border-line-strong"
            >
              justlab.app
            </a>
          </div>
        </Reveal>

        <Reveal>
          <div className="card p-6 sm:p-8">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-xs text-subtle">Produktfamilie</div>
                <div className="text-lg font-semibold tracking-tight text-fg">JustLAB</div>
              </div>
              <a href={JUSTLAB_URL} className="text-sm text-primary hover:underline">
                Alle Produkte →
              </a>
            </div>
            <ul className="mt-6 grid gap-3 sm:grid-cols-2">
              {family.map((p, i) => {
                const current = p.href === null
                const body = (
                  <>
                    <div className="flex items-center gap-2">
                      {current ? (
                        <LogoMark className="size-4 text-primary" />
                      ) : (
                        <span className="size-1.5 rounded-full bg-line-strong" />
                      )}
                      <span className="font-medium text-fg">{p.name}</span>
                      {current && (
                        <span className="ml-auto rounded-full bg-primary-soft px-2 py-0.5 text-[10px] font-medium text-primary">
                          Du bist hier
                        </span>
                      )}
                    </div>
                    <div className="mt-1 text-xs text-subtle">{p.what}</div>
                    <div className="mt-3 text-sm text-muted">{p.claim}</div>
                  </>
                )
                return (
                  <motion.li
                    key={p.name}
                    className={current ? "sm:col-span-2" : undefined}
                    initial={{ opacity: 0, y: 10 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true }}
                    transition={{ delay: 0.1 + i * 0.08 }}
                  >
                    {current ? (
                      <div className="h-full rounded-xl border border-primary/40 bg-paper p-4">{body}</div>
                    ) : (
                      <a
                        href={p.href!}
                        className="block h-full rounded-xl border border-line bg-paper p-4 transition hover:border-line-strong"
                      >
                        {body}
                      </a>
                    )}
                  </motion.li>
                )
              })}
            </ul>
          </div>
        </Reveal>
      </div>
    </section>
  )
}
