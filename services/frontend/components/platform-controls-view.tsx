"use client"
import { VoiceSettings } from "@/components/voice-controls"
import { useTranslations } from "@/components/locale-provider"
import { Button } from "@/components/panelui/button"
import { Field } from "@/components/panelui/field"
import { Frame } from "@/components/panelui/frame"
import { Switch } from "@/components/panelui/switch"
import { Textarea } from "@/components/panelui/textarea"
import { Input } from "@/components/panelui/input"
import { MaintenanceScreen } from "@/components/maintenance-screen"
import { Plus, Trash2 } from "lucide-react"
import type { MaintenanceLink, PlatformSettings } from "@/lib/types"
export type PlatformControlKey = Exclude<
  keyof PlatformSettings,
  | "maintenanceMessage"
  | "maintenanceEnabled"
  | "maintenanceTitle"
  | "maintenanceLinks"
  | "updatedAt"
>
/** Matches what the backend accepts for a maintenance link. */
const MAX_MAINTENANCE_LINKS = 6
export function maintenanceLinkError(link: MaintenanceLink) {
  const url = link.url.trim()
  if (!url && !link.label.trim()) return null
  if (!url) return "Add a URL for this link."
  if (/^https?:\/\/[^/\s]+/i.test(url) || /^(mailto|tel):\S+/i.test(url)) {
    return null
  }
  return "Use an http(s), mailto: or tel: address."
}
export function PlatformControlsView({
  settings,
  savingMaintenance,
  savingControl,
  onChange,
  onToggle,
  onToggleMaintenance,
  onSave,
}: {
  settings: PlatformSettings
  savingMaintenance: boolean
  savingControl: PlatformControlKey | null
  onChange: (settings: PlatformSettings) => void
  onToggle: (key: PlatformControlKey, value: boolean) => void
  onToggleMaintenance: (enabled: boolean) => void
  onSave: () => void
}) {
  const { t } = useTranslations()
  const links = settings.maintenanceLinks ?? []
  const linksInvalid = links.some((link) => maintenanceLinkError(link) !== null)
  const setLinks = (maintenanceLinks: MaintenanceLink[]) =>
    onChange({ ...settings, maintenanceLinks })
  const updateLink = (index: number, patch: Partial<MaintenanceLink>) =>
    setLinks(
      links.map((link, item) => (item === index ? { ...link, ...patch } : link))
    )

  const controls: Array<[PlatformControlKey, string, string]> = [
    ["loginEnabled", "Login", "Allow existing users to sign in."],
    [
      "localAuthEnabled",
      "Local password auth",
      "Allow password login and password account creation.",
    ],
    ["signupEnabled", "Signup", "Allow new password and OIDC provisioning."],
    ["aiEnabled", "AI chat", "Allow model requests and text chat."],
    [
      "agentsEnabled",
      "Agents",
      "Allow agent runs, delegation, and workflow scheduling.",
    ],
    ["voiceEnabled", "Voice", "Allow realtime voice and speech synthesis."],
    [
      "transcriptionEnabled",
      "Transcription",
      "Allow rooms, capture, and processing.",
    ],
    ["mcpEnabled", "MCP", "Allow MCP discovery, attachment, and execution."],
    [
      "knowledgeEnabled",
      "Knowledge",
      "Allow source upload, indexing, and retrieval.",
    ],
    [
      "attachmentsEnabled",
      "Attachments",
      "Allow file, URL, and text attachments.",
    ],
    [
      "bundestagEnabled",
      "Bundestag",
      "Past sittings from the official plenary protocols, debate search, matching recorded sittings with their protocols, and topic subscriptions. Fetches public data from bundestag.de while enabled.",
    ],
    [
      "chatgptEnabled",
      "ChatGPT plan",
      "Let people connect their own ChatGPT plan as a personal model endpoint through Sign in with ChatGPT. Turning this off stops all ChatGPT endpoints without deleting them.",
    ],
    [
      "apiAccessEnabled",
      "API access",
      "Let people create personal API tokens and use the OpenAI-compatible API from scripts and tools. Requests count toward their usage limits. Turning this off stops all tokens without deleting them.",
    ],
  ]
  return (
    <div className="flex flex-col gap-5">
      <p className="text-xs text-muted-foreground">
        {t(
          "Feature changes are saved automatically and apply across the platform."
        )}
      </p>
      {[
        {
          title: "Access & registration",
          description: "Control how people sign in and create accounts.",
          keys: ["loginEnabled", "localAuthEnabled", "signupEnabled"],
        },
        {
          title: "AI & processing",
          description: "Choose which AI and processing features are available.",
          keys: [
            "aiEnabled",
            "agentsEnabled",
            "voiceEnabled",
            "transcriptionEnabled",
          ],
        },
        {
          title: "Tools & content",
          description:
            "Control access to integrations, knowledge, and attachments.",
          keys: ["mcpEnabled", "knowledgeEnabled", "attachmentsEnabled"],
        },
        {
          title: "Optional modules",
          description:
            "Features for particular uses. They are off until you turn them on.",
          keys: ["bundestagEnabled", "chatgptEnabled", "apiAccessEnabled"],
        },
      ].map((group) => (
        <Frame key={group.title}>
          <Frame.Header>
            <Frame.Title>{t(group.title)}</Frame.Title>
            <Frame.Description>{t(group.description)}</Frame.Description>
          </Frame.Header>
          <Frame.Panel>
            {controls
              .filter(([key]) => group.keys.includes(key))
              .map(([key, label, description]) => (
                <Frame.Row key={key} className="gap-5 py-4">
                  <Frame.Content>
                    <Frame.Title as="p">
                      <label
                        className="cursor-pointer"
                        htmlFor={`platform-control-${key}`}
                      >
                        {t(label)}
                      </label>
                    </Frame.Title>
                    <Frame.Description
                      id={`platform-control-${key}-description`}
                      className="overflow-visible! text-clip! whitespace-normal!"
                    >
                      {t(description)}
                    </Frame.Description>
                  </Frame.Content>
                  <Frame.Actions>
                    <Switch
                      size="sm"
                      checked={Boolean(settings[key])}
                      disabled={savingControl !== null || savingMaintenance}
                      pending={savingControl === key}
                      id={`platform-control-${key}`}
                      aria-describedby={`platform-control-${key}-description`}
                      onCheckedChange={(checked) => onToggle(key, checked)}
                    />
                  </Frame.Actions>
                </Frame.Row>
              ))}
          </Frame.Panel>
        </Frame>
      ))}
      <VoiceSettings platform />
      <Frame>
        <Frame.Header>
          <Frame.Title>{t("Maintenance mode")}</Frame.Title>
          <Frame.Description>
            {t(
              "Replace JustAI with a maintenance page for everyone except platform administrators."
            )}
          </Frame.Description>
        </Frame.Header>
        <Frame.Panel>
          <Frame.Row className="gap-5 py-4">
            <Frame.Content>
              <Frame.Title as="p">
                <label
                  className="cursor-pointer"
                  htmlFor="platform-control-maintenanceEnabled"
                >
                  {t("Show maintenance page")}
                </label>
              </Frame.Title>
              <Frame.Description
                id="platform-control-maintenanceEnabled-description"
                className="overflow-visible! text-clip! whitespace-normal!"
              >
                {t(
                  settings.maintenanceEnabled
                    ? "On: users see the page below and cannot sign in. You can keep working."
                    : "Off: turning it on publishes the page below, including unsaved changes."
                )}
              </Frame.Description>
            </Frame.Content>
            <Frame.Actions>
              <Switch
                size="sm"
                checked={settings.maintenanceEnabled}
                disabled={
                  savingControl !== null || savingMaintenance || linksInvalid
                }
                pending={savingMaintenance}
                id="platform-control-maintenanceEnabled"
                aria-describedby="platform-control-maintenanceEnabled-description"
                onCheckedChange={(checked) => onToggleMaintenance(checked)}
              />
            </Frame.Actions>
          </Frame.Row>
          <div className="grid gap-6 p-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
            <div className="flex min-w-0 flex-col gap-5">
              <Field disabled={savingMaintenance}>
                <Field.Label>{t("Title")}</Field.Label>
                <Input
                  maxLength={120}
                  disabled={savingMaintenance}
                  placeholder={t("We’ll be right back")}
                  value={settings.maintenanceTitle}
                  onChange={(event) =>
                    onChange({
                      ...settings,
                      maintenanceTitle: event.target.value,
                    })
                  }
                />
              </Field>
              <Field disabled={savingMaintenance}>
                <Field.Label>{t("Message")}</Field.Label>
                <Textarea
                  minRows={3}
                  maxRows={8}
                  maxLength={4000}
                  disabled={savingMaintenance}
                  onChange={(event) =>
                    onChange({
                      ...settings,
                      maintenanceMessage: event.target.value,
                    })
                  }
                  placeholder={t("We’re performing maintenance…")}
                  value={settings.maintenanceMessage}
                />
                <Field.Description>
                  {t("Also shown to anyone who hits a disabled capability.")}
                </Field.Description>
              </Field>
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-sm font-medium">{t("Links")}</span>
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={
                      savingMaintenance || links.length >= MAX_MAINTENANCE_LINKS
                    }
                    onClick={() => setLinks([...links, { label: "", url: "" }])}
                  >
                    <Plus aria-hidden="true" className="size-4" />
                    {t("Add link")}
                  </Button>
                </div>
                {links.length === 0 ? (
                  <p className="text-xs text-muted-foreground">
                    {t(
                      "Add a status page, a support address or anything else people should reach while JustAI is down."
                    )}
                  </p>
                ) : (
                  <ul className="flex flex-col gap-2">
                    {links.map((link, index) => {
                      const linkError = maintenanceLinkError(link)
                      return (
                        <li key={index} className="flex flex-col gap-1">
                          <div className="flex items-start gap-2">
                            <Input
                              aria-label={t("Link label")}
                              className="w-[38%] min-w-0"
                              maxLength={80}
                              disabled={savingMaintenance}
                              placeholder={t("Status page")}
                              value={link.label}
                              onChange={(event) =>
                                updateLink(index, { label: event.target.value })
                              }
                            />
                            <Input
                              aria-label={t("Link URL")}
                              aria-invalid={linkError ? true : undefined}
                              className="min-w-0 flex-1"
                              inputMode="url"
                              disabled={savingMaintenance}
                              placeholder="https://status.example.com"
                              value={link.url}
                              onChange={(event) =>
                                updateLink(index, { url: event.target.value })
                              }
                            />
                            <Button
                              aria-label={t("Remove link")}
                              size="icon"
                              variant="ghost"
                              disabled={savingMaintenance}
                              onClick={() =>
                                setLinks(
                                  links.filter((_, item) => item !== index)
                                )
                              }
                            >
                              <Trash2 aria-hidden="true" className="size-4" />
                            </Button>
                          </div>
                          {linkError && (
                            <p className="text-xs text-destructive">
                              {t(linkError)}
                            </p>
                          )}
                        </li>
                      )
                    })}
                  </ul>
                )}
              </div>
            </div>
            <div className="flex min-w-0 flex-col gap-2">
              <span className="text-sm font-medium">{t("Preview")}</span>
              <div
                aria-hidden="true"
                className="pointer-events-none flex min-h-72 flex-1 overflow-hidden rounded-xl bg-muted/40 select-none"
              >
                <MaintenanceScreen
                  preview
                  title={settings.maintenanceTitle}
                  message={settings.maintenanceMessage}
                  links={links}
                />
              </div>
            </div>
          </div>
        </Frame.Panel>
        <Frame.Footer className="flex justify-end">
          <Button
            disabled={
              savingMaintenance || savingControl !== null || linksInvalid
            }
            loading={savingMaintenance}
            onClick={onSave}
          >
            {t(savingMaintenance ? "Saving…" : "Save maintenance page")}
          </Button>
        </Frame.Footer>
      </Frame>
    </div>
  )
}
