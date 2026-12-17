"use client"

import { PlugZap } from "lucide-react"
import { useEffect, useState } from "react"

import { useTranslations } from "@/components/locale-provider"
import { Badge } from "@/components/panelui/badge"
import { Button } from "@/components/panelui/button"
import { Field } from "@/components/panelui/field"
import { Frame } from "@/components/panelui/frame"
import { Input } from "@/components/panelui/input"
import { Spinner } from "@/components/panelui/spinner"
import { Switch } from "@/components/panelui/switch"
import { api } from "@/lib/api"
import { notifyError, notifySuccess } from "@/lib/feedback"
import { PlatformStreamRelays } from "@/components/platform-stream-relays"

export type ServiceName = "code_runner" | "meeting_bot"

export type ServiceSettings = {
  service: ServiceName
  enabled: boolean
  url: string
  tokenSet: boolean
  fromConfig: boolean
  lastTestedAt?: string
  lastError?: string
}

const serviceText: Record<
  ServiceName,
  { title: string; description: string; variables: string; placeholder: string }
> = {
  code_runner: {
    title: "Code runner",
    description:
      "Runs Python for the run_code chat tool in an isolated sandbox. Without it, the tool is not offered.",
    variables: "JUSTAI_CODE_RUNNER_URL / JUSTAI_CODE_RUNNER_TOKEN",
    placeholder: "http://justai-code-runner:8090",
  },
  meeting_bot: {
    title: "Meeting bot",
    description:
      "Joins online meetings automatically and sends their audio to live transcription. Without it, meetings can only be recorded by sharing a tab.",
    variables: "JUSTAI_MEETING_BOT_URL / JUSTAI_MEETING_BOT_TOKEN",
    placeholder: "http://justai-meeting-bot:8095",
  },
}

/**
 * Connections to JustAI's own helper services. Values pinned in the server
 * configuration are shown read-only.
 */
export function PlatformServicesView() {
  const { t } = useTranslations()
  const [services, setServices] = useState<ServiceSettings[] | null>(null)

  useEffect(() => {
    let cancelled = false
    void api
      .get<{ services: ServiceSettings[] }>("/api/v1/admin/services")
      .then((result) => {
        if (!cancelled) setServices(result.services)
      })
      .catch((caught) =>
        notifyError(t("Services could not be loaded."), caught, t("Try again."))
      )
    return () => {
      cancelled = true
    }
  }, [t])

  if (!services) {
    return (
      <p className="flex items-center gap-2 text-sm text-muted-foreground">
        <Spinner /> {t("Loading…")}
      </p>
    )
  }

  return (
    <div className="flex flex-col gap-5">
      {services.map((service) => (
        <ServiceFrame
          key={service.service}
          initial={service}
          onSaved={(saved) =>
            setServices((current) =>
              (current ?? []).map((item) =>
                item.service === saved.service ? saved : item
              )
            )
          }
        />
      ))}
      <PlatformStreamRelays />
    </div>
  )
}

function ServiceFrame({
  initial,
  onSaved,
}: {
  initial: ServiceSettings
  onSaved: (saved: ServiceSettings) => void
}) {
  const { t, locale } = useTranslations()
  const [settings, setSettings] = useState(initial)
  const [token, setToken] = useState("")
  const [saving, setSaving] = useState(false)
  const [testing, setTesting] = useState(false)
  const text = serviceText[settings.service]
  const pinned = settings.fromConfig
  const id = `platform-service-${settings.service}`
  const update = (change: Partial<ServiceSettings>) =>
    setSettings({ ...settings, ...change })

  const save = async () => {
    setSaving(true)
    try {
      const result = await api.put<ServiceSettings>(
        `/api/v1/admin/services/${settings.service}`,
        {
          enabled: settings.enabled,
          url: settings.url,
          token: token || undefined,
        }
      )
      setSettings(result)
      setToken("")
      onSaved(result)
      notifySuccess(t("{value0} saved.", { value0: t(text.title) }))
    } catch (caught) {
      notifyError(
        t("{value0} could not be saved.", { value0: t(text.title) }),
        caught,
        t("Check the values and try again.")
      )
    } finally {
      setSaving(false)
    }
  }

  const test = async () => {
    setTesting(true)
    try {
      await api.post(`/api/v1/admin/services/${settings.service}/test`)
      notifySuccess(t("{value0} is reachable.", { value0: t(text.title) }))
      update({ lastTestedAt: new Date().toISOString(), lastError: "" })
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : String(caught)
      update({ lastTestedAt: new Date().toISOString(), lastError: message })
      notifyError(t("The connection test failed."), caught, message)
    } finally {
      setTesting(false)
    }
  }

  const time = new Intl.DateTimeFormat(locale, {
    dateStyle: "short",
    timeStyle: "short",
  })

  return (
    <Frame>
      <Frame.Header>
        <Frame.Title>{t(text.title)}</Frame.Title>
        <Frame.Description>{t(text.description)}</Frame.Description>
      </Frame.Header>
      {pinned ? (
        <Frame.Panel className="p-4">
          <p className="text-sm text-muted-foreground">
            {t(
              "Set by the server configuration (config.yaml or {value0}). Change it there; it takes precedence over this page.",
              { value0: text.variables }
            )}
          </p>
        </Frame.Panel>
      ) : null}
      <Frame.Panel>
        <Frame.Row className="gap-5 py-4">
          <Frame.Content>
            <Frame.Title as="p">
              <label className="cursor-pointer" htmlFor={id}>
                {t("Use this service")}
              </label>
            </Frame.Title>
          </Frame.Content>
          <Frame.Actions>
            <Switch
              checked={settings.enabled}
              disabled={pinned || saving}
              id={id}
              onCheckedChange={(checked) => update({ enabled: checked })}
              size="sm"
            />
          </Frame.Actions>
        </Frame.Row>
        <div className="grid gap-4 p-4 sm:grid-cols-2">
          <Field disabled={pinned || saving}>
            <Field.Label>{t("Address")}</Field.Label>
            <Input
              autoComplete="off"
              onChange={(event) => update({ url: event.target.value })}
              placeholder={text.placeholder}
              type="url"
              value={settings.url}
            />
          </Field>
          <Field disabled={pinned || saving}>
            <Field.Label>{t("Service token")}</Field.Label>
            <Input
              autoComplete="new-password"
              onChange={(event) => setToken(event.target.value)}
              placeholder={
                settings.tokenSet ? t("Leave blank to preserve") : ""
              }
              type="password"
              value={token}
            />
            <Field.Description>
              {t(
                "The same token the service is started with, at least 16 characters."
              )}
            </Field.Description>
          </Field>
        </div>
      </Frame.Panel>
      <Frame.Footer className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 flex-wrap items-center gap-2 text-xs text-muted-foreground">
          {settings.lastTestedAt ? (
            settings.lastError ? (
              <>
                <Badge variant="destructive">{t("Test failed")}</Badge>
                <span className="break-all">{settings.lastError}</span>
              </>
            ) : (
              <>
                <Badge variant="success">{t("Test passed")}</Badge>
                <span>{time.format(new Date(settings.lastTestedAt))}</span>
              </>
            )
          ) : null}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            disabled={testing || saving || (!pinned && !initial.enabled)}
            loading={testing}
            onClick={() => void test()}
            variant="outline"
          >
            <PlugZap data-icon="inline-start" />
            {t("Test connection")}
          </Button>
          {!pinned ? (
            <Button
              disabled={saving || testing}
              loading={saving}
              onClick={() => void save()}
            >
              {t(saving ? "Saving…" : "Save")}
            </Button>
          ) : null}
        </div>
      </Frame.Footer>
    </Frame>
  )
}
