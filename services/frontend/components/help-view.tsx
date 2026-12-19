"use client"

import {
  BookOpen,
  Building2,
  ChevronLeft,
  ChevronRight,
  Footprints,
  Search,
  ShieldCheck,
} from "lucide-react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import {
  Children,
  isValidElement,
  useEffect,
  useMemo,
  useState,
  type ComponentPropsWithoutRef,
  type ReactNode,
} from "react"
import ReactMarkdown, { type Components } from "react-markdown"
import remarkGfm from "remark-gfm"

import { useTranslations } from "@/components/locale-provider"
import { Badge } from "@/components/panelui/badge"
import { Button } from "@/components/panelui/button"
import { Card } from "@/components/panelui/card"
import { Input } from "@/components/panelui/input"
import { Spinner } from "@/components/panelui/spinner"
import { useJustyTour } from "@/components/justy-state"
import { SectionHeading } from "@/components/section-heading"
import { SettingsLayout } from "@/components/ui/settings-layout"
import { useWhatsNew, WhatsNewIcon } from "@/components/whats-new"
import {
  findHelpArticle,
  headingAnchor,
  helpContentURL,
  helpPath,
  visibleHelpArticles,
  visibleHelpSections,
  type HelpArticle,
  type HelpAudience,
  type HelpSectionId,
} from "@/lib/help-articles"
import { searchHelp } from "@/lib/help-search"
import type { JustyTour } from "@/lib/justy-tours"
import { useJustySettings } from "@/lib/mascot-preference"
import type { Locale } from "@/lib/i18n/locale"
import { cn } from "@/lib/utils"

const sectionIcons: Record<HelpSectionId, typeof BookOpen> = {
  user: BookOpen,
  owner: Building2,
  admin: ShieldCheck,
}

/** The help: an index of the sections this person may see, or one article. */
export function HelpView({
  articleId,
  audience,
  tours,
}: {
  articleId: string | null
  audience: HelpAudience
  tours: JustyTour[]
}) {
  const { t } = useTranslations()
  const { start } = useJustyTour()
  const justy = useJustySettings()
  const router = useRouter()
  const sections = visibleHelpSections(audience)
  const articles = visibleHelpArticles(audience)
  const article = articleId
    ? articles.find((item) => item.id === articleId)
    : undefined
  const articleTours = tours.filter((item) => item.article === articleId)

  if (!articleId) {
    return (
      <section
        aria-labelledby="help-title"
        className="mx-auto flex w-full max-w-5xl flex-col gap-6"
      >
        <SectionHeading
          actions={<WhatsNewButton />}
          description={t(
            "Guides for everything you can do in JustAI, for your role."
          )}
          id="help-title"
          title={t("Help")}
        />
        <HelpSearch articles={articles}>
          {sections.map((section) => {
            const Icon = sectionIcons[section.id]
            const items = articles.filter((item) => item.section === section.id)
            return (
              <Card className="gap-0 p-0" key={section.id}>
                <div className="flex items-start gap-3 p-4 pb-2">
                  <span className="grid size-9 shrink-0 place-items-center rounded-md bg-primary/10 text-primary">
                    <Icon aria-hidden="true" className="size-4" />
                  </span>
                  <div className="min-w-0">
                    <h2 className="font-semibold">{t(section.title)}</h2>
                    <p className="text-sm text-muted-foreground">
                      {t(section.description)}
                    </p>
                  </div>
                </div>
                <ul className="grid gap-1 p-2 pt-0 sm:grid-cols-2">
                  {items.map((item) => (
                    <li key={item.id}>
                      <Link
                        className="flex h-full flex-col gap-0.5 rounded-lg px-3 py-2.5 text-sm outline-none hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring"
                        href={helpPath(item.id)}
                      >
                        <span className="font-medium">{t(item.title)}</span>
                        <span className="text-xs text-muted-foreground">
                          {t(item.summary)}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </Card>
            )
          })}
        </HelpSearch>
      </section>
    )
  }

  const groups = sections.map((section) => ({
    label: t(section.title),
    items: articles
      .filter((item) => item.section === section.id)
      .map((item) => ({
        id: item.id,
        label: t(item.title),
        icon: sectionIcons[section.id],
      })),
  }))
  const index = article ? articles.indexOf(article) : -1
  const previous = index > 0 ? articles[index - 1] : undefined
  const next =
    index >= 0 && index < articles.length - 1 ? articles[index + 1] : undefined

  return (
    <section className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <SectionHeading
        eyebrow={
          <Link
            className="inline-flex items-center gap-1 text-muted-foreground hover:text-foreground"
            href={helpPath()}
          >
            <ChevronLeft aria-hidden="true" className="size-3.5" />
            {t("All help topics")}
          </Link>
        }
        title={t("Help")}
      />
      <SettingsLayout
        groups={groups}
        hideHeading
        label={t("Help topics")}
        onValueChange={(id) => router.push(helpPath(id))}
        value={articleId}
      >
        {article ? (
          <>
            {articleTours.length > 0 && justy.enabled && (
              <div className="mb-5 flex flex-wrap gap-2">
                {articleTours.map((tour) => (
                  <Button
                    key={tour.id}
                    onClick={() => start(tour)}
                    variant="outline"
                  >
                    <Footprints data-icon="inline-start" />
                    {t("Let Justy show you")}
                    {articleTours.length > 1 && `: ${t(tour.title)}`}
                  </Button>
                ))}
              </div>
            )}
            <HelpArticleContent articleId={article.id} />
            <nav
              aria-label={t("More help topics")}
              className="flex flex-wrap justify-between gap-3 pt-4"
            >
              {previous ? (
                <Button
                  render={<Link href={helpPath(previous.id)} />}
                  variant="ghost"
                >
                  <ChevronLeft data-icon="inline-start" /> {t(previous.title)}
                </Button>
              ) : (
                <span />
              )}
              {next ? (
                <Button
                  render={<Link href={helpPath(next.id)} />}
                  variant="ghost"
                >
                  {t(next.title)} <ChevronRight data-icon="inline-end" />
                </Button>
              ) : null}
            </nav>
          </>
        ) : (
          <Card className="p-5 text-sm text-muted-foreground">
            {findHelpArticle(articleId)
              ? t("This help topic is not available for your role.")
              : t("This help topic does not exist.")}{" "}
            <Link className="text-foreground underline" href={helpPath()}>
              {t("All help topics")}
            </Link>
          </Card>
        )}
      </SettingsLayout>
    </section>
  )
}

/** Opens "What's new", which the sidebar lists only while something is unread. */
function WhatsNewButton() {
  const { t } = useTranslations()
  const { unread, open } = useWhatsNew()
  return (
    <Button onClick={open} variant="outline">
      <WhatsNewIcon data-icon="inline-start" />
      {t("What's new")}
      {unread > 0 ? (
        <Badge size="sm" variant="success">
          {unread}
        </Badge>
      ) : null}
    </Button>
  )
}

/**
 * A search field over the articles this person may see. While empty it shows
 * `children` (the index); once something is typed it loads every article and
 * searches titles, summaries, headings and text.
 */
function HelpSearch({
  articles,
  children,
}: {
  articles: HelpArticle[]
  children: ReactNode
}) {
  const { t, locale } = useTranslations()
  const [query, setQuery] = useState("")
  const [loaded, setLoaded] = useState<{
    locale: Locale
    contents: Record<string, string>
  } | null>(null)
  const [loading, setLoading] = useState<Locale | null>(null)
  const contents = loaded?.locale === locale ? loaded.contents : null

  const startLoading = () => {
    if (contents || loading === locale) return
    setLoading(locale)
    void Promise.all(
      articles.map(async (article) => {
        try {
          return [article.id, await loadArticle(locale, article.id)] as const
        } catch {
          return [article.id, ""] as const
        }
      })
    ).then((entries) => {
      setLoaded({ locale, contents: Object.fromEntries(entries) })
      setLoading(null)
    })
  }

  const hits = useMemo(
    () =>
      searchHelp(
        articles.map((article) => ({
          id: article.id,
          title: t(article.title),
          summary: t(article.summary),
          markdown: contents?.[article.id],
        })),
        query
      ),
    [articles, contents, query, t]
  )
  const searching = query.trim() !== ""

  return (
    <>
      <Input.Group>
        <Input.Addon>
          <Search aria-hidden="true" />
        </Input.Addon>
        <Input
          aria-label={t("Search help")}
          onChange={(event) => {
            setQuery(event.target.value)
            if (event.target.value.trim()) startLoading()
          }}
          onFocus={startLoading}
          onKeyDown={(event) => {
            if (event.key === "Escape") setQuery("")
          }}
          placeholder={t("Search help, e.g. Git, tokens or speakers")}
          type="search"
          value={query}
        />
      </Input.Group>
      {!searching ? (
        children
      ) : (
        <Card className="gap-0 p-0">
          <p
            aria-live="polite"
            className="px-4 pt-4 pb-2 text-sm text-muted-foreground"
          >
            {hits.length === 0
              ? contents
                ? t("No help topic matches “{value0}”.", {
                    value0: query.trim(),
                  })
                : t("Searching…")
              : t("{value0} matching help topics", {
                  value0: hits.length.toLocaleString(locale),
                })}
          </p>
          {hits.length > 0 && (
            <ul className="flex flex-col gap-1 p-2 pt-0">
              {hits.map((hit) => (
                <li key={hit.id}>
                  <Link
                    className="flex flex-col gap-0.5 rounded-lg px-3 py-2.5 text-sm outline-none hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring"
                    href={helpPath(hit.id)}
                  >
                    <span className="font-medium">{hit.title}</span>
                    <span className="text-xs text-muted-foreground">
                      {hit.summary}
                    </span>
                  </Link>
                  {hit.sections.some((section) => section.anchor) && (
                    <ul className="mb-1 ml-3 flex flex-col border-l pl-2">
                      {hit.sections
                        .filter((section) => section.anchor)
                        .map((section) => (
                          <li key={section.anchor}>
                            <Link
                              className="flex flex-col gap-0.5 rounded-md px-2 py-1.5 text-xs outline-none hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring"
                              href={helpPath(hit.id, section.anchor)}
                            >
                              <span className="font-medium">
                                {section.heading}
                              </span>
                              {section.snippet && (
                                <span className="line-clamp-2 text-muted-foreground">
                                  {section.snippet}
                                </span>
                              )}
                            </Link>
                          </li>
                        ))}
                    </ul>
                  )}
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}
    </>
  )
}

const contentCache = new Map<string, string>()

async function loadArticle(locale: Locale, articleId: string) {
  const url = helpContentURL(locale, articleId)
  const cached = contentCache.get(url)
  if (cached !== undefined) return cached
  let response = await fetch(url)
  // An article not translated yet falls back to English.
  if (response.status === 404 && locale !== "en") {
    response = await fetch(helpContentURL("en", articleId))
  }
  if (!response.ok) throw new Error(String(response.status))
  const text = await response.text()
  contentCache.set(url, text)
  return text
}

function HelpArticleContent({ articleId }: { articleId: string }) {
  const { t, locale } = useTranslations()
  const [attempt, setAttempt] = useState(0)
  const [state, setState] = useState<{
    key: string
    content: string | null
    failed: boolean
  } | null>(null)
  const key = `${locale}/${articleId}/${attempt}`

  useEffect(() => {
    let cancelled = false
    loadArticle(locale, articleId)
      .then((content) => {
        if (!cancelled) setState({ key, content, failed: false })
      })
      .catch(() => {
        if (!cancelled) setState({ key, content: null, failed: true })
      })
    return () => {
      cancelled = true
    }
  }, [articleId, key, locale])

  const current = state?.key === key ? state : null

  // Opened at a heading (for example from a "?" on another page): go there once
  // the article is on screen.
  useEffect(() => {
    if (!current?.content) return
    const id = decodeURIComponent(window.location.hash.slice(1))
    if (id) document.getElementById(id)?.scrollIntoView({ block: "start" })
    else window.scrollTo({ top: 0 })
  }, [current?.content])

  if (!current) {
    return (
      <p className="flex items-center gap-2 text-sm text-muted-foreground">
        <Spinner /> {t("Loading…")}
      </p>
    )
  }
  if (current.failed || current.content === null) {
    return (
      <Card className="flex flex-wrap items-center gap-3 p-5 text-sm">
        <span className="text-muted-foreground">
          {t("This help topic could not be loaded.")}
        </span>
        <Button
          onClick={() => setAttempt((value) => value + 1)}
          size="sm"
          variant="secondary"
        >
          {t("Try again")}
        </Button>
      </Card>
    )
  }
  return <HelpMarkdown content={current.content} />
}

/** Text of rendered Markdown children, for anchors. */
function textOf(children: ReactNode): string {
  return Children.toArray(children)
    .map((child) =>
      typeof child === "string" || typeof child === "number"
        ? String(child)
        : isValidElement<{ children?: ReactNode }>(child)
          ? textOf(child.props.children)
          : ""
    )
    .join("")
}

/** Drops a trailing "{#anchor}" from a heading's last text child. */
function withoutAnchor(children: ReactNode): ReactNode {
  const items = Children.toArray(children)
  const last = items[items.length - 1]
  if (typeof last === "string") {
    items[items.length - 1] = last.replace(/\s*\{#[a-z0-9-]+\}\s*$/, "")
  }
  return items
}

function heading(level: 1 | 2 | 3 | 4, className: string) {
  const Tag = `h${level}` as const
  function Heading({ children }: ComponentPropsWithoutRef<"h2">) {
    const { id } = headingAnchor(textOf(children))
    return (
      <Tag className={cn("scroll-mt-20", className)} id={id}>
        {withoutAnchor(children)}
      </Tag>
    )
  }
  return Heading
}

function HelpAnchor({ href = "", children }: ComponentPropsWithoutRef<"a">) {
  const className =
    "font-medium text-primary underline-offset-4 hover:underline"
  if (href.startsWith("/") || href.startsWith("#")) {
    return (
      <Link className={className} href={href}>
        {children}
      </Link>
    )
  }
  return (
    <a className={className} href={href} rel="noreferrer" target="_blank">
      {children}
    </a>
  )
}

const markdownComponents: Components = {
  h1: heading(1, "text-2xl font-semibold tracking-tight"),
  h2: heading(2, "mt-6 text-lg font-semibold tracking-tight"),
  h3: heading(3, "mt-4 text-base font-semibold"),
  h4: heading(4, "mt-3 text-sm font-semibold"),
  p: ({ children }) => <p className="leading-relaxed">{children}</p>,
  a: HelpAnchor,
  ul: ({ children }) => (
    <ul className="flex list-disc flex-col gap-1 pl-5">{children}</ul>
  ),
  ol: ({ children }) => (
    <ol className="flex list-decimal flex-col gap-1 pl-5">{children}</ol>
  ),
  li: ({ children }) => <li className="pl-1 leading-relaxed">{children}</li>,
  blockquote: ({ children }) => (
    <blockquote className="flex flex-col gap-2 rounded-lg bg-muted/50 px-4 py-3 text-muted-foreground">
      {children}
    </blockquote>
  ),
  code: ({ children }) => (
    <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-[0.85em]">
      {children}
    </code>
  ),
  pre: ({ children }) => (
    <pre className="overflow-x-auto rounded-lg bg-muted p-3 text-xs [&_code]:bg-transparent [&_code]:p-0">
      {children}
    </pre>
  ),
  table: ({ children }) => (
    <div className="overflow-x-auto rounded-lg bg-muted/30">
      <table className="w-full border-collapse text-left text-sm">
        {children}
      </table>
    </div>
  ),
  thead: ({ children }) => <thead className="bg-muted/50">{children}</thead>,
  th: ({ children, style }) => (
    <th className="px-3 py-2 font-medium" style={style}>
      {children}
    </th>
  ),
  td: ({ children, style }) => (
    <td className="border-t border-border/60 px-3 py-2 align-top" style={style}>
      {children}
    </td>
  ),
  hr: () => <hr className="border-border/60" />,
}

/** A help article. Headings carry anchors, so "?" links can open a section. */
export function HelpMarkdown({ content }: { content: string }) {
  const toc = useMemo(
    () =>
      content
        .split("\n")
        .filter((line) => line.startsWith("## "))
        .map((line) => headingAnchor(line.slice(3))),
    [content]
  )
  const { t } = useTranslations()
  return (
    <div className="flex min-w-0 gap-10">
      <article className="flex max-w-3xl min-w-0 flex-1 flex-col gap-3 text-sm">
        <ReactMarkdown
          components={markdownComponents}
          remarkPlugins={[remarkGfm]}
        >
          {content}
        </ReactMarkdown>
      </article>
      {toc.length > 2 ? (
        <nav
          aria-label={t("On this page")}
          className="sticky top-4 hidden w-48 shrink-0 self-start 2xl:block"
        >
          <p className="pb-2 text-[11px] font-medium tracking-[0.12em] text-muted-foreground/80 uppercase">
            {t("On this page")}
          </p>
          <ul className="flex flex-col gap-1.5 text-xs">
            {toc.map((item) => (
              <li key={item.id}>
                <a
                  className="text-muted-foreground hover:text-foreground"
                  href={`#${item.id}`}
                >
                  {item.text}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      ) : null}
    </div>
  )
}
