"use client"

import type { ReactNode } from "react"
import { motion, useReducedMotion, type Variants } from "motion/react"
import { ExternalLink, Mail, Phone, Wrench } from "lucide-react"

import { useOptionalTranslations } from "@/components/locale-provider"
import { Button } from "@/components/panelui/button"
import type { MaintenanceLink } from "@/lib/types"
import { cn } from "@/lib/utils"

const stage: Variants = {
  hidden: {},
  show: { transition: { staggerChildren: 0.07, delayChildren: 0.05 } },
}
const rise: Variants = {
  hidden: { opacity: 0, y: 12 },
  show: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.45, ease: [0.23, 1, 0.32, 1] },
  },
}

function linkIcon(url: string) {
  const scheme = url.trim().toLowerCase()
  if (scheme.startsWith("mailto:")) return Mail
  if (scheme.startsWith("tel:")) return Phone
  return ExternalLink
}

/** Only links the backend would accept are drawn; anything else is skipped. */
function safeHref(url: string) {
  const value = url.trim()
  return /^(https?:\/\/|mailto:|tel:)/i.test(value) ? value : null
}

export type MaintenanceScreenProps = {
  title?: string
  message?: string
  links?: MaintenanceLink[]
  /** Extra controls under the links, such as sign out or administrator sign-in. */
  actions?: ReactNode
  /** Fill the viewport (root pages) instead of the parent. */
  fullScreen?: boolean
  /** A smaller, static rendering for the administrator's preview. */
  preview?: boolean
}

/** The page everyone but platform administrators sees while maintenance mode is on. */
export function MaintenanceScreen({
  title,
  message,
  links = [],
  actions,
  fullScreen = false,
  preview = false,
}: MaintenanceScreenProps) {
  const { t } = useOptionalTranslations()
  const reduce = useReducedMotion() || preview
  const visibleLinks = links
    .map((link) => ({ ...link, href: safeHref(link.url) }))
    .filter((link): link is MaintenanceLink & { href: string } =>
      Boolean(link.href)
    )

  return (
    <main
      role={preview ? undefined : "alert"}
      className={cn(
        "relative isolate flex w-full flex-1 items-center justify-center overflow-hidden bg-background",
        preview ? "px-4 py-8" : "px-6 py-12",
        fullScreen ? "min-h-svh" : !preview && "min-h-full"
      )}
    >
      <motion.div
        variants={stage}
        initial={reduce ? false : "hidden"}
        animate="show"
        className="flex w-full max-w-md flex-col items-center text-center"
      >
        <motion.div variants={rise} className="relative">
          <span
            aria-hidden="true"
            className={cn(
              "absolute inset-0 rounded-full bg-primary/15",
              !reduce && "animate-ping [animation-duration:2.8s]"
            )}
          />
          <span
            aria-hidden="true"
            className={cn(
              "relative flex items-center justify-center rounded-full border bg-card text-primary shadow-xs",
              preview ? "size-14" : "size-20"
            )}
          >
            <motion.span
              className="flex"
              animate={reduce ? undefined : { rotate: [0, -14, 10, -6, 0] }}
              transition={{
                duration: 1.4,
                repeat: Infinity,
                repeatDelay: 2.6,
                ease: "easeInOut",
              }}
            >
              <Wrench className={preview ? "size-6" : "size-8"} />
            </motion.span>
          </span>
        </motion.div>
        <motion.p
          variants={rise}
          className="mt-6 text-xs font-medium tracking-widest text-muted-foreground uppercase"
        >
          {t("Maintenance")}
        </motion.p>
        <motion.h1
          variants={rise}
          className={cn(
            "mt-2 font-semibold text-balance text-foreground",
            preview ? "text-xl" : "text-2xl"
          )}
        >
          {title?.trim() || t("We’ll be right back")}
        </motion.h1>
        <motion.p
          variants={rise}
          className="mt-3 text-sm leading-relaxed text-pretty whitespace-pre-line text-muted-foreground"
        >
          {message?.trim() ||
            t("JustAI is undergoing maintenance. Please check back soon.")}
        </motion.p>
        {visibleLinks.length > 0 && (
          <motion.div
            variants={rise}
            className="mt-6 flex flex-wrap items-center justify-center gap-2"
          >
            {visibleLinks.map((link, index) => {
              const Icon = linkIcon(link.href)
              const external = /^https?:/i.test(link.href)
              return (
                <Button
                  key={`${link.href}-${index}`}
                  variant={index === 0 ? "default" : "outline"}
                  render={
                    <a
                      href={link.href}
                      tabIndex={preview ? -1 : undefined}
                      {...(external
                        ? { target: "_blank", rel: "noopener noreferrer" }
                        : {})}
                    />
                  }
                >
                  <Icon aria-hidden="true" className="size-4" />
                  {link.label || link.href}
                </Button>
              )
            })}
          </motion.div>
        )}
        {actions && (
          <motion.div
            variants={rise}
            className="mt-6 flex flex-wrap items-center justify-center gap-2"
          >
            {actions}
          </motion.div>
        )}
      </motion.div>
    </main>
  )
}
