"use client"

import { motion } from "motion/react"
import { LogoHorizontal, LogoMark } from "./logo"
import { GITHUB_URL, INSTALL_URL, JUSTLAB_URL, LEGAL_NOTICE_URL, PRIVACY_URL } from "./links"
import { GithubIcon } from "./nav"

export function Closing() {
  return (
    <section className="px-4 pt-12 pb-28 sm:px-6">
      <div className="card relative mx-auto max-w-6xl px-6 py-20 text-center sm:px-12">
        <motion.div
          initial={{ scale: 0.8, opacity: 0 }}
          whileInView={{ scale: 1, opacity: 1 }}
          viewport={{ once: true }}
          transition={{ type: "spring", stiffness: 140, damping: 16 }}
          className="mx-auto grid size-16 place-items-center rounded-2xl border border-line bg-paper"
        >
          <LogoMark className="size-9 text-primary" />
        </motion.div>
        <h2 className="mt-8 text-4xl font-semibold tracking-tight text-fg sm:text-5xl">
          Bereit für deine eigene KI?
        </h2>
        <p className="mx-auto mt-5 max-w-xl text-lg text-muted">
          Open Source, selbst gehostet, ohne Anbieterbindung. Starte mit deinen Modellen und deinen Daten.
        </p>
        <div className="mt-10 flex flex-wrap justify-center gap-3">
          <a href={INSTALL_URL} className="rounded-lg bg-primary px-5 py-2.5 font-medium text-white transition hover:opacity-90">
            Jetzt installieren
          </a>
          <a
            href={GITHUB_URL}
            className="inline-flex items-center gap-2 rounded-lg border border-line bg-card px-5 py-2.5 font-medium text-fg shadow-card transition hover:border-line-strong"
          >
            <GithubIcon className="size-4" /> Auf GitHub
          </a>
        </div>
      </div>
    </section>
  )
}

export function Footer() {
  return (
    <footer className="border-t border-line px-4 py-10 sm:px-6">
      <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 text-sm text-subtle md:flex-row">
        <div className="flex items-center gap-3">
          <LogoHorizontal className="h-5 w-auto" />
          <span>
            · ein Projekt von{" "}
            <a href={JUSTLAB_URL} className="font-medium text-muted underline-offset-4 hover:text-fg hover:underline">
              JustLAB
            </a>
          </span>
        </div>
        <div className="flex flex-wrap justify-center gap-x-6 gap-y-2">
          <a href={JUSTLAB_URL} className="hover:text-fg">justlab.app</a>
          <a href={GITHUB_URL} className="hover:text-fg">GitHub</a>
          <a href={INSTALL_URL} className="hover:text-fg">Installation</a>
          <a href={`${GITHUB_URL}/blob/main/LICENSE`} className="hover:text-fg">AGPL-3.0</a>
          <a href={LEGAL_NOTICE_URL} className="hover:text-fg">Impressum</a>
          <a href={PRIVACY_URL} className="hover:text-fg">Datenschutz</a>
        </div>
      </div>
    </footer>
  )
}
