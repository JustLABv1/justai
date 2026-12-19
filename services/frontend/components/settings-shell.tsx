"use client"

import { useTranslations } from "@/components/locale-provider"
import { useState } from "react"
import {
  Cpu,
  LayoutDashboard,
  Plug,
  Plus,
  ShieldCheck,
  Settings2,
  UserPlus,
  Users,
} from "lucide-react"

import { AdminView } from "@/components/admin-view"
import { VoiceSettings } from "@/components/voice-controls"
import { EndpointsView } from "@/components/endpoints-view"
import { GitIntegrationView } from "@/components/git-integration-view"
import { MattermostIntegrationView } from "@/components/mattermost-integration-view"
import { MCPView } from "@/components/mcp-view"
import { PrivacyView } from "@/components/privacy-view"
import { SettingsView } from "@/components/settings-view"
import { Button } from "@/components/panelui/button"
import { Tabs } from "@/components/panelui/tabs"
import { Page, PageActions, PageTitle } from "@/components/ui/page"
import { HelpLink } from "@/components/help-link"
import {
  SettingsLayout,
  type SettingsNavGroup,
} from "@/components/ui/settings-layout"
import type {
  Endpoint,
  MCPServer,
  Organization,
  SettingsTab,
  User,
} from "@/lib/types"

type SettingsShellProps = {
  activeTab: SettingsTab
  activeOrganizationId: string | null
  organizations: Organization[]
  user: User
  endpoints: Endpoint[]
  mcpServers: MCPServer[]
  onTabChange: (tab: SettingsTab) => void
  onOrganizationSelect: (organizationId: string) => void
  onOrganizationCreated: (organization: Organization) => void
  onOrganizationUpdated: (organization: Organization) => void
  onOrganizationRemoved?: (organizationId: string) => void
  onEndpointsChange: (endpoints: Endpoint[]) => void
  onMCPChange: (servers: MCPServer[]) => void
  resourceErrors?: Partial<Record<"endpoints" | "mcp", string>>
  onRetryResource?: () => void
}

const navGroups: Array<{
  label: string
  items: Array<{ id: SettingsTab; label: string; icon: typeof Settings2 }>
}> = [
  {
    label: "Workspace",
    items: [
      { id: "workspace", label: "Overview", icon: LayoutDashboard },
      { id: "members", label: "Members", icon: Users },
    ],
  },
  {
    label: "AI & tools",
    items: [
      { id: "endpoints", label: "AI models", icon: Cpu },
      { id: "mcp", label: "Tools", icon: Plug },
    ],
  },
  {
    label: "Administration",
    items: [
      { id: "privacy", label: "Data & privacy", icon: ShieldCheck },
      { id: "lifecycle", label: "Management", icon: Settings2 },
    ],
  },
]

export function SettingsShell({
  activeTab,
  activeOrganizationId,
  organizations,
  user,
  endpoints,
  mcpServers,
  onTabChange,
  onOrganizationSelect,
  onOrganizationCreated,
  onOrganizationUpdated,
  onOrganizationRemoved,
  onEndpointsChange,
  onMCPChange,
  resourceErrors = {},
  onRetryResource,
}: SettingsShellProps) {
  const { t } = useTranslations()

  const activeOrganization =
    organizations.find((item) => item.id === activeOrganizationId) ??
    organizations[0]
  const pageMeta = {
    lifecycle: {
      eyebrow: t("Management"),
      title: t("Management"),
      description: t(
        "Set up the speaker library, or archive, leave, or permanently remove this workspace."
      ),
    },
    workspace: {
      eyebrow: t("Workspace summary"),
      title: t("Overview"),
      description: t(
        "Review activity, connected capacity, and workspace health."
      ),
    },
    endpoints: {
      eyebrow: t("AI infrastructure"),
      title: t("AI models"),
      description: t(
        "Configure the model providers and transcription services available here."
      ),
    },
    knowledge: {
      eyebrow: t("Knowledge"),
      title: t("Knowledge"),
      description: t(
        "Index sources that can be attached to conversations and cited in answers."
      ),
    },
    mcp: {
      eyebrow: t("Connected tools"),
      title: t("Tools & integrations"),
      description: t(
        "MCP servers, Git repositories and Mattermost that give the chat and assistants their tools."
      ),
    },
    // Git and Mattermost are sections of the Tools & integrations page, not
    // their own entries.
    git: {
      eyebrow: t("Connected tools"),
      title: t("Tools & integrations"),
      description: t(
        "MCP servers, Git repositories and Mattermost that give the chat and assistants their tools."
      ),
    },
    mattermost: {
      eyebrow: t("Connected tools"),
      title: t("Tools & integrations"),
      description: t(
        "MCP servers, Git repositories and Mattermost that give the chat and assistants their tools."
      ),
    },
    members: {
      eyebrow: t("Access"),
      title: t("Members"),
      description: t(
        "Invite people and manage access for the active workspace."
      ),
    },
    privacy: {
      eyebrow: t("Data controls"),
      title: t("Data & privacy"),
      description: t(
        "Control retention, cleanup, and exports for your workspace data."
      ),
    },
    admin: {
      eyebrow: t("Operations"),
      title: t("Workspace operations"),
      description: t(
        "Set chat defaults and review usage and reliability metrics."
      ),
    },
  } satisfies Record<
    SettingsTab,
    { eyebrow: string; title: string; description: string }
  >
  const visibleGroups: Array<SettingsNavGroup<SettingsTab>> = navGroups.map(
    (group) => ({
      label: t(group.label),
      items: group.items.map((item) => ({
        ...item,
        label: pageMeta[item.id].title,
        description: pageMeta[item.id].description,
      })),
    })
  )
  const [endpointCreateRequest, setEndpointCreateRequest] = useState(0)
  const [mcpCreateRequest, setMcpCreateRequest] = useState(0)
  const [workspaceCreateRequest, setWorkspaceCreateRequest] = useState(0)
  const [memberCreateRequest, setMemberCreateRequest] = useState(0)
  const pageAction =
    activeTab === "workspace" ? (
      <Button onClick={() => setWorkspaceCreateRequest((value) => value + 1)}>
        <Plus data-icon="inline-start" aria-hidden="true" />{" "}
        {t("New workspace")}
      </Button>
    ) : activeTab === "members" &&
      (user.platformAdmin ||
        activeOrganization?.role === "owner" ||
        activeOrganization?.role === "admin") ? (
      <Button onClick={() => setMemberCreateRequest((value) => value + 1)}>
        <UserPlus data-icon="inline-start" aria-hidden="true" />{" "}
        {t("Add member")}
      </Button>
    ) : activeTab === "endpoints" ? (
      <Button
        data-justy="provider-add"
        onClick={() => setEndpointCreateRequest((value) => value + 1)}
      >
        <Plus data-icon="inline-start" aria-hidden="true" />
        {t("Add endpoint")}
      </Button>
    ) : activeTab === "mcp" ? (
      <Button onClick={() => setMcpCreateRequest((value) => value + 1)}>
        <Plus data-icon="inline-start" aria-hidden="true" />
        {t("Add MCP server")}
      </Button>
    ) : null

  // Owner topics are listed for owners and admins; everyone else gets the user guide.
  const managesWorkspace =
    user.platformAdmin ||
    activeOrganization?.role === "owner" ||
    activeOrganization?.role === "admin"
  const settingsHelp: Record<SettingsTab, [string, string?]> = {
    workspace: ["owner/workspace-and-members"],
    members: ["owner/workspace-and-members"],
    endpoints: ["owner/models-and-tools", "endpoints"],
    knowledge: ["user/storage-and-templates"],
    mcp: ["owner/models-and-tools", "mcp"],
    git: ["user/git"],
    mattermost: ["user/mattermost"],
    privacy: ["user/profile", "your-data"],
    admin: ["owner/defaults-and-limits"],
    lifecycle: ["owner/data-and-lifecycle"],
  }
  const [helpArticle, helpAnchor] = settingsHelp[activeTab]
  // Git and Mattermost are tabs of the Tools & integrations section.
  const integrationTab = activeTab === "git" || activeTab === "mattermost"
  const showHelp = managesWorkspace || helpArticle.startsWith("user/")

  return (
    <Page>
      <PageTitle>{t("Workspace settings")}</PageTitle>
      {(pageAction || showHelp) && (
        <PageActions>
          {showHelp && <HelpLink anchor={helpAnchor} article={helpArticle} />}
          {pageAction}
        </PageActions>
      )}

      <SettingsLayout
        groups={visibleGroups}
        value={integrationTab ? "mcp" : activeTab}
        onValueChange={onTabChange}
        label={t("Workspace settings sections")}
        hiddenItems={(["admin", "knowledge"] as const).map((id) => ({
          id,
          label: pageMeta[id].title,
          description: pageMeta[id].description,
          icon: Settings2,
        }))}
      >
        <div key={integrationTab ? "mcp" : activeTab} className="min-w-0">
          {activeTab === "lifecycle" &&
          activeOrganization &&
          managesWorkspace ? (
            <div className="mb-6">
              <VoiceSettings key={activeOrganization.id} />
            </div>
          ) : null}
          {activeTab === "workspace" ||
          activeTab === "members" ||
          activeTab === "lifecycle" ? (
            <SettingsView
              key={activeOrganization?.id}
              activeOrganizationId={activeOrganizationId}
              endpoints={endpoints}
              mcpServers={mcpServers}
              onOrganizationSelect={onOrganizationSelect}
              onOrganizationCreated={onOrganizationCreated}
              onOrganizationUpdated={onOrganizationUpdated}
              onOrganizationRemoved={onOrganizationRemoved}
              workspaceCreateRequest={workspaceCreateRequest}
              memberCreateRequest={memberCreateRequest}
              organizations={organizations}
              section={activeTab}
              user={user}
            />
          ) : null}
          {activeTab === "endpoints" ? (
            <EndpointsView
              endpoints={endpoints}
              onChange={onEndpointsChange}
              organizationRole={activeOrganization?.role}
              platformAdmin={user.platformAdmin}
              userId={user.id}
              createRequest={endpointCreateRequest}
              resourceError={resourceErrors.endpoints}
              onRetryResource={onRetryResource}
            />
          ) : null}
          {activeTab === "mcp" || integrationTab ? (
            <Tabs
              className="mb-5"
              onValueChange={(value) => {
                if (
                  value === "mcp" ||
                  value === "git" ||
                  value === "mattermost"
                )
                  onTabChange(value)
              }}
              value={activeTab}
              variant="underline"
            >
              <Tabs.List aria-label={t("Tools & integrations")}>
                <Tabs.Trigger value="mcp">{t("MCP servers")}</Tabs.Trigger>
                <Tabs.Trigger value="git">{t("Git")}</Tabs.Trigger>
                <Tabs.Trigger value="mattermost">
                  {t("Mattermost")}
                </Tabs.Trigger>
              </Tabs.List>
            </Tabs>
          ) : null}
          {activeTab === "mcp" ? (
            <MCPView
              servers={mcpServers}
              onChange={onMCPChange}
              organizationRole={activeOrganization?.role}
              platformAdmin={user.platformAdmin}
              userId={user.id}
              createRequest={mcpCreateRequest}
              resourceError={resourceErrors.mcp}
              onRetryResource={onRetryResource}
            />
          ) : null}
          {activeTab === "git" ? (
            <GitIntegrationView organizationId={activeOrganization?.id} />
          ) : null}
          {activeTab === "mattermost" ? (
            <MattermostIntegrationView
              organizationId={activeOrganization?.id}
            />
          ) : null}
          {activeTab === "privacy" ? <PrivacyView /> : null}
          {activeTab === "admin" ? (
            <AdminView
              endpoints={endpoints}
              mcpServers={mcpServers}
              organizationId={activeOrganization?.id ?? null}
              organizationRole={activeOrganization?.role}
              platformAdmin={user.platformAdmin}
            />
          ) : null}
        </div>
      </SettingsLayout>
    </Page>
  )
}
