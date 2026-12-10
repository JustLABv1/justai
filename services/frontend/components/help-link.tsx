"use client"

import { CircleHelp } from "lucide-react"
import Link from "next/link"

import { useTranslations } from "@/components/locale-provider"
import { Button } from "@/components/panelui/button"
import { helpPath } from "@/lib/help-articles"

/** A small "?" that opens the help article about the page it sits on. */
export function HelpLink({
  article,
  anchor,
  className,
  size = "icon",
}: {
  article: string
  anchor?: string
  className?: string
  size?: "icon" | "icon-sm"
}) {
  const { t } = useTranslations()
  return (
    <Button
      aria-label={t("Help for this page")}
      className={className}
      render={<Link href={helpPath(article, anchor)} />}
      size={size}
      title={t("Help for this page")}
      variant="ghost"
    >
      <CircleHelp aria-hidden="true" />
    </Button>
  )
}
