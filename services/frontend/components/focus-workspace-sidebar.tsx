"use client"
import { ToastFeedback } from "@/components/toast-feedback"

import { useTranslations } from "@/components/locale-provider"
import { useBundestagEnabled } from "@/components/platform-config"
import { useMemo, useState, type ComponentType, type SVGProps } from "react"
import {
  Archive,
  ChevronDown,
  ChevronRight,
  LogOut,
  MoreHorizontal,
  Plus,
  RotateCcw,
  Trash2,
  UserRound,
  Wrench,
} from "lucide-react"
import { HugeiconsIcon } from "@hugeicons/react"
import {
  Robot01Icon,
  BankIcon,
  BookBookmark02Icon,
  FileVideoIcon,
  Folder01Icon,
  File01Icon,
  HeadphonesIcon,
  UserGroupIcon,
  BubbleChatIcon,
  Search01Icon,
  Settings02Icon,
  Shield01Icon,
  HelpCircleIcon,
} from "@hugeicons/core-free-icons"

type SidebarIcon = ComponentType<SVGProps<SVGSVGElement>>

function sidebarIcon(
  icon: React.ComponentProps<typeof HugeiconsIcon>["icon"]
): SidebarIcon {
  return function SidebarGlyph(props) {
    return (
      <HugeiconsIcon
        icon={icon}
        {...props}
        strokeWidth={Number(props.strokeWidth ?? 1.75)}
      />
    )
  }
}

const Bot = sidebarIcon(Robot01Icon)
const BookMarked = sidebarIcon(BookBookmark02Icon)
const Landmark = sidebarIcon(BankIcon)
const FileVideo = sidebarIcon(FileVideoIcon)
const FolderKanban = sidebarIcon(Folder01Icon)
const FileText = sidebarIcon(File01Icon)
const Headphones = sidebarIcon(HeadphonesIcon)
const MessageSquare = sidebarIcon(BubbleChatIcon)
const Search = sidebarIcon(Search01Icon)
const Settings2 = sidebarIcon(Settings02Icon)
const ShieldCheck = sidebarIcon(Shield01Icon)
const CircleHelp = sidebarIcon(HelpCircleIcon)

import { BrandMark } from "@/components/brand-mark"
import { AssistantThreadList } from "@/components/assistant-ui/thread-list"
import { GlobalSearchDialog } from "@/components/global-search-dialog"
import { NotificationCenter } from "@/components/notification-center"
import { WhatsNewNavItem } from "@/components/whats-new"
import { LanguageMenu } from "@/components/language-switcher"
import { ThemeMenu } from "@/components/theme-switcher"

import { Avatar } from "@/components/panelui/avatar"
import { Badge } from "@/components/panelui/badge"
import { Button } from "@/components/panelui/button"
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible"
import {
  Menu as DropdownMenu,
  MenuContent as DropdownMenuContent,
  MenuGroup as DropdownMenuGroup,
  MenuItem as DropdownMenuItem,
  MenuGroupLabel as DropdownMenuLabel,
  MenuSeparator as DropdownMenuSeparator,
  MenuTrigger as DropdownMenuTrigger,
} from "@/components/panelui/menu"
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty"
import {
  Dialog,
  DialogContent,
  DialogBody,
  DialogHeader,
  DialogTitle,
} from "@/components/panelui/dialog"
import { Input } from "@/components/panelui/input"
import { Sidebar, useSidebar } from "@/components/ui/sidebar"
import { NavRail } from "@/components/panelui/nav-rail"
import type {
  Conversation,
  Organization,
  TranscriptionSession,
  User,
  SettingsTab,
  AdminTab,
  ViewId,
} from "@/lib/types"
import { cn } from "@/lib/utils"
import { resolveAPIURL } from "@/lib/api"
import { versionedAvatarURL } from "@/lib/identity"

export const railNavigation: Array<{
  id: ViewId
  label: string
  hint: string
  icon: SidebarIcon
  group: string
  feature?: string
  /** An opt-in feature: the item is left out unless the feature is on. */
  optIn?: "bundestag"
}> = [
  {
    id: "chat",
    label: "Chat",
    hint: "Conversations",
    icon: MessageSquare,
    group: "Create",
  },
  {
    id: "agents",
    label: "Agents",
    hint: "Native and connected agents",
    icon: Bot,
    group: "Create",
  },
  {
    id: "tools",
    label: "Tools",
    hint: "Open the tool catalog",
    icon: Wrench,
    group: "Create",
  },
  {
    id: "prompts",
    label: "Prompts",
    hint: "Saved prompts for any chat",
    icon: BookMarked,
    group: "Create",
  },
  {
    id: "transcription",
    label: "Live transcription",
    hint: "Rooms and transcripts",
    icon: Headphones,
    group: "Capture",
    feature: "transcription",
  },
  {
    id: "video-transcription",
    label: "Video transcription",
    hint: "Upload and transcribe videos",
    icon: FileVideo,
    group: "Capture",
    feature: "transcription",
  },
  {
    id: "speaker-library",
    label: "Speaker library",
    hint: "Manage saved voices",
    icon: sidebarIcon(UserGroupIcon),
    group: "Capture",
    feature: "transcription",
  },
  {
    id: "bundestag",
    label: "Bundestag",
    hint: "Debates, sittings and topics",
    icon: Landmark,
    group: "Capture",
    feature: "transcription",
    optIn: "bundestag",
  },
  {
    id: "templates",
    label: "Templates",
    hint: "Reusable document templates",
    icon: FileText,
    group: "Storage",
  },
  {
    id: "knowledge",
    label: "Storage",
    hint: "Folders, files, and transcripts",
    icon: FolderKanban,
    group: "Storage",
  },
]

type FocusWorkspaceSidebarProps = {
  activeView: ViewId
  activeConversationId: string | null
  activeSessionId: string | null
  activeOrganization: Organization | undefined
  organizations: Organization[]
  conversations: Conversation[]
  archivedConversations: Conversation[]
  transcriptionSessions: TranscriptionSession[]
  archivedTranscriptionSessions: TranscriptionSession[]
  actionError: string
  user: User
  userInitials: string
  historyOpen: boolean
  onHistoryOpenChange: (open: boolean) => void
  onNavigate: (
    view: ViewId,
    conversationId?: string | null,
    sessionId?: string | null,
    settingsTab?: SettingsTab,
    adminTab?: AdminTab
  ) => void
  onOrganizationSelect: (organizationId: string) => void
  onArchiveConversation: (conversationId: string, archived: boolean) => void
  onDeleteConversation: (conversation: Conversation) => void
  onRenameConversation: (
    conversationId: string,
    title: string
  ) => void | Promise<void>
  onShareConversation: (
    conversationId: string,
    visibility: "private" | "workspace"
  ) => void | Promise<void>
  onConversationRefresh?: () => void | Promise<void>
  onArchiveSession: (sessionId: string, archived: boolean) => void
  onDeleteSession: (session: TranscriptionSession) => void
  onNewTranscriptionSession: () => void
  onNewVideoTranscription: () => void
  onSignOut: () => void
  disabledFeatures: Record<string, string>
}

type RecencyGroup<T> = {
  label: string
  items: T[]
}

type CreateAction = {
  label: string
  hint: string
  icon: SidebarIcon
  onClick: () => void
  disabled?: boolean
}

export function FocusWorkspaceSidebar({
  activeView,
  activeConversationId,
  activeSessionId,
  activeOrganization,
  organizations,
  conversations,
  archivedConversations,
  transcriptionSessions,
  archivedTranscriptionSessions,
  actionError,
  user,
  historyOpen,
  onHistoryOpenChange,
  onNavigate,
  onOrganizationSelect,
  onArchiveConversation,
  onDeleteConversation,
  onRenameConversation,
  onShareConversation,
  onConversationRefresh,
  onArchiveSession,
  onDeleteSession,
  onNewTranscriptionSession,
  onNewVideoTranscription,
  onSignOut,
  disabledFeatures,
}: FocusWorkspaceSidebarProps) {
  const { t } = useTranslations()

  const [historyQuery, setHistoryQuery] = useState("")
  const [sessionQuery, setSessionQuery] = useState("")
  const [searchOpen, setSearchOpen] = useState(false)
  const [archivedSessionsOpen, setArchivedSessionsOpen] = useState(false)
  const { setOpenMobile, setOpen, state, isMobile } = useSidebar()
  const collapsed = state === "collapsed" && !isMobile
  const [historyDialogOpen, setHistoryDialogOpen] = useState(false)
  const closeOverlays = () => {
    setOpenMobile(false)
    setHistoryDialogOpen(false)
  }

  const historyView =
    activeView === "chat" ||
    activeView === "transcription" ||
    activeView === "video-transcription" ||
    activeView === "bundestag"
  const bundestagEnabled = useBundestagEnabled()
  const navigation = railNavigation
    .filter((item) => item.optIn !== "bundestag" || bundestagEnabled)
    .map((item) => ({
      ...item,
      label: t(item.label),
      hint: t(item.hint),
    }))

  const createAction: CreateAction | null =
    activeView === "chat"
      ? {
          label: t("New conversation"),
          hint: t("Start a new conversation"),
          icon: Plus,
          onClick: () => onNavigate("chat"),
        }
      : activeView === "transcription"
        ? {
            label: t("New live session"),
            hint: t("Create a live transcription room"),
            icon: Headphones,
            onClick: onNewTranscriptionSession,
            disabled: Boolean(disabledFeatures.transcription),
          }
        : activeView === "video-transcription"
          ? {
              label: t("New video transcription"),
              hint: t("Upload and transcribe a video"),
              icon: FileVideo,
              onClick: onNewVideoTranscription,
              disabled: Boolean(disabledFeatures.transcription),
            }
          : null
  const CreateIcon = createAction?.icon ?? Plus

  // While the Bundestag module is on, its sittings are listed in its own area.
  const liveSessions = useMemo(
    () =>
      transcriptionSessions.filter(
        (session) =>
          session.kind !== "video" && !(bundestagEnabled && session.bundestag)
      ),
    [transcriptionSessions, bundestagEnabled]
  )
  const bundestagSessions = useMemo(
    () =>
      transcriptionSessions.filter(
        (session) => bundestagEnabled && Boolean(session.bundestag)
      ),
    [transcriptionSessions, bundestagEnabled]
  )
  const videoSessions = useMemo(
    () => transcriptionSessions.filter((session) => session.kind === "video"),
    [transcriptionSessions]
  )
  const archivedLiveSessions = useMemo(
    () =>
      archivedTranscriptionSessions.filter(
        (session) =>
          session.kind !== "video" && !(bundestagEnabled && session.bundestag)
      ),
    [archivedTranscriptionSessions, bundestagEnabled]
  )
  const archivedBundestagSessions = useMemo(
    () =>
      archivedTranscriptionSessions.filter(
        (session) => bundestagEnabled && Boolean(session.bundestag)
      ),
    [archivedTranscriptionSessions, bundestagEnabled]
  )
  const archivedVideoSessions = useMemo(
    () =>
      archivedTranscriptionSessions.filter(
        (session) => session.kind === "video"
      ),
    [archivedTranscriptionSessions]
  )
  const visibleSessions =
    activeView === "video-transcription"
      ? videoSessions
      : activeView === "bundestag"
        ? bundestagSessions
        : liveSessions
  const visibleArchivedSessions =
    activeView === "video-transcription"
      ? archivedVideoSessions
      : activeView === "bundestag"
        ? archivedBundestagSessions
        : archivedLiveSessions
  const filteredSessions = useMemo(() => {
    const query = sessionQuery.trim().toLocaleLowerCase()
    if (!query) return visibleSessions
    return visibleSessions.filter((session) =>
      session.title.toLocaleLowerCase().includes(query)
    )
  }, [sessionQuery, visibleSessions])
  const filteredArchivedSessions = useMemo(() => {
    const query = sessionQuery.trim().toLocaleLowerCase()
    if (!query) return visibleArchivedSessions
    return visibleArchivedSessions.filter((session) =>
      session.title.toLocaleLowerCase().includes(query)
    )
  }, [sessionQuery, visibleArchivedSessions])
  const sessionGroups = useMemo(
    () => groupByRecency(filteredSessions),
    [filteredSessions]
  )
  const archivedSessionGroups = useMemo(
    () => groupByRecency(filteredArchivedSessions),
    [filteredArchivedSessions]
  )

  function navigateFromRail(view: ViewId) {
    const railItem = navigation.find((item) => item.id === view)
    if (railItem?.feature && disabledFeatures[railItem.feature]) return

    if (view === "chat") {
      // The primary rail is a creation shortcut. Conversation history remains
      // available in the secondary rail, where reopening an existing item is
      // an explicit choice.
      onNavigate("chat", null)
      return
    }

    onNavigate(view)
  }

  // The backend stores an English placeholder until the first message names the
  // conversation; show it in the user's language.
  const displayTitle = (title: string) =>
    title === "New conversation" ? t("New conversation") : title

  const recentItems = useMemo(() => {
    if (activeView === "chat") {
      return [...conversations]
        .sort(
          (l, r) =>
            new Date(r.updatedAt).getTime() - new Date(l.updatedAt).getTime()
        )
        .slice(0, 6)
        .map((item) => ({ id: item.id, title: item.title, status: "" }))
    }
    return [...visibleSessions]
      .sort(
        (l, r) =>
          new Date(r.updatedAt).getTime() - new Date(l.updatedAt).getTime()
      )
      .slice(0, 6)
      .map((item) => ({ id: item.id, title: item.title, status: item.status }))
  }, [activeView, conversations, visibleSessions])
  const historyMode = activeView === "chat" ? "chat" : "sessions"
  const historyTitle =
    activeView === "chat"
      ? t("Chat history")
      : activeView === "video-transcription"
        ? t("Video transcripts")
        : activeView === "bundestag"
          ? t("Bundestag sittings")
          : t("Live sessions")
  const historyPanel = historyView ? (
    <div
      aria-label={
        activeView === "chat"
          ? t("Chat history")
          : activeView === "video-transcription"
            ? t("Video transcripts")
            : activeView === "bundestag"
              ? t("Bundestag sittings")
              : t("Live sessions")
      }
      className="flex min-h-0 min-w-0 flex-1 flex-col gap-3 overflow-hidden pt-1 pb-1"
      role="region"
    >
      {actionError && (
        <ToastFeedback message={actionError} type={"destructive"} />
      )}

      {historyMode === "chat" ? (
        <AssistantThreadList
          activeConversationId={activeConversationId}
          archivedConversations={archivedConversations}
          conversations={conversations}
          historyQuery={historyQuery}
          organizationId={activeOrganization?.id ?? null}
          onArchive={onArchiveConversation}
          onConversationRefresh={onConversationRefresh}
          onDelete={onDeleteConversation}
          onHistoryQueryChange={setHistoryQuery}
          onRename={onRenameConversation}
          onSelect={(id) => {
            closeOverlays()
            onNavigate("chat", id)
          }}
          onShare={onShareConversation}
        />
      ) : (
        <>
          <Input
            aria-label={t("Search sessions")}
            className="h-8 shrink-0"
            onChange={(event) => setSessionQuery(event.target.value)}
            placeholder={
              activeView === "video-transcription"
                ? t("Search videos")
                : t("Search sessions")
            }
            type="search"
            value={sessionQuery}
          />
          <TranscriptionHistoryPanel
            activeSessionId={activeSessionId}
            archivedOpen={archivedSessionsOpen}
            archivedSessionGroups={archivedSessionGroups}
            archivedSessions={filteredArchivedSessions}
            onArchive={onArchiveSession}
            onDelete={onDeleteSession}
            onSelect={(id) => {
              closeOverlays()
              onNavigate(
                activeView === "video-transcription" ||
                  activeView === "bundestag"
                  ? activeView
                  : "transcription",
                null,
                id
              )
            }}
            sessionGroups={sessionGroups}
            setArchivedOpen={setArchivedSessionsOpen}
            video={activeView === "video-transcription"}
          />
        </>
      )}
    </div>
  ) : null

  return (
    <>
      <Sidebar
        collapsible="icon"
        variant="inset"
        className="workspace-sidebar [&_[data-slot=sidebar-inner]]:bg-transparent! [&_[data-slot=sidebar-inner]]:shadow-none!"
        style={{ "--sidebar-width-icon": "3.5rem" } as React.CSSProperties}
      >
        {/* Folded, the whole rail scrolls when the window is too short for it.
            The scroller reaches past the rail, click-through, so the tooltips
            and history flyouts beside the icons are not clipped. */}
        <div
          className={cn(
            "flex min-h-0 flex-1 flex-col",
            collapsed &&
              "pointer-events-none -mr-80 no-scrollbar overflow-x-hidden overflow-y-auto p-px pr-80"
          )}
        >
          <NavRail
            aria-label={t("Workspace")}
            collapsed={collapsed}
            onCollapsedChange={(next) => setOpen(!next)}
            expandedWidth="100%"
            collapsedWidth="100%"
            className={cn(
              collapsed
                ? "pointer-events-auto h-auto flex-[1_0_auto]"
                : "min-h-0 flex-1"
            )}
          >
            <NavRail.Header className="pt-2">
              <DropdownMenu>
                <DropdownMenuTrigger
                  render={
                    <NavRail.Item
                      label={t("Select workspace ({value0})", {
                        value0: activeOrganization?.name ?? t("Workspace"),
                      })}
                      icon={
                        <BrandMark
                          aria-hidden="true"
                          className="size-6 [&_svg]:size-full!"
                          cropped
                        />
                      }
                      className={cn(
                        "h-10! min-w-0",
                        collapsed ? "w-full flex-none" : "flex-1"
                      )}
                    />
                  }
                >
                  {activeOrganization?.name ?? t("Workspace")}
                </DropdownMenuTrigger>
                <DropdownMenuContent
                  align="start"
                  className="w-64"
                  side="bottom"
                >
                  <DropdownMenuGroup>
                    <DropdownMenuLabel>{t("Workspaces")}</DropdownMenuLabel>
                    {organizations.map((organization) => (
                      <DropdownMenuItem
                        key={organization.id}
                        onClick={() => onOrganizationSelect(organization.id)}
                      >
                        <Bot data-icon="inline-start" />
                        <span className="min-w-0 flex-1 truncate">
                          {organization.name}
                        </span>
                        {organization.id === activeOrganization?.id && (
                          <span className="text-xs text-muted-foreground">
                            {t("Current")}
                          </span>
                        )}
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuGroup>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onClick={() => onNavigate("settings")}>
                    <Settings2 data-icon="inline-start" />
                    {t("Manage workspaces")}
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
              <NavRail.Trigger
                expandLabel={t("Expand sidebar")}
                collapseLabel={t("Collapse sidebar")}
              />
            </NavRail.Header>
            <NavRail.Item
              icon={<Search />}
              label={t("Search workspace")}
              aria-keyshortcuts="Meta+K Control+K"
              onClick={() => setSearchOpen(true)}
            >
              {t("Search…")}
            </NavRail.Item>
            <div
              className={cn(
                collapsed
                  ? "flex-[1_0_auto]"
                  : "min-h-0 flex-1 overflow-x-hidden overflow-y-auto"
              )}
            >
              {[...new Set(navigation.map((item) => item.group))].map(
                (group) => (
                  <NavRail.Group key={group} label={t(group)}>
                    {navigation
                      .filter((item) => item.group === group)
                      .map((item) => {
                        const Icon = item.icon
                        const active = activeView === item.id
                        const disabled = Boolean(
                          item.feature && disabledFeatures[item.feature]
                        )
                        return (
                          <NavRail.Item
                            key={item.id}
                            icon={<Icon />}
                            label={item.label}
                            active={active}
                            disabled={disabled}
                            href="#"
                            onClick={(event) => {
                              event.preventDefault()
                              setOpenMobile(false)
                              navigateFromRail(item.id)
                            }}
                          >
                            {item.label}
                            {active && historyView && (
                              <NavRail.Sub
                                open={historyOpen && !collapsed}
                                onOpenChange={(open) => {
                                  if (!collapsed) onHistoryOpenChange(open)
                                }}
                                label={historyTitle}
                              >
                                {createAction && (
                                  <NavRail.Item
                                    icon={<Plus />}
                                    disabled={createAction.disabled}
                                    onClick={() => {
                                      closeOverlays()
                                      createAction.onClick()
                                    }}
                                  >
                                    {createAction.label}
                                  </NavRail.Item>
                                )}
                                {recentItems.map((entry) => (
                                  <NavRail.Item
                                    key={entry.id}
                                    active={
                                      activeView === "chat"
                                        ? activeConversationId === entry.id
                                        : activeSessionId === entry.id
                                    }
                                    onClick={() => {
                                      setOpenMobile(false)
                                      if (activeView === "chat")
                                        onNavigate("chat", entry.id)
                                      else
                                        onNavigate(activeView, null, entry.id)
                                    }}
                                  >
                                    {displayTitle(entry.title)}
                                  </NavRail.Item>
                                ))}
                                <NavRail.Item
                                  onClick={() => {
                                    if (activeView === "chat")
                                      setHistoryDialogOpen(true)
                                    else {
                                      closeOverlays()
                                      onNavigate(activeView)
                                    }
                                  }}
                                >
                                  {t("View all…")}
                                </NavRail.Item>
                              </NavRail.Sub>
                            )}
                          </NavRail.Item>
                        )
                      })}
                  </NavRail.Group>
                )
              )}
            </div>
            <NavRail.Footer>
              <NotificationCenter
                chat={activeView === "chat"}
                key={`${user.id}:${activeOrganization?.id}`}
                onOpened={() => setOpenMobile(false)}
              />
              <WhatsNewNavItem onOpened={() => setOpenMobile(false)} />
              <NavRail.Item
                icon={<CircleHelp />}
                active={activeView === "help"}
                onClick={() => {
                  setOpenMobile(false)
                  onNavigate("help")
                }}
              >
                {t("Help")}
              </NavRail.Item>
              <NavRail.Separator />
              <NavRail.Item
                icon={<Settings2 />}
                active={activeView === "settings"}
                onClick={() => {
                  setOpenMobile(false)
                  onNavigate("settings")
                }}
              >
                {t("Workspace settings")}
              </NavRail.Item>
              {user.platformAdmin && (
                <NavRail.Item
                  icon={<ShieldCheck />}
                  active={activeView === "admin"}
                  onClick={() => {
                    setOpenMobile(false)
                    onNavigate("admin")
                  }}
                >
                  {t("Platform admin")}
                </NavRail.Item>
              )}
              <DropdownMenu>
                <DropdownMenuTrigger
                  render={
                    <NavRail.Item
                      label={t("{value0} account menu", {
                        value0: user.displayName,
                      })}
                      icon={
                        <Avatar
                          size="sm"
                          name={user.displayName}
                          src={
                            user.avatarUrl
                              ? resolveAPIURL(
                                  versionedAvatarURL(
                                    user.avatarUrl,
                                    user.avatarVersion
                                  ) ?? user.avatarUrl
                                )
                              : undefined
                          }
                        />
                      }
                    />
                  }
                >
                  {user.displayName}
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-56" side="top">
                  <DropdownMenuGroup>
                    <DropdownMenuLabel>
                      <span className="block truncate text-xs font-medium">
                        {user.displayName}
                      </span>
                      <span className="block truncate text-[11px] font-normal text-muted-foreground">
                        {user.email}
                      </span>
                      {activeOrganization?.role && (
                        <span className="mt-1 block truncate text-[11px] font-normal text-muted-foreground">
                          {activeOrganization.name} · {activeOrganization.role}
                        </span>
                      )}
                    </DropdownMenuLabel>
                  </DropdownMenuGroup>
                  <DropdownMenuSeparator />
                  <LanguageMenu />
                  <ThemeMenu />
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onClick={() => onNavigate("profile")}>
                    <UserRound data-icon="inline-start" />
                    {t("Profile")}
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={onSignOut}>
                    <LogOut data-icon="inline-start" />
                    {t("Sign out")}
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </NavRail.Footer>
          </NavRail>
        </div>
      </Sidebar>

      <Dialog
        onOpenChange={setHistoryDialogOpen}
        open={historyDialogOpen && activeView === "chat"}
      >
        <DialogContent className="flex h-[min(44rem,calc(100dvh-2rem))] flex-col overflow-hidden sm:max-w-xl">
          <DialogHeader className="shrink-0 flex-row items-center justify-between gap-3 pr-7">
            <DialogTitle>{historyTitle}</DialogTitle>
            {createAction && (
              <Button
                disabled={createAction.disabled}
                onClick={() => {
                  closeOverlays()
                  createAction.onClick()
                }}
                size="sm"
              >
                <CreateIcon data-icon="inline-start" />
                {createAction.label}
              </Button>
            )}
          </DialogHeader>
          <DialogBody className="flex min-h-0 flex-1 flex-col gap-4">
            <div className="flex min-h-0 min-w-0 flex-1 flex-col">
              {historyPanel}
            </div>
          </DialogBody>
        </DialogContent>
      </Dialog>

      <GlobalSearchDialog
        disabledFeatures={disabledFeatures}
        onNavigate={onNavigate}
        onOpenChange={setSearchOpen}
        open={searchOpen}
        platformAdmin={user.platformAdmin}
      />
    </>
  )
}

function TranscriptionHistoryPanel({
  activeSessionId,
  archivedSessionGroups,
  archivedSessions,
  archivedOpen,
  onArchive,
  onDelete,
  onSelect,
  sessionGroups,
  setArchivedOpen,
  video,
}: {
  activeSessionId: string | null
  archivedSessionGroups: RecencyGroup<TranscriptionSession>[]
  archivedSessions: TranscriptionSession[]
  archivedOpen: boolean
  onArchive: (id: string, archived: boolean) => void
  onDelete: (session: TranscriptionSession) => void
  onSelect: (id: string) => void
  sessionGroups: RecencyGroup<TranscriptionSession>[]
  setArchivedOpen: (open: boolean) => void
  video: boolean
}) {
  const { t } = useTranslations()

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-hidden">
      <div className="min-h-0 flex-1 overflow-y-auto pr-1">
        {sessionGroups.length > 0 ? (
          <div className="flex flex-col gap-4 pt-1">
            {sessionGroups.map((group) => (
              <SessionGroup
                activeSessionId={activeSessionId}
                group={group}
                key={group.label}
                onArchive={onArchive}
                onDelete={onDelete}
                onSelect={onSelect}
              />
            ))}
          </div>
        ) : (
          <Empty className="min-h-0 rounded-lg border-0 p-4">
            <EmptyHeader>
              <EmptyTitle>
                {video ? t("No videos yet") : t("No sessions yet")}
              </EmptyTitle>
              <EmptyDescription>
                {video
                  ? t("Upload a video to create one.")
                  : t("Start listening to create one.")}
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        )}

        {archivedSessions.length > 0 && (
          <Collapsible onOpenChange={setArchivedOpen} open={archivedOpen}>
            <CollapsibleTrigger
              render={
                <Button
                  className="mt-4 w-full justify-start"
                  size="sm"
                  variant="ghost"
                />
              }
            >
              <Archive data-icon="inline-start" />
              {t("Archived")}
              <span className="ml-auto text-[11px] text-muted-foreground tabular-nums">
                {archivedSessions.length}
              </span>
              {archivedOpen ? <ChevronDown /> : <ChevronRight />}
            </CollapsibleTrigger>
            <CollapsibleContent className="pt-2">
              <div className="flex flex-col gap-4">
                {archivedSessionGroups.map((group) => (
                  <SessionGroup
                    activeSessionId={activeSessionId}
                    archived
                    group={group}
                    key={group.label}
                    onArchive={onArchive}
                    onDelete={onDelete}
                    onSelect={onSelect}
                  />
                ))}
              </div>
            </CollapsibleContent>
          </Collapsible>
        )}
      </div>
    </div>
  )
}

function SessionGroup({
  activeSessionId,
  archived = false,
  group,
  onArchive,
  onDelete,
  onSelect,
}: {
  activeSessionId: string | null
  archived?: boolean
  group: RecencyGroup<TranscriptionSession>
  onArchive: (id: string, archived: boolean) => void
  onDelete: (session: TranscriptionSession) => void
  onSelect: (id: string) => void
}) {
  const { t } = useTranslations()
  return (
    <div className="flex flex-col gap-1">
      <p className="px-2 text-[11px] font-medium text-muted-foreground">
        {t(group.label)}
      </p>
      <div className="flex flex-col gap-1">
        {group.items.map((session) => (
          <SessionRow
            active={activeSessionId === session.id}
            archived={archived}
            key={session.id}
            onArchive={onArchive}
            onDelete={onDelete}
            onSelect={onSelect}
            session={session}
          />
        ))}
      </div>
    </div>
  )
}

function SessionRow({
  active,
  archived,
  onArchive,
  onDelete,
  onSelect,
  session,
}: {
  active: boolean
  archived: boolean
  onArchive: (id: string, archived: boolean) => void
  onDelete: (session: TranscriptionSession) => void
  onSelect: (id: string) => void
  session: TranscriptionSession
}) {
  const { t, locale } = useTranslations()

  const hasProcessingWarning =
    session.kind === "video" &&
    session.status === "completed" &&
    session.polishStatus === "failed"
  const statusLabel = hasProcessingWarning
    ? t("completed · grammar failed")
    : session.status
  const statusDescription = hasProcessingWarning
    ? t("Grammar polish failed")
    : session.status
  const failed = session.status === "failed"

  return (
    <div className="group relative">
      <Button
        aria-current={active ? "page" : undefined}
        className={cn(
          "h-auto min-h-12 w-full justify-start gap-2 pr-9 text-left",
          active && "bg-accent text-accent-foreground"
        )}
        onClick={() => onSelect(session.id)}
        title={`${session.title} · ${statusLabel}`}
        variant="ghost"
      >
        <span
          className={cn(
            "size-1.5 shrink-0 rounded-full",
            failed
              ? "bg-destructive"
              : hasProcessingWarning
                ? active
                  ? "bg-amber-300"
                  : "bg-amber-500"
                : session.status === "live" || active
                  ? "bg-primary"
                  : "bg-border"
          )}
        />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-xs font-medium">
            {session.title}
          </span>
          <span
            className={cn(
              "flex min-w-0 items-center gap-1.5 text-[11px] font-normal",
              active ? "text-accent-foreground/75" : "text-muted-foreground"
            )}
          >
            <span
              className={cn("min-w-0 truncate", failed && "text-destructive")}
            >
              {statusDescription}
            </span>
            <span aria-hidden="true" className="shrink-0">
              ·
            </span>
            <span className="shrink-0">
              {formatItemTime(session.updatedAt, locale)}
            </span>
          </span>
        </span>
        {session.status === "live" && (
          <Badge className="h-5 px-1.5 text-[10px]" variant="secondary">
            {t("Live")}
          </Badge>
        )}
      </Button>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              aria-label={t("Actions for {value0}", { value0: session.title })}
              className="absolute top-1/2 right-1 size-8 -translate-y-1/2 bg-[var(--sidebar-secondary)] opacity-0 group-focus-within:opacity-100 group-hover:opacity-100 max-lg:opacity-100"
              size="icon-sm"
              title={t("Actions for {value0}", { value0: session.title })}
              variant="ghost"
            />
          }
        >
          <MoreHorizontal aria-hidden="true" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-40">
          <DropdownMenuItem onClick={() => onArchive(session.id, !archived)}>
            {archived ? (
              <RotateCcw data-icon="inline-start" />
            ) : (
              <Archive data-icon="inline-start" />
            )}
            {archived ? t("Restore") : t("Archive")}
          </DropdownMenuItem>
          <DropdownMenuItem
            onClick={() => onDelete(session)}
            variant="destructive"
          >
            <Trash2 data-icon="inline-start" />
            {t("Delete")}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  )
}

function groupByRecency<T extends { updatedAt: string }>(items: T[]) {
  const groups = new Map<string, T[]>()
  const sortedItems = [...items].sort(
    (left, right) =>
      new Date(right.updatedAt).getTime() - new Date(left.updatedAt).getTime()
  )

  for (const item of sortedItems) {
    const label = getRecencyGroupLabel(item.updatedAt)
    const group = groups.get(label) ?? []
    group.push(item)
    groups.set(label, group)
  }

  return ["Today", "Yesterday", "Previous 7 days", "Older"]
    .map((label) => ({ label, items: groups.get(label) ?? [] }))
    .filter((group) => group.items.length > 0)
}

function getRecencyGroupLabel(value: string) {
  const date = new Date(value)
  if (!Number.isFinite(date.getTime())) return "Older"

  const now = new Date()
  const dateDay = new Date(date.getFullYear(), date.getMonth(), date.getDate())
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const daysAgo = Math.round((today.getTime() - dateDay.getTime()) / 86400000)

  if (daysAgo <= 0) return "Today"
  if (daysAgo === 1) return "Yesterday"
  if (daysAgo <= 7) return "Previous 7 days"
  return "Older"
}

function formatItemTime(value: string, locale = "en") {
  const date = new Date(value)
  if (!Number.isFinite(date.getTime())) return ""

  const now = new Date()
  const sameDay =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate()

  if (sameDay) {
    return date.toLocaleTimeString(locale, {
      hour: "numeric",
      minute: "2-digit",
    })
  }

  return date.toLocaleDateString(locale, {
    month: "short",
    day: "numeric",
  })
}

export { formatItemTime }
