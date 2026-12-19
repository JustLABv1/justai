"use client"
import { useJustySignal } from "./justy-state"

import { usePlatformConfig } from "@/components/platform-config"
import { ToastFeedback } from "@/components/toast-feedback"
/* eslint-disable @typescript-eslint/no-explicit-any */

import {
  useTranslations,
  useTranslatedConfig,
} from "@/components/locale-provider"

import { useCallback, useEffect, useState } from "react"
import {
  Activity,
  Archive,
  BarChart3,
  Database,
  Globe2,
  HardDrive,
  KeyRound,
  KeySquare,
  Megaphone,
  Network,
  Plus,
  RefreshCw,
  ScrollText,
  ShieldCheck,
  UsersRound,
  Wrench,
  Mail,
  Server,
  AudioLines,
} from "lucide-react"

import { APIError, api } from "@/lib/api"
import type {
  AdminAnalyticsResponse,
  AdminDashboardResponse,
  AdminTab,
  Endpoint,
  PlatformSettings,
  User,
} from "@/lib/types"
import { notifyError, notifySuccess } from "@/lib/feedback"
import {
  PlatformControlsView,
  type PlatformControlKey,
} from "@/components/platform-controls-view"
import { PlatformWorkspacesView } from "@/components/platform-workspaces-view"
import { PlatformUsersView } from "@/components/platform-users-view"
import { PlatformAuditView } from "@/components/platform-audit-view"
import { PlatformHealthView } from "@/components/platform-health-view"
import { PlatformBackupView } from "@/components/platform-backup-view"
import { PlatformStorageView } from "@/components/platform-storage-view"
import { PlatformAdminDashboard } from "@/components/platform-admin-dashboard"
import { MCPView } from "@/components/mcp-view"
import { EndpointsView } from "@/components/endpoints-view"
import { PlatformAnnouncementsView } from "@/components/platform-announcements-view"
import { PlatformAuthenticationView } from "@/components/platform-authentication-view"
import { PlatformEmailView } from "@/components/platform-email-view"
import { PlatformServicesView } from "@/components/platform-services-view"
import { PlatformTranscriptionView } from "@/components/platform-transcription-view"
import { Page, PageActions, PageTitle } from "@/components/ui/page"
import { HelpLink } from "@/components/help-link"
import {
  SettingsLayout,
  type SettingsNavGroup,
} from "@/components/ui/settings-layout"
import { Button as PanelButton } from "@/components/panelui/button"
import { Alert as PanelAlert } from "@/components/panelui/alert"
import { PlatformAnalyticsView } from "@/components/platform-analytics-view"
import { PlatformAPITokensView } from "@/components/platform-api-tokens-view"
const navGroupMessages: Array<SettingsNavGroup<AdminTab>> = [
  {
    label: "Monitoring",
    items: [
      {
        id: "overview",
        label: "Overview",
        icon: Activity,
        description: "Platform activity, alerts, and inventory at a glance.",
      },
      {
        id: "health",
        label: "Health",
        icon: Database,
        description:
          "Status of the database, providers, MCP servers, and agents.",
      },
      {
        id: "analytics",
        label: "Analytics",
        icon: BarChart3,
        description: "Requests, usage, and reliability across all workspaces.",
      },
      {
        id: "audit",
        label: "Audit",
        icon: ScrollText,
        description: "Who changed what, and when.",
      },
    ],
  },
  {
    label: "People & access",
    items: [
      {
        id: "users",
        label: "Users",
        icon: UsersRound,
        description: "Find people, change their roles, and suspend accounts.",
      },
      {
        id: "workspaces",
        label: "Workspaces",
        icon: Network,
        description: "Every workspace on the platform and its members.",
      },
      {
        id: "authentication",
        label: "Authentication",
        icon: KeyRound,
        description: "Sign-in methods and single sign-on providers.",
      },
      {
        id: "api-tokens",
        label: "API tokens",
        icon: KeySquare,
        description: "Personal API tokens, their usage, and revoking them.",
      },
    ],
  },
  {
    label: "AI & integrations",
    items: [
      {
        id: "endpoints",
        label: "Endpoints",
        icon: Globe2,
        description: "Model providers available to every workspace.",
      },
      {
        id: "mcp",
        label: "MCP",
        icon: Wrench,
        description: "Tool servers available to every workspace.",
      },
      {
        id: "services",
        label: "Services",
        icon: Server,
        description: "Code runner, meeting bot and stream relay connections.",
      },
    ],
  },
  {
    label: "Platform",
    items: [
      {
        id: "controls",
        label: "Platform controls",
        icon: ShieldCheck,
        description: "Turn features on or off and manage maintenance mode.",
      },
      {
        id: "email",
        label: "E-mail",
        icon: Mail,
        description: "Outgoing mail server for invitations and notifications.",
      },
      {
        id: "transcription",
        label: "Transcription",
        icon: AudioLines,
        description: "Retention, limits and recording storage.",
      },
      {
        id: "announcements",
        label: "Announcements",
        icon: Megaphone,
        description: "Messages shown to people across the platform.",
      },
      {
        id: "storage",
        label: "Storage",
        icon: HardDrive,
        description: "What takes up space, and files that can be cleaned up.",
      },
      {
        id: "backup",
        label: "Backup",
        icon: Archive,
        description: "Export and restore platform data.",
      },
    ],
  },
]

function settingLabel(key: string) {
  return key
    .replace(/Enabled$/, "")
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/^./, (value) => value.toUpperCase())
}

function readAdminParam(key: string, fallback = "") {
  if (typeof window === "undefined") return fallback
  return (
    new URLSearchParams(window.location.search).get(`admin_${key}`) ?? fallback
  )
}

type PlatformAdminShellProps = {
  activeTab: AdminTab
  onTabChange: (tab: AdminTab) => void
  user: User
}

const emptySettings: PlatformSettings = {
  loginEnabled: true,
  localAuthEnabled: true,
  signupEnabled: true,
  aiEnabled: true,
  voiceEnabled: true,
  transcriptionEnabled: true,
  mcpEnabled: true,
  agentsEnabled: true,
  bundestagEnabled: false,
  chatgptEnabled: false,
  apiAccessEnabled: false,
  knowledgeEnabled: true,
  attachmentsEnabled: true,
  maintenanceMessage: "",
  maintenanceEnabled: false,
  maintenanceTitle: "",
  maintenanceLinks: [],
}

/** The help article about each page of the platform admin. */
const adminHelp: Record<AdminTab, string> = {
  overview: "admin/overview",
  users: "admin/users-and-workspaces",
  workspaces: "admin/users-and-workspaces",
  endpoints: "admin/models-and-integrations",
  mcp: "admin/models-and-integrations",
  controls: "admin/platform-controls",
  authentication: "admin/sign-in-and-email",
  email: "admin/sign-in-and-email",
  services: "admin/models-and-integrations",
  transcription: "admin/transcription-operations",
  announcements: "admin/platform-controls",
  health: "admin/monitoring-and-backup",
  analytics: "admin/monitoring-and-backup",
  audit: "admin/monitoring-and-backup",
  storage: "admin/monitoring-and-backup",
  backup: "admin/monitoring-and-backup",
  "api-tokens": "admin/platform-controls",
}

export function PlatformAdminShell({
  activeTab,
  onTabChange,
  user,
}: PlatformAdminShellProps) {
  const navGroups = useTranslatedConfig(navGroupMessages)

  const { t } = useTranslations()

  const [error, setError] = useState("")
  const [settings, setSettings] = useState<PlatformSettings>(emptySettings)
  const [dashboard, setDashboard] = useState<AdminDashboardResponse | null>(
    null
  )
  const [users, setUsers] = useState<any[]>([])
  const [workspaces, setWorkspaces] = useState<any[]>([])
  const [endpoints, setEndpoints] = useState<Endpoint[]>([])
  const [servers, setServers] = useState<any[]>([])
  const [health, setHealth] = useState<Record<string, any> | null>(null)
  const [audit, setAudit] = useState<any[]>([])
  const [analyticsResult, setAnalyticsResult] = useState<{
    key: string
    data: AdminAnalyticsResponse
  } | null>(null)
  const [query, setQuery] = useState(() => readAdminParam("query"))
  const [listStatus, setListStatus] = useState(() => readAdminParam("status"))
  const [listPage, setListPage] = useState(1)
  const [listTotal, setListTotal] = useState(0)
  const [auditFilters, setAuditFilters] = useState<Record<string, string>>(
    () => ({
      search: readAdminParam("audit_search"),
      action: readAdminParam("audit_action"),
      resourceType: readAdminParam("audit_resourceType"),
      actorId: readAdminParam("audit_actorId"),
      organizationId: readAdminParam("audit_organizationId"),
      from: readAdminParam("audit_from"),
      to: readAdminParam("audit_to"),
    })
  )
  const [analyticsFilters, setAnalyticsFilters] = useState<
    Record<string, string>
  >(() => ({
    days: readAdminParam("analytics_days", "30"),
    from: readAdminParam("analytics_from"),
    to: readAdminParam("analytics_to"),
    organizationId: readAdminParam("analytics_organizationId"),
    userId: readAdminParam("analytics_userId"),
  }))
  const analytics =
    analyticsResult?.key === JSON.stringify(analyticsFilters)
      ? analyticsResult.data
      : null
  const [savingMaintenance, setSavingMaintenance] = useState(false)
  const { refresh: refreshPlatformConfig } = usePlatformConfig()
  const [savingControl, setSavingControl] = useState<PlatformControlKey | null>(
    null
  )
  useJustySignal(
    error
      ? "confused"
      : savingMaintenance || savingControl
        ? "focused"
        : query.trim()
          ? "searching"
          : undefined
  )
  const [endpointCreateRequest, setEndpointCreateRequest] = useState(0)
  const [mcpCreateRequest, setMcpCreateRequest] = useState(0)
  const [authenticationCreateRequest, setAuthenticationCreateRequest] =
    useState(0)
  const [announcementCreateRequest, setAnnouncementCreateRequest] = useState(0)

  useEffect(() => {
    if (typeof window === "undefined") return
    const url = new URL(window.location.href)
    const values: Record<string, string> = {
      query,
      status: listStatus,
      ...Object.fromEntries(
        Object.entries(analyticsFilters).map(([key, value]) => [
          `analytics_${key}`,
          value,
        ])
      ),
      ...Object.fromEntries(
        Object.entries(auditFilters).map(([key, value]) => [
          `audit_${key}`,
          value,
        ])
      ),
    }
    Object.entries(values).forEach(([key, value]) => {
      if (value) url.searchParams.set(`admin_${key}`, value)
      else url.searchParams.delete(`admin_${key}`)
    })
    window.history.replaceState(window.history.state, "", url)
  }, [analyticsFilters, auditFilters, listStatus, query])

  const load = useCallback(async () => {
    setError("")
    try {
      if (activeTab === "overview") {
        const result = await api.get<AdminDashboardResponse>(
          "/api/v1/admin/dashboard?days=30"
        )
        setDashboard(result)
        setSettings(result.settings)
      } else if (activeTab === "controls") {
        setSettings(await api.get<PlatformSettings>("/api/v1/admin/settings"))
      } else if (activeTab === "users") {
        const result = await api.get<{ users: any[] }>(
          `/api/v1/admin/users?query=${encodeURIComponent(query)}&status=${encodeURIComponent(listStatus)}&page=${listPage}&pageSize=25`
        )
        setUsers(result.users)
        setListTotal(Number((result as any).total ?? 0))
      } else if (activeTab === "workspaces") {
        const result = await api.get<{ organizations: any[] }>(
          `/api/v1/admin/organizations?query=${encodeURIComponent(query)}&status=${encodeURIComponent(listStatus)}&page=${listPage}&pageSize=25`
        )
        setWorkspaces(result.organizations)
        setListTotal(Number((result as any).total ?? 0))
      } else if (activeTab === "endpoints") {
        const result = await api.get<{ endpoints: any[] }>(
          "/api/v1/admin/endpoints"
        )
        setEndpoints(result.endpoints)
      } else if (activeTab === "mcp") {
        const result = await api.get<{ servers: any[] }>(
          "/api/v1/admin/mcp/servers"
        )
        setServers(result.servers)
      } else if (activeTab === "health") {
        setHealth(await api.get<Record<string, any>>("/api/v1/admin/health"))
      } else if (activeTab === "analytics") {
        const params = new URLSearchParams()
        Object.entries(analyticsFilters).forEach(([key, value]) => {
          if (value) params.set(key, value)
        })
        const data = await api.get<AdminAnalyticsResponse>(
          `/api/v1/admin/analytics?${params.toString()}`
        )
        setAnalyticsResult({ key: JSON.stringify(analyticsFilters), data })
      } else if (activeTab === "audit") {
        const params = new URLSearchParams({
          page: String(listPage),
          pageSize: "25",
        })
        Object.entries(auditFilters).forEach(([key, value]) => {
          if (value) params.set(key, value)
        })
        const result = await api.get<{ events: any[]; total?: number }>(
          `/api/v1/admin/audit?${params.toString()}`
        )
        setAudit(result.events)
        setListTotal(Number(result.total ?? 0))
      }
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "Admin data could not be loaded."
      )
    }
  }, [activeTab, analyticsFilters, auditFilters, listPage, listStatus, query])

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0)
    return () => window.clearTimeout(timer)
  }, [load])

  useEffect(() => {
    if (
      activeTab !== "overview" &&
      activeTab !== "analytics" &&
      activeTab !== "health"
    )
      return
    const timer = window.setInterval(() => void load(), 10_000)
    return () => window.clearInterval(timer)
  }, [activeTab, load])

  /** Saves the maintenance page, and with `enabled` also turns maintenance mode on or off. */
  async function saveMaintenance(enabled?: boolean) {
    const previousEnabled = settings.maintenanceEnabled
    if (enabled !== undefined) {
      setSettings((current) => ({ ...current, maintenanceEnabled: enabled }))
    }
    setSavingMaintenance(true)
    setError("")
    try {
      const result = await api.put<PlatformSettings>("/api/v1/admin/settings", {
        maintenanceMessage: settings.maintenanceMessage,
        maintenanceTitle: settings.maintenanceTitle,
        maintenanceLinks: (settings.maintenanceLinks ?? []).filter(
          (link) => link.label.trim() || link.url.trim()
        ),
        ...(enabled !== undefined ? { maintenanceEnabled: enabled } : {}),
        expectedUpdatedAt: settings.updatedAt ?? undefined,
      })
      setSettings(result)
      notifySuccess(
        enabled === undefined
          ? "Maintenance page saved"
          : enabled
            ? "Maintenance mode enabled"
            : "Maintenance mode disabled"
      )
      void refreshPlatformConfig()
    } catch (caught) {
      if (enabled !== undefined) {
        setSettings((current) => ({
          ...current,
          maintenanceEnabled: previousEnabled,
        }))
      }
      if (caught instanceof APIError && caught.status === 409) {
        await load()
      }
      setError(
        notifyError(
          "Maintenance mode could not be saved",
          caught,
          "Platform settings could not be saved."
        )
      )
    } finally {
      setSavingMaintenance(false)
    }
  }

  async function updateSetting(key: PlatformControlKey, value: boolean) {
    const previousValue = settings[key]
    setSettings((current) => ({ ...current, [key]: value }))
    setSavingControl(key)
    setError("")
    try {
      const result = await api.put<PlatformSettings>("/api/v1/admin/settings", {
        [key]: value,
        expectedUpdatedAt: settings.updatedAt ?? undefined,
      })
      // Keep the maintenance page draft the administrator may be editing.
      setSettings((current) => ({
        ...result,
        maintenanceMessage: current.maintenanceMessage,
        maintenanceTitle: current.maintenanceTitle,
        maintenanceLinks: current.maintenanceLinks,
      }))
      notifySuccess(`${settingLabel(key)} ${value ? "enabled" : "disabled"}`)
      // Opt-in features show or hide parts of the interface right away.
      void refreshPlatformConfig()
    } catch (caught) {
      setSettings((current) => ({ ...current, [key]: previousValue }))
      if (caught instanceof APIError && caught.status === 409) {
        await load()
      }
      setError(
        notifyError(
          "Platform control could not be updated",
          caught,
          "The control could not be updated."
        )
      )
    } finally {
      setSavingControl(null)
    }
  }

  async function updateUser(id: string, patch: Record<string, unknown>) {
    setError("")
    try {
      await api.patch(`/api/v1/admin/users/${id}`, patch)
      notifySuccess("User updated")
      await load()
    } catch (caught) {
      setError(
        notifyError(
          "User could not be updated",
          caught,
          "User could not be updated."
        )
      )
    }
  }

  async function updateWorkspace(id: string, patch: Record<string, unknown>) {
    setError("")
    try {
      await api.patch(`/api/v1/admin/organizations/${id}`, patch)
      notifySuccess("Workspace updated")
      await load()
    } catch (caught) {
      setError(
        notifyError(
          "Workspace could not be updated",
          caught,
          "Workspace could not be updated."
        )
      )
    }
  }

  const pageAction =
    activeTab === "endpoints" ? (
      <PanelButton
        onClick={() => setEndpointCreateRequest((value) => value + 1)}
      >
        <Plus data-icon="inline-start" aria-hidden="true" /> {t("Add endpoint")}
      </PanelButton>
    ) : activeTab === "mcp" ? (
      <PanelButton onClick={() => setMcpCreateRequest((value) => value + 1)}>
        <Plus data-icon="inline-start" aria-hidden="true" />{" "}
        {t("Add MCP server")}
      </PanelButton>
    ) : activeTab === "authentication" ? (
      <PanelButton
        onClick={() => setAuthenticationCreateRequest((value) => value + 1)}
      >
        <Plus data-icon="inline-start" aria-hidden="true" /> {t("Add provider")}
      </PanelButton>
    ) : activeTab === "announcements" ? (
      <PanelButton
        onClick={() => setAnnouncementCreateRequest((value) => value + 1)}
      >
        <Plus data-icon="inline-start" aria-hidden="true" />{" "}
        {t("Add announcement")}
      </PanelButton>
    ) : null

  if (!user.platformAdmin) {
    return (
      <div className="mx-auto max-w-2xl py-12">
        <PanelAlert tone="destructive" variant="plain">
          <PanelAlert.Title>
            {t("Platform administrator access required")}
          </PanelAlert.Title>
          <PanelAlert.Description>
            {t("This area is restricted to platform administrators.")}
          </PanelAlert.Description>
        </PanelAlert>
      </div>
    )
  }

  return (
    <Page>
      <PageTitle>{t("Platform administration")}</PageTitle>
      <PageActions>
        <HelpLink article={adminHelp[activeTab]} />
        {pageAction}
        {/* The storage page has its own check. */}
        {activeTab !== "storage" && (
          <PanelButton
            aria-label={t("Refresh admin data")}
            onClick={() => void load()}
            variant="outline"
            size="sm"
          >
            <RefreshCw data-icon="inline-start" /> {t("Refresh")}
          </PanelButton>
        )}
      </PageActions>

      <SettingsLayout
        groups={navGroups}
        value={activeTab}
        onValueChange={(value) => {
          setListPage(1)
          setListStatus("")
          onTabChange(value)
        }}
        label={t("Platform administration")}
      >
        <div key={activeTab} className="min-w-0">
          {error && <ToastFeedback message={error} type={"destructive"} />}

          {activeTab === "overview" && (
            <PlatformAdminDashboard
              dashboard={dashboard}
              onTabChange={onTabChange}
            />
          )}
          {activeTab === "controls" && (
            <PlatformControlsView
              settings={settings}
              savingMaintenance={savingMaintenance}
              savingControl={savingControl}
              onChange={setSettings}
              onToggle={(key, value) => void updateSetting(key, value)}
              onToggleMaintenance={(enabled) => void saveMaintenance(enabled)}
              onSave={() => void saveMaintenance()}
            />
          )}
          {activeTab === "authentication" && (
            <PlatformAuthenticationView
              createRequest={authenticationCreateRequest}
            />
          )}
          {activeTab === "email" && <PlatformEmailView />}
          {activeTab === "services" && <PlatformServicesView />}
          {activeTab === "transcription" && <PlatformTranscriptionView />}
          {activeTab === "announcements" && (
            <PlatformAnnouncementsView
              createRequest={announcementCreateRequest}
            />
          )}
          {(activeTab === "users" || activeTab === "workspaces") && (
            <div className="flex flex-col gap-4">
              {activeTab === "users" ? (
                <PlatformUsersView
                  query={query}
                  status={listStatus}
                  onQueryChange={(value) => {
                    setListPage(1)
                    setQuery(value)
                  }}
                  onStatusChange={(value) => {
                    setListPage(1)
                    setListStatus(value)
                  }}
                  users={users}
                  onUpdate={updateUser}
                  onReload={() => void load()}
                  page={listPage}
                  pageSize={25}
                  total={listTotal}
                  onPageChange={setListPage}
                />
              ) : (
                <PlatformWorkspacesView
                  query={query}
                  status={listStatus}
                  onQueryChange={(value) => {
                    setListPage(1)
                    setQuery(value)
                  }}
                  onStatusChange={(value) => {
                    setListPage(1)
                    setListStatus(value)
                  }}
                  workspaces={workspaces}
                  onUpdate={updateWorkspace}
                  onReload={() => void load()}
                  page={listPage}
                  pageSize={25}
                  total={listTotal}
                  onPageChange={setListPage}
                />
              )}
            </div>
          )}
          {activeTab === "endpoints" && (
            <EndpointsView
              endpoints={endpoints}
              onChange={setEndpoints}
              platformAdmin
              userId={user.id}
              apiBasePath="/api/v1/admin/endpoints"
              defaultScopeType="global"
              createRequest={endpointCreateRequest}
            />
          )}
          {activeTab === "mcp" && (
            <MCPView
              servers={servers}
              onChange={setServers}
              platformAdmin
              userId={user.id}
              apiBasePath="/api/v1/admin/mcp/servers"
              createRequest={mcpCreateRequest}
            />
          )}
          {activeTab === "health" && <PlatformHealthView health={health} />}
          {activeTab === "analytics" && (
            <div className="flex flex-col gap-4">
              <PlatformAnalyticsView
                analytics={analytics}
                filters={analyticsFilters}
                onFiltersChange={setAnalyticsFilters}
                onRefresh={() => void load()}
              />
            </div>
          )}
          {activeTab === "storage" && <PlatformStorageView />}
          {activeTab === "backup" && <PlatformBackupView />}
          {activeTab === "api-tokens" && <PlatformAPITokensView />}
          {activeTab === "audit" && (
            <PlatformAuditView
              events={audit}
              page={listPage}
              pageSize={25}
              total={listTotal}
              filters={auditFilters}
              onFiltersChange={(next) => {
                setListPage(1)
                setAuditFilters(next)
              }}
              onPageChange={setListPage}
            />
          )}
        </div>
      </SettingsLayout>
    </Page>
  )
}
