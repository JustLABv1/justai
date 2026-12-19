"use client"

import { Mic } from "lucide-react"
import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import { useEffect, useState } from "react"

import { ProtocolBrowser } from "@/components/bundestag-protocol-import"
import {
  BundestagWeekCalendar,
  type CalendarSitting,
} from "@/components/bundestag-week-calendar"
import { HelpLink } from "@/components/help-link"
import { useTranslations } from "@/components/locale-provider"
import { Button } from "@/components/panelui/button"
import { Card } from "@/components/panelui/card"
import { Spinner } from "@/components/panelui/spinner"
import { Tabs } from "@/components/panelui/tabs"
import { SectionHeading } from "@/components/section-heading"
import { TopicSubscriptionsButton } from "@/components/topic-subscriptions"
import { VideoTranscriptionLibrary } from "@/components/video-transcription-library"
import { api } from "@/lib/api"

/** Where a new Bundestag recording is set up: the live session wizard. */
const recordSittingPath = "/live-transcription?create=1"

const bundestagTabs = ["sittings", "find", "upcoming"] as const
type BundestagTab = (typeof bundestagTabs)[number]

/**
 * The Bundestag in one place: the sittings recorded or opened from a protocol, with
 * their topics; past debates to find by topic or speaker and open from the official
 * protocols; and the coming sittings to record.
 */
export function BundestagView({ ownerId }: { ownerId: string }) {
  const { t } = useTranslations()
  const router = useRouter()
  const params = useSearchParams()
  const requested = params.get("tab")
  const tab: BundestagTab = bundestagTabs.includes(requested as BundestagTab)
    ? (requested as BundestagTab)
    : "sittings"
  const showTab = (next: BundestagTab) =>
    router.replace(
      next === "sittings" ? "/bundestag" : `/bundestag?tab=${next}`,
      {
        scroll: false,
      }
    )
  return (
    <section
      aria-labelledby="bundestag-title"
      className="mx-auto flex w-full max-w-7xl flex-col gap-6"
    >
      <SectionHeading
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <HelpLink article="user/bundestag" />
            <TopicSubscriptionsButton />
            <Button
              data-justy="bundestag-record"
              render={<Link href={recordSittingPath} />}
            >
              <Mic data-icon="inline-start" /> {t("Record a sitting")}
            </Button>
          </div>
        }
        description={t(
          "Your sittings with their topics, past debates from the official protocols, and the coming sittings."
        )}
        id="bundestag-title"
        title={t("Bundestag")}
      />
      <Tabs
        onValueChange={(value) => showTab(value as BundestagTab)}
        value={tab}
        variant="underline"
      >
        <Tabs.List>
          <Tabs.Trigger value="sittings">{t("My sittings")}</Tabs.Trigger>
          <Tabs.Trigger value="find">{t("Find debates")}</Tabs.Trigger>
          <Tabs.Trigger value="upcoming">{t("Coming sittings")}</Tabs.Trigger>
        </Tabs.List>
        <Tabs.Content className="pt-5" value="sittings">
          <VideoTranscriptionLibrary
            kind="bundestag"
            onCreate={() => showTab("find")}
            ownerId={ownerId}
          />
        </Tabs.Content>
        <Tabs.Content className="pt-5" value="find">
          <Card className="min-w-0 p-5">
            <ProtocolBrowser />
          </Card>
        </Tabs.Content>
        <Tabs.Content className="pt-5" value="upcoming">
          <UpcomingSittings />
        </Tabs.Content>
      </Tabs>
    </section>
  )
}

function useLoaded<T>(path: string) {
  const [state, setState] = useState<{
    data: T | null
    error: string
  } | null>(null)
  useEffect(() => {
    let cancelled = false
    api
      .get<T>(path)
      .then((data) => {
        if (!cancelled) setState({ data, error: "" })
      })
      .catch((caught) => {
        if (!cancelled)
          setState({
            data: null,
            error: caught instanceof Error ? caught.message : "",
          })
      })
    return () => {
      cancelled = true
    }
  }, [path])
  return state
}

/** The sittings of the published plan that are still to come, as a week. */
function UpcomingSittings() {
  const { t } = useTranslations()
  const state = useLoaded<{ sittings: CalendarSitting[] }>(
    "/api/v1/transcription/bundestag/upcoming"
  )
  const sittings = state?.data?.sittings.slice(0, 6) ?? []
  if (state === null)
    return (
      <p className="flex items-center gap-2 text-sm text-muted-foreground">
        <Spinner /> {t("Loading the plan…")}
      </p>
    )
  if (state.error)
    return (
      <p className="text-sm text-muted-foreground">
        {t("The plan of the coming sittings could not be loaded.")}
      </p>
    )
  if (sittings.length === 0)
    return (
      <p className="text-sm text-muted-foreground">
        {t("No sitting is planned at the moment.")}
      </p>
    )
  return <BundestagWeekCalendar sittings={sittings} />
}
