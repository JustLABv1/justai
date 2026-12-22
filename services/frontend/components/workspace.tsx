"use client"

import { JustyAccount } from "@/lib/mascot-preference"
import { JustyProvider } from "./justy-state"
import { JustyCompanion } from "./justy-companion"
import { JustyTour } from "./justy-tour"
import { availableTours } from "@/lib/justy-tours"
import { VoiceDirectory } from "@/components/voice-controls"
import { useTranslations } from "@/components/locale-provider"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import Link from "next/link"
import { workspaceBreadcrumbs } from "@/lib/workspace-breadcrumbs"
import { HelpView } from "@/components/help-view"
import type { WorkspaceRoute } from "@/lib/workspace-routes"
import { Home, Info } from "lucide-react"
import { ChatView, invalidateConversationCache } from "@/components/chat-view"
import { purgeConversationStorage } from "@/lib/conversation-cache"
import { BrandMark } from "@/components/brand-mark"
import { LiveTranscriptionView } from "@/components/live-transcription-view"
import { BundestagView } from "@/components/bundestag-view"
import {
  useBundestagEnabled,
  useMaintenance,
  usePlatformConfig,
} from "@/components/platform-config"
import { WorkspaceMaintenanceScreen } from "@/components/maintenance-gate"
import { TranscriptChatDock } from "@/components/transcript-chat-dock"
import { TemplatesView } from "@/components/templates-view"
import { PromptsView } from "@/components/prompts-view"
import { ToolsView } from "@/components/tools-view"
import { KnowledgeWorkspace } from "@/components/knowledge-workspace"
import { useFolderTrail } from "@/lib/knowledge-folder-trail"
import { ProfileView } from "@/components/profile-view"
import { PlatformAdminShell } from "@/components/platform-admin-shell"
import { SettingsShell } from "@/components/settings-shell"
import { VideoTranscriptionView } from "@/components/video-transcription-view"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { AgentsView } from "@/components/agents-view"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogTitle,
} from "@/components/panelui/alert-dialog"
import { Breadcrumb } from "@/components/panelui/breadcrumb"
import { Button } from "@/components/ui/button"
import { PAGE_ACTIONS_SLOT_ID } from "@/components/ui/page"
import { Separator } from "@/components/ui/separator"
import { APIError, api } from "@/lib/api"
import type {
  Conversation,
  Endpoint,
  KnowledgeSource,
  MCPServer,
  Organization,
  User,
  ViewId,
  AdminTab,
  TranscriptionSession,
  Note,
  SavedAssistant,
  Agent,
  AgentTab,
  WorkspaceProject,
} from "@/lib/types"
import {
  isKnownWorkspaceRoute,
  isWorkspaceTool,
  parseWorkspaceRoute,
  workspacePath,
  type WorkspaceToolId,
} from "@/lib/workspace-routes"
import { ErrorScreen } from "@/components/error-screen"
import { errorPageKind } from "@/lib/error-pages"
import { cn } from "@/lib/utils"
import { FocusWorkspaceSidebar } from "@/components/focus-workspace-sidebar"
import { WhatsNewProvider } from "@/components/whats-new"
import {
  SidebarInset,
  SidebarProvider,
  SidebarTrigger,
} from "@/components/ui/sidebar"
import { initialsFor } from "@/lib/identity"

type WorkspaceStatus = "loading" | "ready" | "error" | "maintenance"

type DeleteTarget =
  | { kind: "conversation"; id: string; title: string }
  | { kind: "transcription"; id: string; title: string }

const HISTORY_OPEN_STORAGE_KEY = "justai.chat-history-open"

function WorkspaceProviders({
  user,
  children,
}: {
  user: User
  children: React.ReactNode
}) {
  return (
    <JustyAccount.Provider value={user.id}>
      <JustyProvider>
        <WhatsNewProvider platformAdmin={Boolean(user.platformAdmin)}>
          {children}
        </WhatsNewProvider>
      </JustyProvider>
    </JustyAccount.Provider>
  )
}

export function Workspace({
  defaultSidebarOpen = true,
}: {
  defaultSidebarOpen?: boolean
}) {
  const { t } = useTranslations()

  const pathname = usePathname()
  const router = useRouter()
  const searchParams = useSearchParams()
  const route = parseWorkspaceRoute(pathname ?? "/", searchParams)
  const activeView = route.view
  const requestedConversationId = route.conversationId
  const requestedSessionId = route.sessionId
  // An explicit chat action opens the normal setup wizard; it never captures audio.
  const liveSetupRequested =
    activeView === "transcription" &&
    !requestedSessionId &&
    searchParams.get("create") === "1"

  const bundestagEnabled = useBundestagEnabled()
  const { config: platformConfig, loading: platformConfigLoading } =
    usePlatformConfig()
  const maintenance = useMaintenance()
  const [status, setStatus] = useState<WorkspaceStatus>("loading")
  const [loadError, setLoadError] = useState("")
  const [loadErrorStatus, setLoadErrorStatus] = useState(0)
  const [featureErrors, setFeatureErrors] = useState<Record<string, string>>({})
  const [disabledFeatures, setDisabledFeatures] = useState<
    Record<string, string>
  >({})
  const [reloadToken, setReloadToken] = useState(0)
  const [user, setUser] = useState<User | null>(null)
  const [organizations, setOrganizations] = useState<Organization[]>([])
  const [activeOrganizationId, setActiveOrganizationId] = useState<
    string | null
  >(null)
  const [conversations, setConversations] = useState<Conversation[]>([])
  const [archivedConversations, setArchivedConversations] = useState<
    Conversation[]
  >([])
  const [transcriptionSessions, setTranscriptionSessions] = useState<
    TranscriptionSession[]
  >([])
  const [archivedTranscriptionSessions, setArchivedTranscriptionSessions] =
    useState<TranscriptionSession[]>([])
  const [endpoints, setEndpoints] = useState<Endpoint[]>([])
  const [sources, setSources] = useState<KnowledgeSource[]>([])
  const [servers, setServers] = useState<MCPServer[]>([])
  const [notes, setNotes] = useState<Note[]>([])
  const [savedAssistants, setSavedAssistants] = useState<SavedAssistant[]>([])
  const [agents, setAgents] = useState<Agent[]>([])
  const [projects, setProjects] = useState<WorkspaceProject[]>([])
  const [draftAssistantId, setDraftAssistantId] = useState<string | null>(null)
  const [actionError, setActionError] = useState("")
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget | null>(null)
  const [createTranscriptionRequested, setCreateTranscriptionRequested] =
    useState(false)
  const [
    createVideoTranscriptionRequested,
    setCreateVideoTranscriptionRequested,
  ] = useState(false)
  const [historyOpen, setHistoryOpen] = useState(true)
  const [historyPreferenceLoaded, setHistoryPreferenceLoaded] = useState(false)
  const [pendingConversationId, setPendingConversationId] = useState<
    string | null
  >(null)
  const [pendingConversation, setPendingConversation] =
    useState<Conversation | null>(null)
  const [conversationRouteTarget, setConversationRouteTarget] = useState<{
    id: string | null
  } | null>(null)
  // Temporary chats stay out of the history; the open one is kept here.
  const [temporaryConversations, setTemporaryConversations] = useState<
    Conversation[]
  >([])
  const conversationCreationRef = useRef<Promise<string> | null>(null)
  const activeConversationRef = useRef<string | null>(requestedConversationId)
  const pendingConversationIdRef = useRef<string | null>(null)
  const pendingConversationRef = useRef<Conversation | null>(null)
  const pendingConversationAddedRef = useRef(false)
  const hydratedConversationRef = useRef<string | null>(null)

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const stored = window.localStorage.getItem(HISTORY_OPEN_STORAGE_KEY)
      if (stored !== null) {
        setHistoryOpen(stored !== "false")
      }
      setHistoryPreferenceLoaded(true)
    }, 0)
    return () => window.clearTimeout(timer)
  }, [])

  useEffect(() => {
    if (!historyPreferenceLoaded) return
    window.localStorage.setItem(
      HISTORY_OPEN_STORAGE_KEY,
      historyOpen ? "true" : "false"
    )
  }, [historyOpen, historyPreferenceLoaded])

  // Once an administrator lifts maintenance, load the workspace that was refused.
  const maintenanceSeen = useRef(false)
  useEffect(() => {
    if (maintenance) {
      maintenanceSeen.current = true
      return
    }
    if (maintenanceSeen.current && status === "maintenance") {
      maintenanceSeen.current = false
      setReloadToken((value) => value + 1)
    }
  }, [maintenance, status])

  const redirectToLogin = useCallback(() => {
    const next = `${window.location.pathname}${window.location.search}`
    router.push(`/login?next=${encodeURIComponent(next)}`)
  }, [router])

  const refreshConversations = useCallback(async () => {
    try {
      const [activeResult, archivedResult] = await Promise.all([
        api.get<{ conversations: Conversation[] }>(
          "/api/v1/conversations?organized=true",
          { cache: "no-store" }
        ),
        api.get<{ conversations: Conversation[] }>(
          "/api/v1/conversations?archived=true&organized=true",
          { cache: "no-store" }
        ),
      ])
      setConversations(activeResult.conversations)
      setArchivedConversations(archivedResult.conversations)
      return activeResult.conversations
    } catch (caught) {
      if (caught instanceof APIError && caught.status === 401) {
        redirectToLogin()
      }
      throw caught
    }
  }, [redirectToLogin, setConversations])

  useEffect(() => {
    if (status !== "ready" || activeView === "admin" || !activeOrganizationId) {
      return
    }

    let disposed = false
    let refreshInFlight = false

    const refresh = () => {
      if (
        disposed ||
        refreshInFlight ||
        document.visibilityState === "hidden"
      ) {
        return
      }
      refreshInFlight = true
      void refreshConversations()
        .catch(() => undefined)
        .finally(() => {
          refreshInFlight = false
        })
    }

    const handleFocus = () => refresh()
    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") refresh()
    }

    window.addEventListener("focus", handleFocus)
    document.addEventListener("visibilitychange", handleVisibilityChange)
    const interval = window.setInterval(refresh, 15_000)

    // Fetch once after the initial workspace load so a tab that was opened
    // while another browser was creating a chat immediately converges on the
    // server's current list.
    refresh()

    return () => {
      disposed = true
      window.removeEventListener("focus", handleFocus)
      document.removeEventListener("visibilitychange", handleVisibilityChange)
      window.clearInterval(interval)
    }
  }, [activeOrganizationId, activeView, refreshConversations, status])

  const refreshTranscriptionSessions = useCallback(async () => {
    try {
      const [activeResult, archivedResult] = await Promise.all([
        api.get<{ sessions: TranscriptionSession[] }>(
          "/api/v1/transcription/sessions"
        ),
        api.get<{ sessions: TranscriptionSession[] }>(
          "/api/v1/transcription/sessions?archived=true"
        ),
      ])
      setTranscriptionSessions(activeResult.sessions)
      setArchivedTranscriptionSessions(archivedResult.sessions)
      return activeResult.sessions
    } catch (caught) {
      if (caught instanceof APIError && caught.status === 401) {
        redirectToLogin()
      }
      throw caught
    }
  }, [redirectToLogin, setTranscriptionSessions])

  useEffect(() => {
    let cancelled = false

    async function loadWorkspace() {
      setStatus("loading")
      setLoadError("")
      setLoadErrorStatus(0)
      try {
        const me = await api.get<{ user: User; organizations: Organization[] }>(
          "/api/v1/auth/me"
        )
        if (cancelled) return
        const onboarding = await api.get<{ completed: boolean }>(
          "/api/v1/onboarding"
        )
        if (cancelled) return
        if (!onboarding.completed) {
          router.replace("/setup")
          return
        }

        const storedOrganizationId = api.getOrganizationId()
        const nextOrganization =
          me.organizations.find(
            (organization) => organization.id === storedOrganizationId
          ) ??
          me.organizations[0] ??
          null
        api.setOrganizationId(nextOrganization?.id ?? null)
        setActiveOrganizationId(nextOrganization?.id ?? null)
        setUser(me.user)
        setOrganizations(me.organizations)
        // Do not retain the previous organization's resources while a partial
        // reload is in flight or if one feature endpoint fails.
        setConversations([])
        setArchivedConversations([])
        setTranscriptionSessions([])
        setArchivedTranscriptionSessions([])
        setEndpoints([])
        setSources([])
        setServers([])
        setNotes([])
        setSavedAssistants([])
        setAgents([])
        setProjects([])

        // The platform-admin shell is intentionally independent from the
        // active workspace. Avoid loading workspace resources (and emitting
        // misleading feature-gate errors) when a platform administrator does
        // not belong to an organization. This deliberately depends on the
        // resolved organization rather than the current route so changing
        // views keeps the workspace shell and its data mounted.
        const results =
          nextOrganization === null
            ? []
            : await Promise.allSettled([
                api.get<{ conversations: Conversation[] }>(
                  "/api/v1/conversations?organized=true",
                  { cache: "no-store" }
                ),
                api.get<{ conversations: Conversation[] }>(
                  "/api/v1/conversations?archived=true&organized=true",
                  { cache: "no-store" }
                ),
                api.get<{ sessions: TranscriptionSession[] }>(
                  "/api/v1/transcription/sessions"
                ),
                api.get<{ sessions: TranscriptionSession[] }>(
                  "/api/v1/transcription/sessions?archived=true"
                ),
                api.get<{ endpoints: Endpoint[] }>("/api/v1/endpoints"),
                api.get<{ sources: KnowledgeSource[] }>(
                  "/api/v1/knowledge/sources"
                ),
                api.get<{ servers: MCPServer[] }>("/api/v1/mcp/servers"),
                api.get<{ notes: Note[] }>("/api/v1/notes"),
                api.get<{ assistants: SavedAssistant[] }>("/api/v1/assistants"),
                api.get<{ projects: WorkspaceProject[] }>("/api/v1/projects"),
                api.get<{ agents: Agent[]; agentsEnabled?: boolean }>(
                  "/api/v1/agents"
                ),
              ])
        if (cancelled) return

        if (nextOrganization === null) {
          setFeatureErrors({})
          setDisabledFeatures({})
          setStatus("ready")
          return
        }

        const errors: Record<string, string> = {}
        const disabled: Record<string, string> = {}
        if (
          results.some(
            (result) =>
              result.status === "rejected" &&
              result.reason instanceof APIError &&
              result.reason.status === 401
          )
        ) {
          redirectToLogin()
          return
        }
        const valueAt = <T,>(index: number, key: string): T | null => {
          const result = results[index]
          if (result.status === "fulfilled") return result.value as T
          if (
            result.reason instanceof APIError &&
            result.reason.code === "feature_disabled"
          ) {
            disabled[key] = result.reason.message
            return null
          }
          errors[key] =
            result.reason instanceof Error
              ? result.reason.message
              : "This section could not be loaded."
          return null
        }
        const conversationResult = valueAt<{ conversations: Conversation[] }>(
          0,
          "chat"
        )
        const archivedConversationResult = valueAt<{
          conversations: Conversation[]
        }>(1, "chat")
        const transcriptionResult = valueAt<{
          sessions: TranscriptionSession[]
        }>(2, "transcription")
        const archivedTranscriptionResult = valueAt<{
          sessions: TranscriptionSession[]
        }>(3, "transcription")
        const endpointResult = valueAt<{ endpoints: Endpoint[] }>(
          4,
          "endpoints"
        )
        const sourceResult = valueAt<{ sources: KnowledgeSource[] }>(
          5,
          "knowledge"
        )
        const serverResult = valueAt<{ servers: MCPServer[] }>(6, "mcp")
        const notesResult = valueAt<{ notes: Note[] }>(7, "notes")
        const assistantResult = valueAt<{ assistants: SavedAssistant[] }>(
          8,
          "assistants"
        )
        const projectResult = valueAt<{ projects: WorkspaceProject[] }>(
          9,
          "projects"
        )
        const agentResult = valueAt<{
          agents: Agent[]
          agentsEnabled?: boolean
        }>(10, "agents")
        if (conversationResult)
          setConversations(conversationResult.conversations)
        if (archivedConversationResult)
          setArchivedConversations(archivedConversationResult.conversations)
        if (transcriptionResult)
          setTranscriptionSessions(transcriptionResult.sessions)
        if (archivedTranscriptionResult)
          setArchivedTranscriptionSessions(archivedTranscriptionResult.sessions)
        if (endpointResult) setEndpoints(endpointResult.endpoints)
        if (sourceResult) setSources(sourceResult.sources)
        if (serverResult) setServers(serverResult.servers)
        if (notesResult) setNotes(notesResult.notes)
        if (assistantResult) setSavedAssistants(assistantResult.assistants)
        if (projectResult) setProjects(projectResult.projects)
        if (agentResult) {
          setAgents(agentResult.agents)
          if (agentResult.agentsEnabled === false) {
            disabled.agents =
              "Agents are disabled by the platform administrator. Existing records remain inspectable."
          }
        }
        setFeatureErrors(errors)
        setDisabledFeatures(disabled)
        setStatus("ready")
      } catch (caught) {
        if (cancelled) return
        if (caught instanceof APIError && caught.status === 401) {
          redirectToLogin()
          return
        }
        if (caught instanceof APIError && caught.code === "maintenance_mode") {
          setStatus("maintenance")
          return
        }
        // Anything that is not an HTTP answer (no status) means no backend.
        setLoadErrorStatus(caught instanceof APIError ? caught.status : 0)
        setLoadError(
          caught instanceof Error
            ? caught.message
            : "The JustAI workspace could not be loaded."
        )
        setStatus("error")
      }
    }

    void loadWorkspace()
    return () => {
      cancelled = true
    }
  }, [redirectToLogin, reloadToken, router])

  // `/settings?tab=admin` was the old platform-admin entry point. Keep the
  // organization Operations page for ordinary workspace owners/admins, but
  // move platform administrators to the dedicated control plane.
  useEffect(() => {
    if (
      status === "ready" &&
      activeView === "settings" &&
      route.settingsTab === "admin" &&
      user?.platformAdmin
    ) {
      router.replace("/admin")
    }
  }, [activeView, route.settingsTab, router, status, user?.platformAdmin])

  useEffect(() => {
    if (status === "ready" && activeView === "admin" && !user?.platformAdmin) {
      router.replace("/")
    }
  }, [activeView, router, status, user?.platformAdmin])

  const activeOrganization =
    organizations.find(
      (organization) => organization.id === activeOrganizationId
    ) ?? organizations[0]
  const activeConversationId =
    conversationRouteTarget !== null
      ? conversationRouteTarget.id
      : (requestedConversationId ?? pendingConversationId)
  // Attachment uploads create the conversation before the first message, so
  // it is not in the history list yet. Keep its assistant metadata available
  // while the pending chat surface is mounted.
  const activeConversation =
    [
      ...conversations,
      ...archivedConversations,
      ...temporaryConversations,
    ].find((conversation) => conversation.id === activeConversationId) ??
    (pendingConversationId === activeConversationId
      ? (pendingConversation ?? undefined)
      : undefined)

  useEffect(() => {
    activeConversationRef.current = activeConversationId
  }, [activeConversationId])

  useEffect(() => {
    if (
      conversationRouteTarget === null ||
      requestedConversationId !== conversationRouteTarget.id
    ) {
      return
    }
    const settledTarget = conversationRouteTarget
    queueMicrotask(() => {
      setConversationRouteTarget((current) =>
        current === settledTarget ? null : current
      )
    })
  }, [conversationRouteTarget, requestedConversationId])

  useEffect(() => {
    // The native History API updates the pathname without a server
    // navigation. Clear the local handoff state only after usePathname has
    // confirmed that the durable conversation route is active.
    if (
      !requestedConversationId ||
      pendingConversationIdRef.current !== requestedConversationId
    ) {
      return
    }
    pendingConversationIdRef.current = null
    pendingConversationRef.current = null
    pendingConversationAddedRef.current = false
    setPendingConversationId(null)
    setPendingConversation(null)
  }, [requestedConversationId])

  useEffect(() => {
    if (
      !requestedConversationId ||
      status !== "ready" ||
      !activeOrganizationId
    ) {
      return
    }
    const hydrationKey = `${activeOrganizationId}:${requestedConversationId}`
    if (hydratedConversationRef.current === hydrationKey) return
    hydratedConversationRef.current = hydrationKey
    let cancelled = false
    void api
      .get<{ conversation: Conversation }>(
        `/api/v1/conversations/${requestedConversationId}`
      )
      .then(({ conversation }) => {
        if (cancelled) return
        if (conversation.temporary) {
          setTemporaryConversations((current) => [
            conversation,
            ...current.filter((item) => item.id !== conversation.id),
          ])
        } else if (conversation.archivedAt) {
          setArchivedConversations((current) => [
            conversation,
            ...current.filter((item) => item.id !== conversation.id),
          ])
        } else {
          setConversations((current) => [
            conversation,
            ...current.filter((item) => item.id !== conversation.id),
          ])
        }
      })
      .catch((caught) => {
        if (cancelled) return
        const statusCode =
          caught instanceof APIError
            ? caught.status
            : typeof caught === "object" &&
                caught !== null &&
                "status" in caught
              ? Number((caught as { status?: unknown }).status)
              : undefined
        // The conversation lookup is only supplemental hydration for direct
        // URLs. Older backend processes may not expose this endpoint yet;
        // ChatView still loads the canonical message/context endpoints and
        // handles a truly missing conversation there.
        if (statusCode !== 404)
          console.error("Conversation metadata could not be loaded", caught)
      })
    return () => {
      cancelled = true
    }
  }, [activeOrganizationId, requestedConversationId, status])
  const activeSessionId = [
    ...transcriptionSessions,
    ...archivedTranscriptionSessions,
  ].some((session) => session.id === requestedSessionId)
    ? requestedSessionId
    : null
  const activeSession = [
    ...transcriptionSessions,
    ...archivedTranscriptionSessions,
  ].find((session) => session.id === activeSessionId)
  // A session made outside this view (an imported Bundestag sitting, a topic's own
  // transcript) is not in the loaded list yet. Reload the list once for it, so opening
  // its link shows the session instead of leaving the library in place.
  const sessionsRefreshedFor = useRef<string | null>(null)
  useEffect(() => {
    if (status !== "ready" || !requestedSessionId || activeSessionId) return
    if (sessionsRefreshedFor.current === requestedSessionId) return
    sessionsRefreshedFor.current = requestedSessionId
    void refreshTranscriptionSessions().catch(() => undefined)
  }, [
    activeSessionId,
    refreshTranscriptionSessions,
    requestedSessionId,
    status,
  ])
  // While the Bundestag module is on, its sittings (and their topics' transcripts)
  // belong to its own area; every other session to live or video transcription.
  const sessionView = (session: TranscriptionSession) =>
    session.kind === "video"
      ? "video-transcription"
      : bundestagEnabled && session.bundestag
        ? "bundestag"
        : "transcription"
  const sessionViewMatches =
    !activeSession ||
    (activeView === "video-transcription" ||
    activeView === "transcription" ||
    activeView === "bundestag"
      ? sessionView(activeSession) === activeView
      : true)

  // A link to a session in another area (old bookmarks, notifications, links built
  // before the module was switched) moves to the session's own area.
  const expectedSessionView = activeSession ? sessionView(activeSession) : null
  useEffect(() => {
    if (
      status !== "ready" ||
      platformConfigLoading ||
      !activeSession ||
      !requestedSessionId ||
      !expectedSessionView
    )
      return
    if (activeView === expectedSessionView) return
    router.replace(workspacePath(expectedSessionView, null, activeSession.id), {
      scroll: false,
    })
  }, [
    activeSession,
    activeView,
    expectedSessionView,
    platformConfigLoading,
    requestedSessionId,
    router,
    status,
  ])

  const initials = useMemo(() => {
    if (!user) return "?"
    return initialsFor(user.displayName, "U")
  }, [user])

  const workspaceViewKey =
    activeView === "settings"
      ? `${activeView}:${route.settingsTab}:${route.targetId ?? ""}`
      : activeView === "admin"
        ? `${activeView}:${route.adminTab}`
        : activeView === "notes"
          ? `${activeView}:${route.targetId ?? ""}`
          : activeView

  const chatAgents = useMemo<SavedAssistant[]>(
    () => [
      ...agents.map((agent) => ({
        id: agent.id,
        versionId: agent.versionId ?? "",
        version: agent.version ?? 1,
        name: agent.name,
        description: agent.description,
        icon: agent.icon,
        visibility: agent.visibility,
        instructions: agent.instructions ?? "",
        endpointId: agent.endpointId,
        model: agent.model,
        useMemory: agent.useMemory,
        deepContext: agent.deepContext,
        kind: agent.kind,
        connectionId: agent.connectionId,
        status: agent.status,
        credentialConfigured: agent.credentialConfigured,
        capabilities: agent.capabilities,
        skills: agent.skills,
        delegationAgentIds: agent.delegationAgentIds,
        agentCard: agent.agentCard,
        createdAt: agent.createdAt,
        updatedAt: agent.updatedAt,
      })),
      ...savedAssistants.filter(
        (assistant) => !agents.some((agent) => agent.id === assistant.id)
      ),
    ],
    [agents, savedAssistants]
  )

  const navigate = useCallback(
    (
      view: ViewId,
      conversationId: string | null = null,
      replace = false,
      sessionId: string | null = null,
      settingsTab: import("@/lib/types").SettingsTab = "workspace",
      adminTab: AdminTab = "overview",
      agentTab: AgentTab = "tasks"
    ) => {
      if (view !== "chat") {
        setConversationRouteTarget(null)
      }
      const isInternalChatReplace =
        view === "chat" && replace && conversationId !== null
      if (view === "chat") {
        if (conversationId === null) setDraftAssistantId(null)
        activeConversationRef.current = conversationId
        if (!isInternalChatReplace) {
          setConversationRouteTarget({ id: conversationId })
          pendingConversationIdRef.current = null
          pendingConversationRef.current = null
          pendingConversationAddedRef.current = false
          setPendingConversationId(null)
          setPendingConversation(null)
        }
      }
      const path = workspacePath(
        view,
        conversationId,
        sessionId,
        settingsTab,
        adminTab,
        agentTab
      )

      // A newly-created chat is already mounted in the current Assistant UI
      // runtime. Replacing the URL through the App Router would request a new
      // RSC payload while a response is streaming, which looks like a page
      // refresh and can briefly rebuild the thread. The native History API is
      // integrated with Next's App Router and keeps this same-view handoff
      // client-side.
      if (isInternalChatReplace) {
        if (
          typeof window !== "undefined" &&
          `${window.location.pathname}${window.location.search}` !== path
        ) {
          window.history.replaceState(window.history.state, "", path)
        }
        return
      }

      if (replace) {
        router.replace(path, { scroll: false })
      } else {
        router.push(path, { scroll: false })
      }
    },
    [router]
  )

  useEffect(() => {
    if (route.legacyRedirect && pathname !== route.legacyRedirect) {
      router.replace(route.legacyRedirect, { scroll: false })
    }
  }, [pathname, route.legacyRedirect, router])

  const promotePendingConversation = useCallback(
    (id: string) => {
      if (!pendingConversationAddedRef.current) {
        const conversation = pendingConversationRef.current
        if (conversation && !conversation.temporary) {
          setConversations((current) => [
            conversation,
            ...current.filter((item) => item.id !== conversation.id),
          ])
        }
        pendingConversationAddedRef.current = true
      }
      // Keep the pending id alive until the route catches up. This preserves
      // the mounted chat runtime while the first message is being sent.
      navigate("chat", id, true)
    },
    [navigate]
  )

  const ensureConversationForContext = useCallback(
    async ({
      activate = true,
      assistantId,
      inheritRepositories,
      temporary,
    }: {
      activate?: boolean
      assistantId?: string | null
      inheritRepositories?: boolean
      temporary?: boolean
    } = {}) => {
      const selectedAssistantId =
        assistantId !== undefined ? assistantId : draftAssistantId
      // A chat opened from the history is known before the address follows.
      if (conversationRouteTarget?.id) return conversationRouteTarget.id
      // A root chat can hold a server-side context draft without changing the
      // URL. The draft is promoted to a normal history item only when the
      // user sends the first message (or another action explicitly activates
      // it).
      if (!requestedConversationId && pendingConversationIdRef.current) {
        const id = pendingConversationIdRef.current
        activeConversationRef.current = id
        if (activate) promotePendingConversation(id)
        return id
      }
      if (!requestedConversationId && !pendingConversationId) {
        activeConversationRef.current = null
      }
      if (activeConversationRef.current) return activeConversationRef.current

      if (conversationCreationRef.current) {
        const id = await conversationCreationRef.current
        if (activate) promotePendingConversation(id)
        return id
      }

      const creation = api
        .post<{ conversation: Conversation }>("/api/v1/conversations", {
          assistantId: selectedAssistantId || undefined,
          inheritRepositories: inheritRepositories === true,
          temporary: temporary === true,
        })
        .then((result) => {
          if (result.conversation.temporary)
            setTemporaryConversations((current) => [
              result.conversation,
              ...current,
            ])
          activeConversationRef.current = result.conversation.id
          pendingConversationIdRef.current = result.conversation.id
          pendingConversationRef.current = result.conversation
          pendingConversationAddedRef.current = false
          setPendingConversationId(result.conversation.id)
          setPendingConversation(result.conversation)
          return result.conversation.id
        })
        .finally(() => {
          conversationCreationRef.current = null
        })
      conversationCreationRef.current = creation
      const id = await creation
      if (activate) promotePendingConversation(id)
      return id
    },
    [
      conversationRouteTarget,
      draftAssistantId,
      pendingConversationId,
      promotePendingConversation,
      requestedConversationId,
    ]
  )

  // Leaving a temporary chat deletes it. The delay covers the moment in which
  // the address and the open chat do not match yet. A chat whose browser is
  // closed is removed by the server.
  useEffect(() => {
    const left = temporaryConversations.filter(
      ({ id }) => activeView !== "chat" || id !== activeConversationId
    )
    if (!left.length) return
    const timer = window.setTimeout(() => {
      for (const { id } of left) {
        void api.delete(`/api/v1/conversations/${id}`).catch(() => undefined)
        invalidateConversationCache(
          `${activeOrganizationId ?? "none"}:${user?.id}`,
          id
        )
        try {
          purgeConversationStorage(id, [localStorage, sessionStorage])
        } catch {
          /* Storage is optional. */
        }
        if (pendingConversationIdRef.current === id) {
          pendingConversationIdRef.current = null
          pendingConversationRef.current = null
          pendingConversationAddedRef.current = false
          setPendingConversationId(null)
          setPendingConversation(null)
        }
      }
      setTemporaryConversations((current) =>
        current.filter((item) => !left.includes(item))
      )
    }, 1000)
    return () => window.clearTimeout(timer)
  }, [
    activeConversationId,
    activeOrganizationId,
    activeView,
    temporaryConversations,
    user?.id,
  ])

  const startChatWithTranscription = useCallback(
    async (sessionId: string) => {
      const result = await api.post<{ conversation: Conversation }>(
        "/api/v1/conversations",
        {
          assistantId: draftAssistantId || undefined,
        }
      )
      await api.post(
        `/api/v1/conversations/${result.conversation.id}/context/transcription/${sessionId}`
      )
      setConversations((current) => {
        if (current.some((item) => item.id === result.conversation.id)) {
          return current
        }
        return [result.conversation, ...current]
      })
      navigate("chat", result.conversation.id)
    },
    [draftAssistantId, navigate]
  )

  const settlePendingConversation = useCallback(() => {
    const id = pendingConversationIdRef.current
    if (!id) return
    if (requestedConversationId === id) {
      pendingConversationIdRef.current = null
      pendingConversationRef.current = null
      pendingConversationAddedRef.current = false
      setPendingConversationId(null)
      setPendingConversation(null)
      return
    }
    if (requestedConversationId) return
    navigate("chat", id, true)
  }, [navigate, requestedConversationId])

  const handleConversationMissing = useCallback(() => {
    const missingId =
      requestedConversationId ?? pendingConversationIdRef.current
    if (missingId) {
      setConversations((current) =>
        current.filter((conversation) => conversation.id !== missingId)
      )
      setArchivedConversations((current) =>
        current.filter((conversation) => conversation.id !== missingId)
      )
    }
    pendingConversationIdRef.current = null
    pendingConversationRef.current = null
    pendingConversationAddedRef.current = false
    setPendingConversationId(null)
    setPendingConversation(null)
    navigate("chat", null, true)
  }, [navigate, requestedConversationId])

  const selectOrganization = useCallback(
    (organizationId: string) => {
      if (
        !organizations.some(
          (organization) => organization.id === organizationId
        )
      ) {
        return
      }
      api.setOrganizationId(organizationId)
      setActiveOrganizationId(organizationId)
      setReloadToken((value) => value + 1)
    },
    [organizations]
  )

  const handleOrganizationCreated = useCallback(
    (organization: Organization) => {
      setOrganizations((current) => [
        ...current.filter((item) => item.id !== organization.id),
        organization,
      ])
      api.setOrganizationId(organization.id)
      setActiveOrganizationId(organization.id)
      setReloadToken((value) => value + 1)
    },
    []
  )

  const handleOrganizationUpdated = useCallback(
    (organization: Organization) => {
      setOrganizations((current) =>
        current.map((item) =>
          item.id === organization.id ? organization : item
        )
      )
    },
    []
  )

  const handleOrganizationRemoved = useCallback(
    (organizationId: string) => {
      const remaining = organizations.filter(
        (item) => item.id !== organizationId
      )
      const nextOrganization = remaining[0]
      setOrganizations(remaining)
      api.setOrganizationId(nextOrganization?.id ?? null)
      setActiveOrganizationId(nextOrganization?.id ?? null)
      setReloadToken((value) => value + 1)
    },
    [organizations]
  )

  const handleArchiveConversation = useCallback(
    async (conversationId: string, archived: boolean) => {
      setActionError("")
      try {
        await api.patch(`/api/v1/conversations/${conversationId}`, { archived })
        await refreshConversations()
        if (archived && requestedConversationId === conversationId) {
          navigate("chat")
        }
      } catch (caught) {
        setActionError(
          caught instanceof Error
            ? caught.message
            : "The conversation could not be updated."
        )
      }
    },
    [navigate, refreshConversations, requestedConversationId]
  )

  const handleRenameConversation = useCallback(
    async (conversationId: string, title: string) => {
      setActionError("")
      try {
        await api.patch(`/api/v1/conversations/${conversationId}`, { title })
        await refreshConversations()
      } catch (caught) {
        const error =
          caught instanceof Error
            ? caught
            : new Error("The conversation could not be renamed.")
        setActionError(error.message)
        throw error
      }
    },
    [refreshConversations]
  )

  const handleShareConversation = useCallback(
    async (conversationId: string, visibility: "private" | "workspace") => {
      setActionError("")
      try {
        await api.patch(`/api/v1/conversations/${conversationId}`, {
          visibility,
        })
        await refreshConversations()
      } catch (caught) {
        setActionError(
          caught instanceof Error
            ? caught.message
            : "The conversation sharing setting could not be updated."
        )
        throw caught
      }
    },
    [refreshConversations]
  )

  const handleDeleteConversation = useCallback((conversation: Conversation) => {
    setDeleteTarget({
      kind: "conversation",
      id: conversation.id,
      title: conversation.title,
    })
  }, [])

  const handleArchiveSession = useCallback(
    async (sessionId: string, archived: boolean) => {
      setActionError("")
      try {
        await api.patch(`/api/v1/transcription/sessions/${sessionId}`, {
          archived,
        })
        await refreshTranscriptionSessions()
        if (archived && requestedSessionId === sessionId) {
          navigate(
            activeView === "video-transcription"
              ? "video-transcription"
              : "transcription"
          )
        }
      } catch (caught) {
        setActionError(
          caught instanceof Error
            ? caught.message
            : "The transcription session could not be updated."
        )
      }
    },
    [activeView, navigate, refreshTranscriptionSessions, requestedSessionId]
  )

  const handleDeleteSession = useCallback((session: TranscriptionSession) => {
    setDeleteTarget({
      kind: "transcription",
      id: session.id,
      title: session.title,
    })
  }, [])

  const confirmDelete = useCallback(async () => {
    if (!deleteTarget) return
    const target = deleteTarget
    setDeleteTarget(null)
    setActionError("")
    try {
      if (target.kind === "conversation") {
        await api.delete(`/api/v1/conversations/${target.id}`)
        await refreshConversations()
        if (requestedConversationId === target.id) navigate("chat")
      } else {
        await api.delete(`/api/v1/transcription/sessions/${target.id}`)
        await refreshTranscriptionSessions()
        if (requestedSessionId === target.id) {
          navigate(
            activeView === "video-transcription"
              ? "video-transcription"
              : "transcription"
          )
        }
      }
    } catch (caught) {
      setActionError(
        caught instanceof Error
          ? caught.message
          : target.kind === "conversation"
            ? "The conversation could not be deleted."
            : "The transcription session could not be deleted."
      )
    }
  }, [
    deleteTarget,
    activeView,
    navigate,
    refreshConversations,
    refreshTranscriptionSessions,
    requestedConversationId,
    requestedSessionId,
  ])

  async function signOut() {
    try {
      await api.post("/api/v1/auth/logout")
    } finally {
      api.setOrganizationId(null)
      router.push("/login")
    }
  }

  const handleTranscriptionSessionCreated = useCallback(
    (
      session: TranscriptionSession,
      view: "transcription" | "video-transcription" = "transcription"
    ) => {
      setTranscriptionSessions((current) => [
        session,
        ...current.filter((item) => item.id !== session.id),
      ])
      setArchivedTranscriptionSessions((current) =>
        current.filter((item) => item.id !== session.id)
      )
      navigate(view, null, true, session.id)
    },
    [navigate]
  )

  const handleTranscriptionSessionsChanged = useCallback(() => {
    void refreshTranscriptionSessions().catch(() => undefined)
  }, [refreshTranscriptionSessions])

  const handleNewTranscriptionSession = useCallback(() => {
    setCreateTranscriptionRequested(true)
    navigate("transcription")
  }, [navigate])

  const handleNewVideoTranscription = useCallback(() => {
    setCreateVideoTranscriptionRequested(true)
    navigate("video-transcription")
  }, [navigate])

  if (status === "loading") return <WorkspaceLoading />

  if (
    status === "maintenance" ||
    (maintenance && user && !user.platformAdmin)
  ) {
    return (
      <WorkspaceMaintenanceScreen
        maintenance={maintenance}
        onRetry={() => setReloadToken((value) => value + 1)}
        onSignOut={() => void signOut()}
      />
    )
  }

  if (status === "error" || !user) {
    const errorStatus = loadErrorStatus || 0
    return (
      <ErrorScreen
        kind={errorPageKind(errorStatus)}
        status={errorStatus || null}
        description={
          errorStatus >= 400 && errorStatus < 500 && errorStatus !== 408
            ? loadError || undefined
            : undefined
        }
        onRetry={() => setReloadToken((value) => value + 1)}
        homeHref={null}
      />
    )
  }

  const tours = availableTours(disabledFeatures, platformConfig?.features)

  return (
    <WorkspaceProviders user={user} key={user.id}>
      <SidebarProvider
        defaultOpen={defaultSidebarOpen}
        id="workspace-shell"
        className="isolate h-full min-h-0 flex-1 overflow-hidden"
      >
        <FocusWorkspaceSidebar
          activeConversationId={activeConversationId}
          activeOrganization={activeOrganization}
          activeSessionId={activeSessionId}
          activeView={activeView}
          actionError={actionError}
          archivedConversations={archivedConversations}
          archivedTranscriptionSessions={archivedTranscriptionSessions}
          conversations={conversations}
          onArchiveConversation={handleArchiveConversation}
          onArchiveSession={handleArchiveSession}
          onDeleteConversation={handleDeleteConversation}
          onDeleteSession={handleDeleteSession}
          onConversationRefresh={() =>
            refreshConversations().then(() => undefined)
          }
          onRenameConversation={handleRenameConversation}
          onShareConversation={handleShareConversation}
          onNewTranscriptionSession={handleNewTranscriptionSession}
          onNewVideoTranscription={handleNewVideoTranscription}
          onNavigate={(
            view,
            conversationId = null,
            sessionId = null,
            settingsTab = "workspace",
            adminTab = "overview"
          ) =>
            navigate(
              view,
              conversationId,
              false,
              sessionId,
              settingsTab,
              adminTab
            )
          }
          historyOpen={historyOpen}
          onHistoryOpenChange={setHistoryOpen}
          onOrganizationSelect={selectOrganization}
          onSignOut={() => void signOut()}
          organizations={organizations}
          disabledFeatures={disabledFeatures}
          transcriptionSessions={transcriptionSessions}
          user={user}
          userInitials={initials}
        />
        <SidebarInset className="isolate min-w-0" id="workspace-inset">
          <WorkspaceHeader
            route={route}
            detailTitle={
              activeView === "chat"
                ? activeConversation?.temporary
                  ? t("Temporary chat")
                  : activeConversation?.title
                : activeSession?.title
            }
          />
          {Object.keys(featureErrors).length > 0 && (
            <Alert className="m-4 mb-0 shrink-0" variant="destructive">
              <AlertTitle>
                {t("Some workspace features need attention")}
              </AlertTitle>
              <AlertDescription className="flex flex-wrap items-center gap-x-2 gap-y-1">
                {Object.entries(featureErrors).map(([key, message]) => (
                  <span key={key}>
                    {key}: {message}
                  </span>
                ))}
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setReloadToken((value) => value + 1)}
                >
                  {t("Retry")}
                </Button>
              </AlertDescription>
            </Alert>
          )}
          {(activeView === "transcription" ||
            activeView === "video-transcription") &&
            disabledFeatures.transcription && (
              <Alert className="m-4 mb-0 shrink-0 border-muted-foreground/20 bg-muted/30">
                <Info />
                <AlertTitle>
                  {activeView === "video-transcription"
                    ? t("Video transcription is disabled")
                    : t("Live transcription is disabled")}
                </AlertTitle>
                <AlertDescription>
                  {t(
                    "This capability was intentionally disabled by a platform administrator."
                  )}
                </AlertDescription>
              </Alert>
            )}
          {activeView === "settings" &&
            (route.settingsTab === "knowledge" ||
              route.settingsTab === "mcp") &&
            disabledFeatures[route.settingsTab] && (
              <Alert className="m-4 mb-0 shrink-0 border-muted-foreground/20 bg-muted/30">
                <Info />
                <AlertTitle>
                  {route.settingsTab === "knowledge" ? t("Knowledge") : "MCP"}{" "}
                  {t("is disabled")}
                </AlertTitle>
                <AlertDescription>
                  {t(
                    "This capability was intentionally disabled by a platform administrator."
                  )}
                </AlertDescription>
              </Alert>
            )}
          <div
            key={workspaceViewKey}
            className={cn(
              "workspace-view-enter min-h-0 w-full flex-1",
              activeView === "transcription" ||
                activeView === "video-transcription" ||
                activeView === "speaker-library" ||
                (activeView === "tools" &&
                  (route.targetId === "redaction" ||
                    route.targetId === "pseudonymize" ||
                    route.targetId === "compare")) ||
                // A sitting opened in the Bundestag area is a transcript view too.
                (activeView === "bundestag" && requestedSessionId)
                ? "flex overflow-hidden"
                : activeView === "chat"
                  ? "flex flex-col overflow-hidden"
                  : "mx-auto max-w-[1440px] overflow-y-auto p-4 sm:p-6 lg:p-8"
            )}
          >
            {!isKnownWorkspaceRoute(pathname ?? "/") && (
              <ErrorScreen kind="not-found" status={404} />
            )}
            {isKnownWorkspaceRoute(pathname ?? "/") &&
              activeView === "chat" && (
                <ChatView
                  introUserId={user.id}
                  displayName={user.displayName}
                  key={`chat:${activeOrganizationId ?? "none"}:${user.id}`}
                  // The picker is now fed by the canonical agent catalog. The
                  // compatibility assistant list remains available to the
                  // legacy editor below.
                  assistants={chatAgents}
                  cacheScope={`${activeOrganizationId ?? "none"}:${user.id}`}
                  conversationId={activeConversationId}
                  conversation={activeConversation}
                  endpoints={endpoints}
                  mcpServers={servers}
                  notes={notes}
                  onAssistantSelectionChange={setDraftAssistantId}
                  onEnsureConversation={ensureConversationForContext}
                  onConversationCreated={(conversation) => {
                    setDraftAssistantId(conversation.assistantId ?? null)
                    const add = conversation.temporary
                      ? setTemporaryConversations
                      : setConversations
                    add((current) => {
                      if (current.some((item) => item.id === conversation.id)) {
                        return current
                      }
                      return [conversation, ...current]
                    })
                    navigate("chat", conversation.id, true)
                  }}
                  onConversationUpdated={() => {
                    void refreshConversations().catch(() => undefined)
                  }}
                  onConversationSettled={settlePendingConversation}
                  onConversationMissing={handleConversationMissing}
                  onNavigate={(view) => navigate(view, null)}
                  onOpenHistory={() => setHistoryOpen(true)}
                />
              )}
            {activeView === "transcription" &&
              sessionViewMatches &&
              (disabledFeatures.transcription ? (
                <FeatureDisabledPanel label={t("Live transcription")} />
              ) : (
                <LiveTranscriptionView
                  endpoints={endpoints}
                  onStartChat={startChatWithTranscription}
                  onSessionCreated={handleTranscriptionSessionCreated}
                  onSessionsChanged={handleTranscriptionSessionsChanged}
                  onCreateSessionRequestHandled={() => {
                    setCreateTranscriptionRequested(false)
                    if (liveSetupRequested)
                      router.replace("/live-transcription", { scroll: false })
                  }}
                  createSessionRequested={
                    createTranscriptionRequested || liveSetupRequested
                  }
                  sessionId={activeSessionId}
                  sessions={transcriptionSessions.filter(
                    (session) => session.kind !== "video"
                  )}
                  user={user}
                />
              ))}
            {(activeView === "transcription" ||
              activeView === "video-transcription" ||
              activeView === "bundestag") &&
            sessionViewMatches &&
            activeSessionId &&
            // A scheduled session has no transcript to ask about yet.
            !transcriptionSessions.some(
              (session) =>
                session.id === activeSessionId && session.status === "waiting"
            ) &&
            !disabledFeatures.transcription &&
            !disabledFeatures.chat ? (
              <TranscriptChatDock
                key={activeSessionId}
                onOpenFullChat={(conversationId) =>
                  navigate("chat", conversationId)
                }
                renderChat={(conversation) => (
                  <ChatView
                    assistants={chatAgents}
                    cacheScope={`${activeOrganizationId ?? "none"}:${user.id}`}
                    conversation={conversation}
                    conversationId={conversation.id}
                    displayName={user.displayName}
                    embedded
                    endpoints={endpoints}
                    key={conversation.id}
                    mcpServers={servers}
                    notes={notes}
                    onConversationUpdated={() => {
                      void refreshConversations().catch(() => undefined)
                    }}
                  />
                )}
                sessionId={activeSessionId}
              />
            ) : null}
            {activeView === "speaker-library" &&
              (disabledFeatures.transcription ? (
                <FeatureDisabledPanel label={t("Speaker library")} />
              ) : (
                <VoiceDirectory
                  endpoints={endpoints}
                  key={activeOrganizationId}
                  onLive={handleNewTranscriptionSession}
                  onVideo={handleNewVideoTranscription}
                />
              ))}
            {activeView === "video-transcription" &&
              sessionViewMatches &&
              (disabledFeatures.transcription ? (
                <FeatureDisabledPanel label={t("Video transcription")} />
              ) : (
                <VideoTranscriptionView
                  libraryRevision={transcriptionSessions
                    .filter((session) => session.kind === "video")
                    .map((session) => `${session.id}:${session.updatedAt}`)
                    .join("|")}
                  endpoints={endpoints}
                  onStartChat={startChatWithTranscription}
                  onSessionCreated={(session) =>
                    handleTranscriptionSessionCreated(
                      session,
                      "video-transcription"
                    )
                  }
                  onSessionsChanged={handleTranscriptionSessionsChanged}
                  onCreateSessionRequestHandled={() =>
                    setCreateVideoTranscriptionRequested(false)
                  }
                  createSessionRequested={createVideoTranscriptionRequested}
                  sessionId={activeSessionId}
                  user={user}
                />
              ))}
            {activeView === "settings" && (
              <SettingsShell
                activeOrganizationId={activeOrganization?.id ?? null}
                activeTab={route.settingsTab}
                endpoints={endpoints}
                mcpServers={servers}
                onOrganizationSelect={selectOrganization}
                onOrganizationCreated={handleOrganizationCreated}
                onOrganizationUpdated={handleOrganizationUpdated}
                onOrganizationRemoved={handleOrganizationRemoved}
                onEndpointsChange={setEndpoints}
                onMCPChange={setServers}
                resourceErrors={{
                  endpoints: featureErrors.endpoints,
                  mcp: featureErrors.mcp,
                }}
                onRetryResource={() => setReloadToken((value) => value + 1)}
                onTabChange={(tab) =>
                  navigate("settings", null, false, null, tab)
                }
                organizations={organizations}
                user={user}
              />
            )}
            {activeView === "profile" && (
              <ProfileView
                organization={activeOrganization}
                onUserChange={setUser}
                user={user}
              />
            )}
            {activeView === "bundestag" &&
              (disabledFeatures.transcription ? (
                <FeatureDisabledPanel label={t("Live transcription")} />
              ) : bundestagEnabled ? (
                activeSessionId && sessionViewMatches ? (
                  <LiveTranscriptionView
                    endpoints={endpoints}
                    onStartChat={startChatWithTranscription}
                    onSessionCreated={handleTranscriptionSessionCreated}
                    onSessionsChanged={handleTranscriptionSessionsChanged}
                    onCreateSessionRequestHandled={() => undefined}
                    sessionId={activeSessionId}
                    sessions={transcriptionSessions.filter(
                      (session) => session.kind !== "video"
                    )}
                    user={user}
                  />
                ) : (
                  <BundestagView
                    key={activeOrganization?.id}
                    ownerId={user?.id ?? ""}
                  />
                )
              ) : platformConfigLoading ? null : (
                <FeatureDisabledPanel label={t("Bundestag")} />
              ))}
            {activeView === "tools" && (
              <ToolsView
                key={activeOrganization?.id}
                tool={
                  isWorkspaceTool(route.targetId)
                    ? (route.targetId as WorkspaceToolId)
                    : null
                }
                endpoints={endpoints}
                aiDisabled={Boolean(disabledFeatures.chat)}
              />
            )}
            {activeView === "templates" && (
              <TemplatesView key={activeOrganization?.id} />
            )}
            {activeView === "prompts" && (
              <PromptsView key={activeOrganization?.id} />
            )}
            {activeView === "help" && (
              <HelpView
                articleId={route.targetId ?? null}
                tours={tours}
                audience={{
                  workspaceRole: activeOrganization?.role,
                  platformAdmin: Boolean(user?.platformAdmin),
                  bundestagEnabled,
                }}
              />
            )}
            {activeView === "knowledge" &&
              (disabledFeatures.knowledge ? (
                <FeatureDisabledPanel label={t("Knowledge")} />
              ) : (
                <KnowledgeWorkspace
                  notes={notes}
                  onNotesChange={setNotes}
                  onNavigate={(view, conversationId = null) =>
                    navigate(view, conversationId)
                  }
                  onProjectsChange={setProjects}
                  onSourcesChange={setSources}
                  projects={projects}
                  sources={sources}
                  transcriptionSessions={transcriptionSessions}
                />
              ))}
            {activeView === "agents" && (
              <AgentsView
                activeTab={route.agentTab}
                agents={agents}
                endpoints={endpoints}
                mcpServers={servers}
                knowledgeSources={sources}
                disabled={Boolean(disabledFeatures.agents)}
                onAgentsChange={setAgents}
                onTabChange={(tab) =>
                  navigate(
                    "agents",
                    null,
                    false,
                    null,
                    "workspace",
                    "overview",
                    tab
                  )
                }
              />
            )}
            {activeView === "admin" && (
              <PlatformAdminShell
                activeTab={route.adminTab}
                onTabChange={(tab) =>
                  navigate("admin", null, false, null, "workspace", tab)
                }
                user={user}
              />
            )}
          </div>
        </SidebarInset>
        <JustyTour key={`${user.id}:${activeOrganizationId}`} tours={tours} />
        {isKnownWorkspaceRoute(pathname ?? "/") && (
          <JustyCompanion
            key={[
              user.id,
              activeOrganizationId,
              pathname,
              route.settingsTab,
              route.adminTab,
              route.agentTab,
            ].join(":")}
            scope={`${activeOrganizationId ?? "none"}:${user.id}`}
            route={route}
            audience={{
              workspaceRole: activeOrganization?.role,
              platformAdmin: Boolean(user.platformAdmin),
              bundestagEnabled,
            }}
            tours={tours}
            onChat={disabledFeatures.chat ? undefined : () => navigate("chat")}
          />
        )}
      </SidebarProvider>
      <AlertDialog
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null)
        }}
        open={deleteTarget !== null}
      >
        <AlertDialogContent>
          <AlertDialogTitle>
            {t("Delete")}{" "}
            {deleteTarget?.kind === "conversation"
              ? "chat"
              : t("live transcription")}
            ?
          </AlertDialogTitle>
          <AlertDialogDescription>
            “{deleteTarget?.title}
            {t(
              "” and its stored data will be permanently removed. This action cannot be undone."
            )}
          </AlertDialogDescription>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("Cancel")}</AlertDialogCancel>
            <AlertDialogAction
              tone="destructive"
              onClick={() => void confirmDelete()}
            >
              {t("Delete permanently")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </WorkspaceProviders>
  )
}

function WorkspaceLoading() {
  const { t } = useTranslations()

  return (
    <main
      className="flex min-h-full flex-1 items-center justify-center bg-background p-6"
      role="status"
      aria-live="polite"
      aria-busy="true"
    >
      <div className="flex w-full max-w-sm flex-col items-center gap-3 text-center">
        <BrandMark className="size-10" />
        <p className="text-sm text-muted-foreground">{t("Loading JustAI…")}</p>
      </div>
    </main>
  )
}

function FeatureDisabledPanel({ label }: { label: string }) {
  const { t } = useTranslations()

  return (
    <div className="flex min-h-0 flex-1 items-center justify-center p-6">
      <Alert className="max-w-md border-muted-foreground/20 bg-muted/30">
        <Info />
        <AlertTitle>
          {label} {t("is currently disabled")}
        </AlertTitle>
        <AlertDescription>
          {t(
            "A platform administrator has intentionally disabled this capability. It will be available again when the platform control is enabled."
          )}
        </AlertDescription>
      </Alert>
    </div>
  )
}

function WorkspaceHeader({
  route,
  detailTitle,
}: {
  route: WorkspaceRoute
  detailTitle?: string
}) {
  const { t } = useTranslations()
  const folderTrail = useFolderTrail()
  const crumbs = workspaceBreadcrumbs(route, detailTitle)
  const folders = route.view === "knowledge" ? (folderTrail?.items ?? []) : []
  return (
    <header className="flex h-12 shrink-0 items-center gap-2 border-b border-border/60 px-3">
      <SidebarTrigger className="-ml-1 md:hidden" />
      <Separator className="mr-1 h-4 md:hidden" orientation="vertical" />
      <Breadcrumb size="sm" className="min-w-0 flex-1">
        <Breadcrumb.List>
          <Breadcrumb.Item>
            <Breadcrumb.Link aria-label={t("Home")} render={<Link href="/" />}>
              <Home aria-hidden="true" className="size-3.5" />
            </Breadcrumb.Link>
          </Breadcrumb.Item>
          {crumbs.map((crumb, index) => {
            const label = crumb.literal ? crumb.label : t(crumb.label)
            const current = index === crumbs.length - 1 && folders.length === 0
            return (
              <Breadcrumb.Item key={`${index}:${crumb.label}`}>
                {current ? (
                  <Breadcrumb.Page>{label}</Breadcrumb.Page>
                ) : crumb.href ? (
                  <Breadcrumb.Link render={<Link href={crumb.href} />}>
                    {label}
                  </Breadcrumb.Link>
                ) : folders.length > 0 && index === crumbs.length - 1 ? (
                  <Breadcrumb.Link
                    render={
                      <button
                        type="button"
                        onClick={() => folderTrail?.select("all")}
                      />
                    }
                  >
                    {label}
                  </Breadcrumb.Link>
                ) : (
                  <span className="truncate text-muted-foreground">
                    {label}
                  </span>
                )}
              </Breadcrumb.Item>
            )
          })}
          {folders.map((folder, index) => (
            <Breadcrumb.Item key={folder.id}>
              {index === folders.length - 1 ? (
                <Breadcrumb.Page>{folder.name}</Breadcrumb.Page>
              ) : (
                <Breadcrumb.Link
                  render={
                    <button
                      type="button"
                      onClick={() => folderTrail?.select(folder.id)}
                    />
                  }
                >
                  {folder.name}
                </Breadcrumb.Link>
              )}
            </Breadcrumb.Item>
          ))}
        </Breadcrumb.List>
      </Breadcrumb>
      <div
        className="ml-auto flex min-w-0 items-center gap-2"
        id={PAGE_ACTIONS_SLOT_ID}
      />
    </header>
  )
}
