"use client"

import { Megaphone01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { ArrowRight, BookOpen } from "lucide-react"
import { useRouter } from "next/navigation"
import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react"

import { useTranslations } from "@/components/locale-provider"
import { usePlatformConfig } from "@/components/platform-config"
import { Badge } from "@/components/panelui/badge"
import { Button } from "@/components/panelui/button"
import { NavRail } from "@/components/panelui/nav-rail"
import { Sheet } from "@/components/panelui/sheet"
import { api } from "@/lib/api"
import { helpPath } from "@/lib/help-articles"
import { cn } from "@/lib/utils"
import {
  unreadWhatsNew,
  visibleWhatsNew,
  type WhatsNewState,
} from "@/lib/whats-new"

export function WhatsNewIcon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <HugeiconsIcon
      icon={Megaphone01Icon}
      {...props}
      strokeWidth={Number(props.strokeWidth ?? 1.75)}
    />
  )
}

type WhatsNewContextValue = {
  /** How many visible entries this person has not seen yet. */
  unread: number
  /** Opens the list and marks its entries as read. */
  open: () => void
}

const WhatsNewContext = createContext<WhatsNewContextValue>({
  unread: 0,
  open: () => undefined,
})

export function useWhatsNew() {
  return useContext(WhatsNewContext)
}

/**
 * "What's new": short notes on new features. Holds the read state and the list,
 * so the sidebar (which unmounts on mobile) and the help page can both open it.
 * Opening it marks the entries as read for this account on every device.
 */
export function WhatsNewProvider({
  platformAdmin,
  children,
}: {
  platformAdmin: boolean
  children: ReactNode
}) {
  const { t, locale } = useTranslations()
  const router = useRouter()
  const features = usePlatformConfig().config?.features
  const [open, setOpen] = useState(false)
  const [state, setState] = useState<WhatsNewState | null>(null)
  // The entries that were unread when the list opened stay marked as new
  // while it is open.
  const [highlighted, setHighlighted] = useState<Set<string>>(new Set())

  useEffect(() => {
    let cancelled = false
    api
      .get<WhatsNewState>("/api/v1/whats-new")
      .then((result) => {
        if (!cancelled) setState(result)
      })
      .catch(() => undefined) // without the state nothing is shown as new
    return () => {
      cancelled = true
    }
  }, [])

  const entries = visibleWhatsNew({ platformAdmin, features })
  const unread = unreadWhatsNew(entries, state)

  const openList = () => {
    setHighlighted(new Set(unread.map((entry) => entry.id)))
    setOpen(true)
    if (!state || unread.length === 0) return
    const ids = unread.map((entry) => entry.id)
    setState({ ...state, seenIds: [...state.seenIds, ...ids] })
    void api
      .post<WhatsNewState>("/api/v1/whats-new/seen", { ids })
      .then(setState)
      .catch(() => undefined)
  }

  const go = (href: string) => {
    setOpen(false)
    router.push(href)
  }

  const date = new Intl.DateTimeFormat(locale, {
    dateStyle: "long",
    timeZone: "UTC",
  })

  return (
    <WhatsNewContext.Provider value={{ unread: unread.length, open: openList }}>
      {children}
      <Sheet side="right" open={open} onOpenChange={setOpen}>
        <Sheet.Content className="w-[min(30rem,calc(100vw-2*var(--sheet-gap)))]!">
          <Sheet.Header>
            <Sheet.Title>{t("What's new")}</Sheet.Title>
            <Sheet.Description>
              {t("New features and improvements in JustAI.")}
            </Sheet.Description>
          </Sheet.Header>
          <Sheet.Body>
            {entries.length === 0 ? (
              <p className="rounded-lg bg-muted/40 px-3 py-4 text-sm text-muted-foreground">
                {t("Nothing new right now.")}
              </p>
            ) : (
              <ol className="flex flex-col gap-3">
                {entries.map((entry) => {
                  const isNew = highlighted.has(entry.id)
                  return (
                    <li
                      className={cn(
                        "flex flex-col gap-2 rounded-lg border border-border/60 p-4",
                        isNew && "border-primary/40 bg-primary/5"
                      )}
                      key={entry.id}
                    >
                      <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                        <time dateTime={entry.publishedAt}>
                          {date.format(new Date(`${entry.publishedAt}T00:00Z`))}
                        </time>
                        {isNew ? (
                          <Badge size="sm" variant="success">
                            {t("New")}
                          </Badge>
                        ) : null}
                        {entry.audience === "admin" ? (
                          <Badge size="sm" variant="secondary">
                            {t("For administrators")}
                          </Badge>
                        ) : null}
                      </div>
                      <h3 className="text-sm font-semibold">
                        {t(entry.title)}
                      </h3>
                      <p className="text-sm leading-relaxed text-muted-foreground">
                        {t(entry.summary)}
                      </p>
                      {entry.action || entry.helpArticle ? (
                        <div className="flex flex-wrap gap-1 pt-1">
                          {entry.action ? (
                            <Button
                              onClick={() => go(entry.action!.href)}
                              size="sm"
                              variant="secondary"
                            >
                              {t(entry.action.label)}
                              <ArrowRight data-icon="inline-end" />
                            </Button>
                          ) : null}
                          {entry.helpArticle ? (
                            <Button
                              onClick={() => go(helpPath(entry.helpArticle))}
                              size="sm"
                              variant="ghost"
                            >
                              <BookOpen data-icon="inline-start" />
                              {t("Learn more")}
                            </Button>
                          ) : null}
                        </div>
                      ) : null}
                    </li>
                  )
                })}
              </ol>
            )}
          </Sheet.Body>
        </Sheet.Content>
      </Sheet>
    </WhatsNewContext.Provider>
  )
}

/** The sidebar entry, shown only while there is something new. */
export function WhatsNewNavItem({ onOpened }: { onOpened?: () => void }) {
  const { t } = useTranslations()
  const { unread, open } = useWhatsNew()
  if (unread === 0) return null
  return (
    <NavRail.Item
      icon={<WhatsNewIcon />}
      label={t("What's new, {value0} unread", { value0: unread })}
      onClick={() => {
        onOpened?.()
        open()
      }}
    >
      {t("What's new")}
      <NavRail.Badge>{unread}</NavRail.Badge>
    </NavRail.Item>
  )
}
