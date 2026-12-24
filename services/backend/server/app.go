package server

import (
	"context"
	"crypto/rand"
	"database/sql"
	"encoding/base64"
	"encoding/json"
	"net"
	"net/http"
	"os/exec"
	"strings"
	"sync"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"

	"justai-backend/auth"
	"justai-backend/config"
	"justai-backend/middleware"
	"justai-backend/models"
	"justai-backend/rag"
	"justai-backend/security"
)

type App struct {
	videoThumbnails videoThumbnailCache
	usageMetrics    usageMetricsCache
	Config          config.Config
	DB              *sql.DB
	Tokens          *auth.TokenManager
	Secrets         *security.SecretBox
	// limits caches the transcription limits in use (see transcription_settings.go).
	// setupCodeRequired makes the first account need a setup code from the log.
	setupCodeRequired bool
	limits            limitsCache
	RAG               *rag.Worker
	Live              *TranscriptionManager
	// AgentWorker owns durable workflow execution and scheduling. Keeping the
	// engine on App lets HTTP handlers, chat delegation, and the lifecycle all
	// share the same leases, snapshots, and executor adapters.
	AgentWorker *AgentEngine

	repositoryImportSlots chan struct{}
	authProtectionMu      sync.Mutex
	authLimiter           *authAttemptLimiter
	passwordHashSlots     chan struct{}
	workerHealthMu        sync.RWMutex
	workerHealth          map[string]workerHealthStatus
	httpStreamsMu         sync.RWMutex
	httpStreams           map[uuid.UUID]*httpStreamConnection
	httpStreamResumes     map[[32]byte]*httpStreamConnection
	httpStreamMetrics     httpStreamMetrics
	instanceID            string
}

const videoUploadPartRoutePattern = "/api/v1/transcription/video-uploads/:id/parts/:partNumber"

func isVideoUploadPartRequest(c *gin.Context) bool {
	return c.Request.Method == http.MethodPut && c.FullPath() == videoUploadPartRoutePattern
}

func New(cfg config.Config, db *sql.DB) *App {
	application := &App{
		Config: cfg,
		DB:     db,
		Tokens: auth.NewTokenManagerWithOptions(cfg.JWTSecret, auth.TokenOptions{
			Issuer:   cfg.JWTIssuer,
			Audience: cfg.JWTAudience,
			KeyID:    cfg.JWTKeyID,
		}),
		Secrets:               security.NewSecretBox(cfg.EncryptionKey),
		RAG:                   rag.NewWorker(db, cfg.AllowPrivate),
		repositoryImportSlots: make(chan struct{}, 2),
		workerHealth:          make(map[string]workerHealthStatus),
		httpStreams:           make(map[uuid.UUID]*httpStreamConnection),
		httpStreamResumes:     make(map[[32]byte]*httpStreamConnection),
		instanceID:            uuid.NewString(),
	}
	application.RAG.SetSecretBox(application.Secrets)
	application.RAG.SetHeartbeat(func() {
		application.markWorkerHeartbeat("rag")
	})
	application.Live = NewTranscriptionManager(cfg, db, application.Secrets)
	application.Live.SetApp(application)
	application.AgentWorker = NewAgentEngine(application)
	return application
}

func (a *App) Router() *gin.Engine {
	router := gin.New()
	router.Use(gin.Recovery(), middleware.RequestID(), middleware.MaxBodyBytesExcept(26*1024*1024, func(c *gin.Context) bool {
		// Video parts are streamed and enforce their exact per-part size in the
		// route handler. Do not wrap them in the small general API limit.
		return isVideoUploadPartRequest(c)
	}), middleware.CORS(a.Config.FrontendOrigins), middleware.CSRF(a.Config.FrontendOrigins), middleware.RequestLog(a.DB))
	healthHandler := func(c *gin.Context) {
		c.JSON(http.StatusOK, gin.H{"status": "ok", "service": "justai-backend"})
	}
	liveHandler := func(c *gin.Context) {
		c.JSON(http.StatusOK, gin.H{"status": "ok"})
	}
	readyHandler := func(c *gin.Context) {
		if a.DB == nil {
			c.JSON(http.StatusServiceUnavailable, gin.H{"status": "not_ready", "error": "database is not configured"})
			return
		}
		if err := a.DB.PingContext(c); err != nil {
			c.JSON(http.StatusServiceUnavailable, gin.H{"status": "not_ready", "error": "database unavailable"})
			return
		}
		var repositoryStorageReady bool
		if err := a.DB.QueryRowContext(c, `
			SELECT EXISTS (SELECT 1 FROM schema_migrations WHERE version = '040_transcription_ingress.sql')
			   AND to_regclass('public.repository_contexts') IS NOT NULL
			   AND to_regclass('public.repository_context_files') IS NOT NULL
			   AND to_regclass('public.conversation_repository_contexts') IS NOT NULL
			   AND to_regclass('public.saved_assistants') IS NOT NULL
			   AND to_regclass('public.saved_assistant_versions') IS NOT NULL
			   AND to_regclass('public.agent_connections') IS NOT NULL
			   AND to_regclass('public.agent_workflows') IS NOT NULL
			   AND to_regclass('public.agent_runs') IS NOT NULL
			   AND to_regclass('public.generated_pdfs') IS NOT NULL
			   AND to_regclass('public.transcription_video_upload_parts') IS NOT NULL
			   AND to_regclass('public.transcription_stream_sources') IS NOT NULL
			   AND to_regclass('public.transcription_bot_sources') IS NOT NULL`).Scan(&repositoryStorageReady); err != nil || !repositoryStorageReady {
			c.JSON(http.StatusServiceUnavailable, gin.H{"status": "not_ready", "error": "database migrations are incomplete"})
			return
		}
		if a.RAG == nil || a.Live == nil || a.AgentWorker == nil {
			c.JSON(http.StatusServiceUnavailable, gin.H{"status": "not_ready", "error": "background workers are unavailable"})
			return
		}
		if !a.workersReady() {
			c.JSON(http.StatusServiceUnavailable, gin.H{"status": "not_ready", "error": "background worker heartbeat is stale"})
			return
		}
		if _, err := exec.LookPath("pdftotext"); err != nil {
			c.JSON(http.StatusServiceUnavailable, gin.H{"status": "not_ready", "error": "pdftotext is unavailable"})
			return
		}
		if _, err := exec.LookPath("ffmpeg"); err != nil {
			c.JSON(http.StatusServiceUnavailable, gin.H{"status": "not_ready", "error": "ffmpeg is unavailable"})
			return
		}
		if _, err := exec.LookPath("ffprobe"); err != nil {
			c.JSON(http.StatusServiceUnavailable, gin.H{"status": "not_ready", "error": "ffprobe is unavailable"})
			return
		}
		c.JSON(http.StatusOK, gin.H{"status": "ready"})
	}
	router.GET("/api/v1/health", healthHandler)
	router.GET("/api/v1/health/live", liveHandler)
	router.GET("/api/v1/health/ready", readyHandler)
	router.GET("/api/v1/health/workers", a.workerHealthHandler)
	router.GET("/metrics", a.metricsHandler)
	router.GET("/metrics/usage", a.usageMetricsHandler)
	// Keep conventional root health paths available to load balancers while
	// retaining the versioned paths used by the compose health checks.
	router.GET("/health/live", liveHandler)
	router.GET("/health/ready", readyHandler)

	a.registerAuthRoutes(router)
	transcriptionPublic := router.Group("/api/v1/transcription")
	transcriptionPublic.POST("/join-requests", a.platformFeature("transcription"), a.createTranscriptionJoinRequest)
	transcriptionPublic.GET("/join-requests/:id", a.platformFeature("transcription"), a.getTranscriptionJoinRequest)
	transcriptionPublic.GET("/view/:token", a.platformFeature("transcription"), a.getTranscriptionView)
	transcriptionPublic.POST("/capture-tickets", a.platformFeature("transcription"), a.createCaptureStreamTicket)
	transcriptionPublic.POST("/bot-sources/:id/tickets", a.platformFeature("transcription"), a.createTranscriptionBotStreamTicket)

	// A restore replaces the administrator's session; progress stays readable
	// with the token returned when the restore started.
	router.GET("/api/v1/backup-restores/:id/status", a.getBackupRestoreStatus)

	// The OpenAI-compatible API authenticates with personal API tokens only.
	openAI := router.Group("/api/v1/openai")
	openAI.Use(a.requireAPIToken())
	openAI.GET("/models", a.openAIListModels)
	openAI.GET("/models/*id", a.openAIGetModel)
	openAI.POST("/chat/completions", a.openAIChatCompletions)

	// Voice devices have no browser session. An unpaired one can only ask to be
	// paired; a paired one signs in with its own token.
	router.POST("/api/v1/devices/pairing", a.platformFeature("voice"), a.startVoiceDevicePairing)
	router.POST("/api/v1/devices/pairing/token", a.platformFeature("voice"), a.collectVoiceDeviceToken)
	router.GET("/api/v1/devices/realtime", a.platformFeature("ai"), a.platformFeature("voice"), a.requireVoiceDevice(), a.voiceDeviceRealtime)
	router.GET("/api/v1/devices/reminders", a.platformFeature("voice"), a.requireVoiceDevice(), a.voiceDeviceReminders)
	router.POST("/api/v1/devices/reminders/:id/done", a.platformFeature("voice"), a.requireVoiceDevice(), a.confirmVoiceDeviceReminder)
	router.POST("/api/v1/devices/speech", a.platformFeature("ai"), a.platformFeature("voice"), a.requireVoiceDevice(), a.scopedRateLimit("voice-device-speech", 30), a.voiceDeviceSay)

	protected := router.Group("/api/v1")
	protected.Use(middleware.RequireAuth(a.Tokens, a.DB), a.maintenanceGate())
	protected.GET("/auth/me", a.me)
	protected.GET("/onboarding", a.getOnboarding)
	protected.PUT("/onboarding", a.updateOnboarding)
	protected.GET("/whats-new", a.getWhatsNew)
	protected.POST("/whats-new/seen", a.markWhatsNewSeen)
	protected.PATCH("/profile", a.updateProfile)
	protected.GET("/profile", a.getProfile)
	protected.GET("/profile/transcription-summary-standard", a.getTranscriptionSummaryStandard)
	protected.PUT("/profile/transcription-summary-standard", a.saveTranscriptionSummaryStandard)
	protected.DELETE("/profile/transcription-summary-standard", a.deleteTranscriptionSummaryStandard)
	protected.GET("/profile/favorite-models", a.getFavoriteModels)
	protected.PUT("/profile/favorite-models", a.saveFavoriteModels)
	protected.GET("/profile/avatar", a.serveProfileAvatar)
	protected.POST("/profile/avatar", a.uploadProfileAvatar)
	protected.DELETE("/profile/avatar", a.deleteProfileAvatar)
	protected.GET("/auth/sessions", a.listAccountSessions)
	protected.DELETE("/auth/sessions/:id", a.revokeAccountSession)
	protected.POST("/auth/sessions/revoke-others", a.revokeOtherAccountSessions)
	protected.GET("/auth/identities", a.listAccountIdentities)
	protected.GET("/organizations", a.listOrganizations)
	protected.POST("/organizations", a.createOrganization)
	protected.POST("/auth/logout", a.logout)
	protected.GET("/providers/supported", a.supportedProviders)
	protected.GET("/mcp/oauth/callback", a.mcpOAuthCallback)
	protected.GET("/admin/defaults", a.getGlobalAdminDefaults)
	protected.PUT("/admin/defaults", a.putGlobalAdminDefaults)
	protected.GET("/admin/analytics", a.getPlatformAnalytics)
	protected.GET("/admin/analytics/insights", a.getPlatformAnalyticsInsights)
	protected.GET("/admin/dashboard", a.getPlatformDashboard)
	protected.GET("/admin/overview", a.getPlatformOverview)
	protected.GET("/admin/speaker-library", a.platformVoiceSettings)
	protected.PUT("/admin/speaker-library", a.platformVoiceSettings)
	protected.GET("/admin/settings", a.getPlatformSettings)
	protected.PUT("/admin/settings", a.putPlatformSettings)
	protected.GET("/admin/email", a.getPlatformEmailSettings)
	protected.PUT("/admin/email", a.putPlatformEmailSettings)
	protected.POST("/admin/email/test", a.testPlatformEmailSettings)
	protected.GET("/admin/services", a.getPlatformServices)
	protected.PUT("/admin/services/:service", a.putPlatformService)
	protected.POST("/admin/services/:service/test", a.testPlatformService)
	protected.GET("/admin/stream-relays", a.getPlatformStreamRelays)
	protected.GET("/admin/stream-relays/health", a.getPlatformStreamRelayHealth)
	protected.GET("/admin/transcription", a.getPlatformTranscriptionSettings)
	protected.PUT("/admin/transcription", a.putPlatformTranscriptionSettings)
	protected.POST("/admin/transcription/storage/test", a.testTranscriptionStorage)
	protected.POST("/admin/stream-relays", a.createPlatformStreamRelay)
	protected.PUT("/admin/stream-relays/:id", a.updatePlatformStreamRelay)
	protected.DELETE("/admin/stream-relays/:id", a.deletePlatformStreamRelay)
	protected.POST("/admin/stream-relays/:id/test", a.testPlatformStreamRelay)
	protected.GET("/admin/oidc/providers", a.listPlatformOIDCProviders)
	protected.POST("/admin/oidc/providers", a.createPlatformOIDCProvider)
	protected.PATCH("/admin/oidc/providers/:id", a.updatePlatformOIDCProvider)
	protected.DELETE("/admin/oidc/providers/:id", a.deletePlatformOIDCProvider)
	protected.POST("/admin/oidc/providers/:id/test", a.testPlatformOIDCProvider)
	protected.GET("/admin/banners", a.listPlatformBanners)
	protected.POST("/admin/banners", a.createPlatformBanner)
	protected.PATCH("/admin/banners/:id", a.updatePlatformBanner)
	protected.DELETE("/admin/banners/:id", a.deletePlatformBanner)
	protected.GET("/admin/users", a.listPlatformUsers)
	protected.GET("/admin/users/:id", a.getPlatformUser)
	protected.PATCH("/admin/users/:id", a.updatePlatformUser)
	protected.GET("/admin/users/:id/sessions", a.listPlatformUserSessions)
	protected.POST("/admin/users/:id/revoke-sessions", a.revokePlatformUserSessions)
	protected.POST("/admin/users/:id/sessions/:sessionId/revoke", a.revokePlatformUserSession)
	protected.DELETE("/admin/users/:id", a.deletePlatformUser)
	protected.GET("/admin/organizations", a.listPlatformOrganizations)
	protected.GET("/admin/organizations/:id", a.getPlatformOrganization)
	protected.PATCH("/admin/organizations/:id", a.updatePlatformOrganization)
	protected.POST("/admin/organizations/:id/transfer-ownership", a.transferPlatformOrganizationOwnership)
	protected.DELETE("/admin/organizations/:id", a.deletePlatformOrganization)
	protected.GET("/admin/endpoints", a.listPlatformEndpoints)
	protected.POST("/admin/endpoints", a.createPlatformEndpoint)
	protected.POST("/admin/endpoints/preflight", a.preflightPlatformEndpoint)
	protected.PATCH("/admin/endpoints/:id", a.updatePlatformEndpoint)
	protected.DELETE("/admin/endpoints/:id", a.deletePlatformEndpoint)
	protected.POST("/admin/endpoints/:id/logo", a.uploadPlatformEndpointLogo)
	protected.DELETE("/admin/endpoints/:id/logo", a.deletePlatformEndpointLogo)
	protected.POST("/admin/endpoints/:id/test", a.testPlatformEndpoint)
	protected.GET("/admin/endpoints/:id/models", a.discoverPlatformEndpointModels)
	protected.GET("/admin/mcp/servers", a.listPlatformMCPServers)
	protected.POST("/admin/mcp/servers", a.createPlatformMCPServer)
	protected.PATCH("/admin/mcp/servers/:id", a.updatePlatformMCPServer)
	protected.DELETE("/admin/mcp/servers/:id", a.deletePlatformMCPServer)
	protected.POST("/admin/mcp/servers/:id/icon", a.uploadPlatformMCPServerIcon)
	protected.DELETE("/admin/mcp/servers/:id/icon", a.deletePlatformMCPServerIcon)
	protected.POST("/admin/mcp/servers/:id/test", a.testPlatformMCPServer)
	protected.GET("/admin/mcp/servers/:id/tools", a.discoverPlatformMCPTools)
	protected.GET("/admin/api-tokens", a.listPlatformAPITokens)
	protected.GET("/admin/api-tokens/:id/usage", a.getPlatformAPITokenUsage)
	protected.POST("/admin/api-tokens/:id/revoke", a.revokePlatformAPIToken)
	protected.GET("/admin/audit/options", a.listPlatformAuditOptions)
	protected.GET("/admin/audit", a.listPlatformAudit)
	protected.GET("/admin/health", a.getPlatformHealth)
	protected.GET("/admin/storage", a.getPlatformStorage)
	protected.POST("/admin/storage/scan", a.scanPlatformStorage)
	protected.POST("/admin/storage/cleanup", a.cleanPlatformStorage)
	protected.GET("/admin/backup", a.getBackupOverview)
	protected.GET("/admin/backup/export", a.exportBackup)
	protected.POST("/admin/backup/restores", a.createBackupRestore)
	protected.GET("/admin/backup/restores/:id", a.getBackupRestore)
	protected.PUT("/admin/backup/restores/:id/chunks", a.uploadBackupRestoreChunk)
	protected.POST("/admin/backup/restores/:id/start", a.startBackupRestore)
	protected.DELETE("/admin/backup/restores/:id", a.deleteBackupRestore)

	org := protected.Group("")
	org.Use(middleware.RequireOrg(a.DB))
	org.GET("/speaker-policy", a.workspaceVoiceSettings)
	org.PUT("/speaker-policy", middleware.RequireOrgRole("owner", "admin"), a.workspaceVoiceSettings)
	org.GET("/speaker-profiles", a.platformFeature("transcription"), a.voiceProfileNames)
	org.GET("/speaker-profiles/:profile", a.platformFeature("transcription"), a.voiceProfile)
	org.GET("/speaker-profiles/:profile/history", a.platformFeature("transcription"), a.voiceProfileHistory)
	org.POST("/speaker-library/rematch", a.platformFeature("transcription"), a.rematchVoices)
	org.POST("/speaker-profiles", a.platformFeature("transcription"), a.changeVoiceProfile)
	org.PATCH("/speaker-profiles/:profile", a.platformFeature("transcription"), a.changeVoiceProfile)
	org.DELETE("/speaker-profiles/:profile", a.platformFeature("transcription"), a.changeVoiceProfile)
	org.POST("/speaker-profiles/:profile/samples", a.platformFeature("transcription"), a.addVoiceSample)
	org.GET("/speaker-library/:sample/audio", a.platformFeature("transcription"), a.playVoiceSample)
	org.GET("/speaker-library", a.platformFeature("transcription"), a.voiceDirectory)
	org.GET("/speaker-library/import/bundestag", a.platformFeature("transcription"), a.bundestagVoiceImport)
	org.POST("/speaker-library/import/bundestag", a.platformFeature("transcription"), a.bundestagVoiceImport)
	org.DELETE("/speaker-library/import/bundestag", a.platformFeature("transcription"), a.bundestagVoiceImport)
	org.PUT("/speaker-library/import/bundestag/schedule", a.platformFeature("transcription"), a.bundestagImportSchedule)
	org.GET("/speaker-library/calibration", a.platformFeature("transcription"), a.voiceCalibration)
	org.DELETE("/speaker-library/:sample", a.platformFeature("transcription"), a.voiceDirectory)
	org.GET("/api-tokens", a.listAPITokens)
	org.POST("/api-tokens", a.platformFeature("api"), a.scopedRateLimit("api-token-create", 20), a.createAPIToken)
	org.DELETE("/api-tokens/:id", a.revokeAPIToken)
	org.GET("/api-tokens/:id/usage", a.getAPITokenUsage)
	org.GET("/voice-devices", a.listVoiceDevices)
	org.POST("/voice-devices", a.platformFeature("voice"), a.scopedRateLimit("voice-device-create", 20), a.createVoiceDevice)
	org.PATCH("/voice-devices/:id", a.updateVoiceDevice)
	org.DELETE("/voice-devices/:id", a.deleteVoiceDevice)
	org.GET("/voice-profiles", a.listVoiceProfiles)
	org.DELETE("/voice-profiles/:id", a.deleteVoiceProfile)
	org.GET("/git/connections", a.listGitConnections)
	org.POST("/git/connections", a.scopedRateLimit("git-connection-save", 20), a.createGitConnection)
	org.POST("/git/connections/discover", a.scopedRateLimit("git-connection-discover", 30), a.discoverGitRepositories)
	org.PATCH("/git/connections/:id", a.scopedRateLimit("git-connection-save", 20), a.updateGitConnection)
	org.DELETE("/git/connections/:id", a.deleteGitConnection)
	org.GET("/git/connections/:id/usage", a.listGitConnectionUsage)
	org.GET("/git/repositories", a.scopedRateLimit("git-repositories", 60), a.listGitMentionRepositories)
	org.GET("/mattermost/connections", a.listMattermostConnections)
	org.POST("/mattermost/connections", a.scopedRateLimit("mattermost-connection-save", 20), a.createMattermostConnection)
	org.PATCH("/mattermost/connections/:id", a.scopedRateLimit("mattermost-connection-save", 20), a.updateMattermostConnection)
	org.DELETE("/mattermost/connections/:id", a.deleteMattermostConnection)
	org.GET("/endpoints", a.listEndpoints)
	org.GET("/usage", a.getMyUsage)
	org.GET("/usage/history", a.getMyUsageHistory)
	org.POST("/endpoints", a.createEndpoint)
	org.POST("/endpoints/preflight", a.platformFeature("ai"), a.preflightEndpoint)
	org.PATCH("/endpoints/:id", a.updateEndpoint)
	org.DELETE("/endpoints/:id", a.deleteEndpoint)
	org.POST("/endpoints/:id/logo", a.uploadEndpointLogo)
	org.DELETE("/endpoints/:id/logo", a.deleteEndpointLogo)
	protected.GET("/endpoints/:id/logo", a.serveEndpointLogo)
	org.POST("/endpoints/:id/test", a.platformFeature("ai"), a.testEndpoint)
	org.GET("/endpoints/:id/models", a.platformFeature("ai"), a.discoverEndpointModels)
	org.POST("/providers/chatgpt/authorize", a.platformFeature("ai"), a.platformFeature("chatgpt"), a.scopedRateLimit("chatgpt-sign-in", 30), a.startChatGPTSignIn)
	org.POST("/providers/chatgpt/complete", a.platformFeature("ai"), a.platformFeature("chatgpt"), a.scopedRateLimit("chatgpt-sign-in", 30), a.completeChatGPTSignIn)
	org.POST("/providers/chatgpt/import", a.platformFeature("ai"), a.platformFeature("chatgpt"), a.scopedRateLimit("chatgpt-sign-in", 30), a.importChatGPTSignIn)
	org.POST("/stream-tickets", a.platformFeature("ai"), a.scopedRateLimit("stream-ticket", 120), a.createStreamTicket)
	org.POST("/voice/speech", a.platformFeature("voice"), a.synthesizeVoiceSpeech)
	org.GET("/transcription/sessions", a.platformFeature("transcription"), a.listTranscriptionSessions)
	org.GET("/transcription/live-library", a.platformFeature("transcription"), a.listLiveTranscriptionLibrary)
	org.GET("/transcription/videos", a.platformFeature("transcription"), a.listVideoTranscriptionLibrary)
	org.GET("/transcription/video-uploads/:id/thumbnail", a.platformFeature("transcription"), a.videoTranscriptionThumbnail)
	org.POST("/transcription/sessions", a.platformFeature("transcription"), a.createTranscriptionSession)
	org.GET("/transcription/sessions/:id", a.platformFeature("transcription"), a.getTranscriptionSession)
	org.GET("/transcription/sessions/:id/events", a.platformFeature("transcription"), a.listTranscriptionEvents)
	org.PATCH("/transcription/sessions", a.platformFeature("transcription"), a.bulkUpdateTranscriptionSessions)
	org.PATCH("/transcription/sessions/:id", a.platformFeature("transcription"), a.updateTranscriptionSession)
	org.DELETE("/transcription/sessions/:id", a.platformFeature("transcription"), a.deleteTranscriptionSession)
	org.POST("/transcription/sessions/:id/pause", a.platformFeature("transcription"), a.pauseTranscriptionSession)
	org.POST("/transcription/sessions/:id/resume", a.platformFeature("transcription"), a.resumeTranscriptionSession)
	org.POST("/transcription/sessions/:id/stop", a.platformFeature("transcription"), a.stopTranscriptionSession)
	org.POST("/transcription/sessions/:id/video-uploads", a.platformFeature("transcription"), a.initVideoTranscriptionUpload)
	org.GET("/transcription/video-uploads/:id", a.platformFeature("transcription"), a.getVideoTranscriptionUpload)
	org.PUT("/transcription/video-uploads/:id/parts/:partNumber", a.platformFeature("transcription"), a.uploadVideoTranscriptionPart)
	org.POST("/transcription/video-uploads/:id/complete", a.platformFeature("transcription"), a.completeVideoTranscriptionUpload)
	org.POST("/transcription/video-uploads/:id/retry", a.platformFeature("transcription"), a.retryVideoTranscription)
	org.POST("/transcription/video-uploads/:id/skip", a.platformFeature("transcription"), a.skipVideoTranscription)
	org.POST("/transcription/video-uploads/:id/cancel", a.platformFeature("transcription"), a.cancelVideoTranscription)
	org.GET("/transcription/video-uploads/:id/playback", a.platformFeature("transcription"), a.getVideoTranscriptionPlayback)
	org.POST("/transcription/sessions/:id/sources", a.platformFeature("transcription"), a.createTranscriptionSource)
	org.PUT("/transcription/sessions/:id/processing", a.platformFeature("transcription"), a.configureLiveProcessing)
	org.POST("/transcription/sessions/:id/processing", a.platformFeature("transcription"), a.controlLiveProcessing)
	org.GET("/transcription/stream-relay/sources", a.platformFeature("transcription"), a.listStreamRelaySources)
	org.GET("/transcription/meeting-bot", a.platformFeature("transcription"), a.meetingBotAvailability)
	org.POST("/transcription/stream-sources/resolve", a.platformFeature("transcription"), a.resolveTranscriptionStream)
	org.POST("/transcription/sessions/:id/stream-sources", a.platformFeature("transcription"), a.createTranscriptionStreamSource)
	org.POST("/transcription/sessions/:id/bot-sources", a.platformFeature("transcription"), a.createTranscriptionBotSource)
	org.GET("/transcription/bundestag/agenda", a.platformFeature("transcription"), a.bundestagAgenda)
	org.GET("/transcription/bundestag/protocols", a.platformFeature("transcription"), a.platformFeature("bundestag"), a.listBundestagProtocols)
	org.GET("/transcription/bundestag/upcoming", a.platformFeature("transcription"), a.platformFeature("bundestag"), a.upcomingBundestagSittings)
	org.GET("/transcription/bundestag/protocols/search", a.platformFeature("transcription"), a.platformFeature("bundestag"), a.searchBundestagProtocols)
	org.GET("/transcription/bundestag/protocols/:wahlperiode/:sitting", a.platformFeature("transcription"), a.platformFeature("bundestag"), a.previewBundestagProtocol)
	org.POST("/transcription/bundestag/protocols/:wahlperiode/:sitting/import", a.platformFeature("transcription"), a.platformFeature("bundestag"), a.scopedRateLimit("protocol-import", 30), a.importBundestagProtocol)
	org.GET("/transcription/topic-subscriptions", a.platformFeature("transcription"), a.platformFeature("bundestag"), a.listTopicSubscriptions)
	org.POST("/transcription/topic-subscriptions", a.platformFeature("transcription"), a.platformFeature("bundestag"), a.createTopicSubscription)
	org.POST("/transcription/topic-subscriptions/preview", a.platformFeature("transcription"), a.platformFeature("bundestag"), a.previewTopicSubscription)
	org.PATCH("/transcription/topic-subscriptions/:id", a.platformFeature("transcription"), a.platformFeature("bundestag"), a.updateTopicSubscription)
	org.DELETE("/transcription/topic-subscriptions/:id", a.platformFeature("transcription"), a.platformFeature("bundestag"), a.deleteTopicSubscription)
	org.GET("/transcription/sessions/:id/topic-protocol", a.platformFeature("transcription"), a.platformFeature("bundestag"), a.scopedRateLimit("topic-protocol", 60), a.getTopicProtocol)
	org.GET("/transcription/sessions/:id/protocol", a.platformFeature("transcription"), a.platformFeature("bundestag"), a.getSessionProtocol)
	org.POST("/transcription/sessions/:id/protocol", a.platformFeature("transcription"), a.platformFeature("bundestag"), a.scopedRateLimit("protocol-link", 30), a.linkSessionProtocolNow)
	org.GET("/transcription/sessions/:id/topics", a.platformFeature("transcription"), a.listTranscriptionTopics)
	org.POST("/transcription/sessions/:id/topics/sync", a.platformFeature("transcription"), a.syncTranscriptionTopics)
	org.PATCH("/transcription/topics/:id", a.platformFeature("transcription"), a.updateTranscriptionTopic)
	org.POST("/transcription/topics/:id/start", a.platformFeature("transcription"), a.startTranscriptionTopic)
	org.POST("/transcription/topics/:id/finish", a.platformFeature("transcription"), a.finishTranscriptionTopic)
	org.GET("/transcription/topics/:id/transcript", a.platformFeature("transcription"), a.topicTranscript)
	org.POST("/transcription/topics/:id/summary", a.platformFeature("transcription"), a.summarizeTranscriptionTopic)
	org.POST("/transcription/topics/:id/transcript-session", a.platformFeature("transcription"), a.openTopicTranscript)
	org.POST("/transcription/topics/:id/boundary", a.platformFeature("transcription"), a.decideTopicBoundary)
	org.POST("/transcription/topics/:id/range", a.platformFeature("transcription"), a.setTopicRange)
	org.POST("/transcription/topics/:id/search", a.platformFeature("transcription"), a.searchTopicCall)
	org.POST("/transcription/topics/:id/recover", a.platformFeature("transcription"), a.recoverTopicAt)
	org.POST("/transcription/sessions/:id/repair", a.platformFeature("transcription"), a.repairTranscription)
	org.PUT("/transcription/sessions/:id/topic-detection", a.platformFeature("transcription"), a.setTopicDetection)
	org.GET("/transcription/sessions/:id/repeats", a.platformFeature("transcription"), a.listRepeats)
	org.GET("/transcription/sessions/:id/changes", a.platformFeature("transcription"), a.listTranscriptionChanges)
	org.POST("/transcription/sessions/:id/changes/:changeId/undo", a.platformFeature("transcription"), a.undoTranscriptionChange)
	org.POST("/transcription/sessions/:id/repeats", a.platformFeature("transcription"), a.hideRepeats)
	org.POST("/transcription/topics/:id/speakers", a.platformFeature("transcription"), a.retryTopicSpeakers)
	org.GET("/transcription/topics/:id/export/:format", a.platformFeature("transcription"), a.exportTranscriptionTopic)
	org.GET("/transcription/sessions/:id/topics/export/:format", a.platformFeature("transcription"), a.exportTranscriptionTopics)
	org.PATCH("/transcription/stream-sources/:id/schedule", a.platformFeature("transcription"), a.updateTranscriptionStreamSchedule)
	org.POST("/transcription/stream-sources/:id/stop", a.platformFeature("transcription"), a.stopTranscriptionStreamSource)
	org.POST("/transcription/bot-sources/:id/rotate", a.platformFeature("transcription"), a.rotateTranscriptionBotSourceToken)
	org.POST("/transcription/bot-sources/:id/stop", a.platformFeature("transcription"), a.stopTranscriptionBotSource)
	org.POST("/transcription/sessions/:id/segments/assign-speaker", a.platformFeature("transcription"), a.assignTranscriptionSegments)
	org.PATCH("/transcription/sessions/:id/segments/batch", a.platformFeature("transcription"), a.updateTranscriptionSegmentsBatch)
	org.PATCH("/transcription/sessions/:id/segments/:segmentId", a.platformFeature("transcription"), a.updateTranscriptionSegment)
	org.GET("/transcription/sessions/:id/annotations", a.platformFeature("transcription"), a.listTranscriptionAnnotations)
	org.POST("/transcription/sessions/:id/annotations", a.platformFeature("transcription"), a.createTranscriptionAnnotation)
	org.PATCH("/transcription/sessions/:id/annotations/:annotationId", a.platformFeature("transcription"), a.updateTranscriptionAnnotation)
	org.DELETE("/transcription/sessions/:id/annotations/:annotationId", a.platformFeature("transcription"), a.deleteTranscriptionAnnotation)
	org.GET("/transcription/summary-templates", a.platformFeature("transcription"), a.listTranscriptionSummaryTemplates)
	org.POST("/transcription/summary-templates", a.platformFeature("transcription"), a.saveTranscriptionSummaryTemplate)
	org.PUT("/transcription/summary-templates/:templateId", a.platformFeature("transcription"), a.saveTranscriptionSummaryTemplate)
	org.DELETE("/transcription/summary-templates/:templateId", a.platformFeature("transcription"), a.deleteTranscriptionSummaryTemplate)
	org.PUT("/transcription/summary-template-choice", a.platformFeature("transcription"), a.chooseTranscriptionSummaryTemplate)
	org.POST("/transcription/sessions/:id/summary-rule-proposal", a.platformFeature("transcription"), a.proposeTranscriptionSummaryRule)
	org.GET("/transcription/sessions/:id/insights", a.platformFeature("transcription"), a.getTranscriptionInsights)
	org.POST("/transcription/sessions/:id/insights", a.platformFeature("transcription"), a.generateTranscriptionInsights)
	org.POST("/transcription/sessions/:id/polish", a.platformFeature("transcription"), a.polishTranscriptionSession)
	org.GET("/transcription/sessions/:id/export/:format", a.platformFeature("transcription"), a.exportTranscription)
	org.POST("/transcription/sessions/:id/export/:format", a.platformFeature("transcription"), a.exportTranscription)
	org.POST("/transcription/sessions/:id/join-code", a.platformFeature("transcription"), a.rotateTranscriptionJoinCode)
	org.POST("/transcription/sessions/:id/chat", a.platformFeature("transcription"), a.openTranscriptionChat)
	org.GET("/transcription/sessions/:id/notifications", a.platformFeature("transcription"), a.sessionNotifications)
	org.PUT("/transcription/sessions/:id/notifications", a.platformFeature("transcription"), a.sessionNotifications)
	org.GET("/notifications", a.listNotifications)
	org.POST("/notifications/read", a.markNotificationsRead)
	org.GET("/notifications/settings", a.notificationSettings)
	org.PUT("/notifications/settings", a.notificationSettings)
	org.POST("/notifications/push-subscriptions", a.pushSubscriptions)
	org.DELETE("/notifications/push-subscriptions", a.pushSubscriptions)
	org.POST("/notifications/test", a.testNotification)
	org.GET("/notifications/webhooks", a.listWebhooks)
	org.POST("/notifications/webhooks", a.createWebhook)
	org.PATCH("/notifications/webhooks/:id", a.updateWebhook)
	org.DELETE("/notifications/webhooks/:id", a.deleteWebhook)
	org.POST("/notifications/webhooks/:id/test", a.testWebhook)
	org.GET("/transcription/sessions/:id/sharing", a.platformFeature("transcription"), a.getTranscriptionSharing)
	org.PUT("/transcription/sessions/:id/sharing", a.platformFeature("transcription"), a.updateTranscriptionSharing)
	org.POST("/transcription/sessions/:id/members", a.platformFeature("transcription"), a.inviteTranscriptionMembers)
	org.PATCH("/transcription/sessions/:id/members/:email", a.platformFeature("transcription"), a.updateTranscriptionMember)
	org.DELETE("/transcription/sessions/:id/members/:email", a.platformFeature("transcription"), a.removeTranscriptionMember)
	org.GET("/transcription/sessions/:id/read-only", a.platformFeature("transcription"), a.getSharedTranscript)
	org.GET("/transcription/sessions/:id/view-link", a.platformFeature("transcription"), a.getTranscriptionViewLink)
	org.POST("/transcription/sessions/:id/view-link", a.platformFeature("transcription"), a.createTranscriptionViewLink)
	org.DELETE("/transcription/sessions/:id/view-link", a.platformFeature("transcription"), a.revokeTranscriptionViewLink)
	org.GET("/transcription/sessions/:id/join-requests", a.platformFeature("transcription"), a.listTranscriptionJoinRequests)
	org.POST("/transcription/join-requests/:id/approve", a.platformFeature("transcription"), a.approveTranscriptionJoinRequest)
	org.POST("/transcription/join-requests/:id/deny", a.platformFeature("transcription"), a.denyTranscriptionJoinRequest)
	for _, method := range []string{"GET", "POST"} {
		org.Handle(method, "/transcription/sessions/:id/speakers/:speakerId/library", a.platformFeature("transcription"), a.speakerLibrary)
	}
	org.PATCH("/transcription/sessions/:id/speakers/:speakerId", a.platformFeature("transcription"), a.renameTranscriptionSpeaker)
	org.POST("/transcription/sessions/:id/speakers/:speakerId/profile", a.platformFeature("transcription"), a.linkSpeakerProfile)
	org.POST("/transcription/sessions/:id/voices/rematch", a.platformFeature("transcription"), a.rematchVoices)
	org.DELETE("/transcription/sessions/:id/speakers/:speakerId/profile", a.platformFeature("transcription"), a.linkSpeakerProfile)
	org.POST("/transcription/sessions/:id/speakers/merge", a.platformFeature("transcription"), a.mergeTranscriptionSpeakers)
	org.POST("/transcription/sessions/:id/speakers/identify", a.platformFeature("transcription"), a.identifyTranscriptionSpeakers)
	org.POST("/transcription/sessions/:id/speaker-captions", a.platformFeature("transcription"), a.createSpeakerCaptionRun)
	org.GET("/transcription/sessions/:id/speaker-captions", a.platformFeature("transcription"), a.latestSpeakerCaptionRun)
	org.GET("/transcription/sessions/:id/speaker-captions/:runId", a.platformFeature("transcription"), a.getSpeakerCaptionRun)
	org.DELETE("/transcription/sessions/:id/speaker-captions/:runId", a.platformFeature("transcription"), a.cancelSpeakerCaptionRun)
	org.GET("/transcription/sessions/:id/speaker-captions/:runId/frames/:frameIndex", a.platformFeature("transcription"), a.speakerCaptionImage)
	org.GET("/transcription/sessions/:id/speakers/:speakerId/caption-evidence", a.platformFeature("transcription"), a.speakerCaptionEvidence)
	org.DELETE("/transcription/sessions/:id/speakers/:speakerId/suggestion", a.platformFeature("transcription"), a.dismissTranscriptionSpeakerSuggestion)
	org.GET("/transcription/sessions/:id/recordings", a.platformFeature("transcription"), a.listTranscriptionRecordings)
	org.GET("/transcription/sessions/:id/audio/:sourceId", a.platformFeature("transcription"), a.playStreamAudio)
	org.GET("/transcription/recordings/:id", a.platformFeature("transcription"), a.streamTranscriptionRecording)
	org.DELETE("/transcription/recordings/:id", a.platformFeature("transcription"), a.deleteTranscriptionRecording)
	// The handler takes session and source from the body; the browser posts to
	// the id-less path, the older :id form stays for existing clients.
	org.POST("/transcription/recordings/start", a.platformFeature("transcription"), a.startTranscriptionRecording)
	org.POST("/transcription/recordings/:id/start", a.platformFeature("transcription"), a.startTranscriptionRecording)
	org.PUT("/transcription/recordings/:id/parts/:part", a.platformFeature("transcription"), a.appendTranscriptionRecordingPart)
	org.POST("/transcription/recordings/:id/complete", a.platformFeature("transcription"), a.completeTranscriptionRecording)
	org.GET("/knowledge/sources/:id/file", a.platformFeature("unified_knowledge"), a.downloadKnowledgeSourceFile)
	org.GET("/knowledge/sources", a.platformFeature("unified_knowledge"), a.listKnowledgeSources)
	org.POST("/knowledge/sources", a.platformFeature("unified_knowledge"), a.scopedRateLimit("knowledge", 30), a.createKnowledgeSource)
	org.POST("/knowledge/sources/:id/reindex", a.platformFeature("unified_knowledge"), a.reindexKnowledgeSource)
	org.DELETE("/knowledge/sources/:id", a.platformFeature("unified_knowledge"), a.deleteKnowledgeSource)
	org.GET("/knowledge/items", a.platformFeature("unified_knowledge"), a.listKnowledgeItems)
	org.GET("/knowledge/items/:id", a.platformFeature("unified_knowledge"), a.getKnowledgeItemDetail)
	org.GET("/knowledge/spaces", a.platformFeature("unified_knowledge"), a.listKnowledgeSpaces)
	org.POST("/knowledge/spaces", a.platformFeature("unified_knowledge"), a.createKnowledgeSpace)
	org.GET("/knowledge/spaces/:id", a.platformFeature("unified_knowledge"), a.getKnowledgeSpace)
	org.PATCH("/knowledge/spaces/:id", a.platformFeature("unified_knowledge"), a.updateKnowledgeSpace)
	org.DELETE("/knowledge/spaces/:id", a.platformFeature("unified_knowledge"), a.deleteKnowledgeSpace)
	// Keep membership mutations outside /knowledge/spaces/:id. Gin treats a
	// wildcard at that prefix as a terminal route and rejects a deeper child
	// such as /spaces/:spaceId/items/:itemId during router construction.
	org.POST("/knowledge/space-items/:spaceId/:itemId", a.platformFeature("unified_knowledge"), a.assignKnowledgeItem)
	org.DELETE("/knowledge/space-items/:spaceId/:itemId", a.platformFeature("unified_knowledge"), a.removeKnowledgeItem)
	org.GET("/memories", a.listMemories)
	org.POST("/memories", a.createMemory)
	org.PATCH("/memories/:id", a.updateMemory)
	org.DELETE("/memories/:id", a.deleteMemory)
	org.GET("/assistants", a.listSavedAssistants)
	org.POST("/assistants", a.createSavedAssistant)
	org.GET("/assistants/:id", a.getSavedAssistant)
	org.PATCH("/assistants/:id", a.updateSavedAssistant)
	org.DELETE("/assistants/:id", a.deleteSavedAssistant)
	org.GET("/agents", a.listAgents)
	org.POST("/agents", a.createAgent)
	org.GET("/agents/:id", a.getAgent)
	org.PATCH("/agents/:id", a.updateAgent)
	org.DELETE("/agents/:id", a.deleteAgent)
	org.POST("/agents/:id/runs", a.createAgentRun)
	org.GET("/agent-connections", a.listAgentConnections)
	org.POST("/agent-connections", a.createAgentConnection)
	org.PATCH("/agent-connections/:id", a.updateAgentConnection)
	org.DELETE("/agent-connections/:id", a.deleteAgentConnection)
	org.POST("/agent-connections/discover", a.discoverAgentConnection)
	org.POST("/agent-connections/:id/test", a.testAgentConnection)
	org.GET("/agent-connections/:id/oauth/start", a.startAgentConnectionOAuth)
	org.GET("/agent-connections/:id/oauth/callback", a.finishAgentConnectionOAuth)
	org.POST("/agent-connections/:id/mtls", a.configureAgentConnectionMTLS)
	org.GET("/agent-workflows", a.listAgentWorkflows)
	org.GET("/agent-workflow-activity", a.listAgentWorkflowActivity)
	org.POST("/agent-workflows", a.createAgentWorkflow)
	org.GET("/agent-workflows/:id", a.getAgentWorkflow)
	org.GET("/agent-workflows/:id/versions", a.listAgentWorkflowVersions)
	org.GET("/agent-workflows/:id/versions/:version", a.getAgentWorkflowVersion)
	org.POST("/agent-workflows/:id/versions/:version/restore", a.restoreAgentWorkflowVersion)
	org.PATCH("/agent-workflows/:id", a.updateAgentWorkflow)
	org.GET("/agent-workflows/:id/notifications", a.workflowNotifications)
	org.PUT("/agent-workflows/:id/notifications", a.workflowNotifications)
	org.DELETE("/agent-workflows/:id", a.deleteAgentWorkflow)
	org.POST("/agent-workflows/:id/validate", a.validateAgentWorkflow)
	org.GET("/agent-workflows/:id/runs", a.listWorkflowRuns)
	org.POST("/agent-workflows/:id/runs", a.createWorkflowRun)
	org.GET("/agent-approvals", a.listAgentApprovals)
	org.GET("/agent-runs", a.listAgentRuns)
	org.GET("/agent-runs/:id", a.getAgentRun)
	org.DELETE("/agent-runs/:id", a.deleteAgentRun)
	org.GET("/agent-runs/:id/events", a.streamAgentRunEvents)
	org.POST("/agent-runs/:id/cancel", a.cancelAgentRun)
	org.POST("/agent-runs/:id/retry", a.retryAgentRun)
	org.POST("/agent-runs/:id/approvals/:approvalId", a.decideAgentApproval)
	org.POST("/agent-runs/:id/approvals/:approvalId/decision", a.decideAgentApproval)
	org.GET("/agent-runs/:id/artifacts/:artifactId", a.downloadAgentArtifact)
	org.GET("/automations", a.listAutomations)
	org.POST("/automations", a.createAutomation)
	org.PATCH("/automations/:id", a.updateAutomation)
	org.DELETE("/automations/:id", a.deleteAutomation)
	org.GET("/automations/:id/runs", a.listAutomationRuns)
	org.POST("/automations/:id/runs", a.platformFeature("agents"), a.runAutomation)
	org.GET("/conversation-folders", a.listConversationFolders)
	org.POST("/conversation-folders", a.createConversationFolder)
	org.PATCH("/conversation-folders/:id", a.updateConversationFolder)
	org.DELETE("/conversation-folders/:id", a.deleteConversationFolder)
	org.GET("/conversation-tags", a.listConversationTags)
	org.POST("/conversation-tags", a.createConversationTag)
	org.PATCH("/conversation-tags/:id", a.updateConversationTag)
	org.DELETE("/conversation-tags/:id", a.deleteConversationTag)
	org.POST("/conversations/:id/tags/:tagId", a.attachConversationTag)
	org.DELETE("/conversations/:id/tags/:tagId", a.detachConversationTag)
	org.GET("/notes", a.listNotes)
	org.POST("/notes", a.createNote)
	org.GET("/notes/:id", a.getNote)
	org.PATCH("/notes/:id", a.updateNote)
	org.DELETE("/notes/:id", a.deleteNote)
	org.GET("/templates", a.listDocumentTemplates)
	org.POST("/templates", a.scopedRateLimit("templates", 20), a.saveDocumentTemplate)
	org.GET("/templates/:id", a.getDocumentTemplate)
	org.GET("/templates/:id/file", a.getDocumentTemplate)
	org.POST("/templates/:id", a.scopedRateLimit("templates", 20), a.saveDocumentTemplate)
	org.DELETE("/templates/:id", a.deleteDocumentTemplate)
	org.GET("/prompts", a.listPrompts)
	org.POST("/prompts", a.scopedRateLimit("prompts", 60), a.createPrompt)
	org.PUT("/prompts/:id", a.scopedRateLimit("prompts", 60), a.updatePrompt)
	org.DELETE("/prompts/:id", a.deletePrompt)
	org.GET("/projects", a.listWorkspaceProjects)
	org.POST("/projects", a.createWorkspaceProject)
	org.GET("/projects/:id", a.getWorkspaceProject)
	org.PATCH("/projects/:id", a.updateWorkspaceProject)
	org.DELETE("/projects/:id", a.deleteWorkspaceProject)
	org.GET("/search", a.universalSearch)
	org.GET("/privacy/settings", a.getPrivacySettings)
	org.PUT("/privacy/settings", a.putPrivacySettings)
	org.GET("/privacy/export", a.exportPrivacyData)
	org.POST("/privacy/cleanup", a.runPrivacyCleanup)
	org.GET("/web/search", a.webSearch)
	org.GET("/web/fetch", a.webFetch)
	org.POST("/images/generate", a.scopedRateLimit("image", 20), a.generateImage)
	org.POST("/images/edit", a.scopedRateLimit("image", 20), a.editImage)
	org.GET("/images/:id", a.serveGeneratedImage)
	org.GET("/pdfs/:id", a.serveGeneratedPDF)
	org.GET("/files/:id", a.serveGeneratedChatFile)
	org.GET("/conversations/:id/context", a.getConversationContext)
	org.POST("/conversations/:id/context/knowledge/:sourceId", a.platformFeature("knowledge"), a.attachConversationKnowledge)
	org.PATCH("/conversations/:id/context/knowledge/:sourceId", a.platformFeature("knowledge"), a.updateConversationKnowledge)
	org.DELETE("/conversations/:id/context/knowledge/:sourceId", a.platformFeature("knowledge"), a.detachConversationKnowledge)
	org.POST("/conversations/:id/context/notes/:noteId", a.attachConversationNote)
	org.DELETE("/conversations/:id/context/notes/:noteId", a.detachConversationNote)
	org.POST("/conversations/:id/context/mcp/:serverId", a.platformFeature("mcp"), a.attachConversationMCP)
	org.DELETE("/conversations/:id/context/mcp/:serverId", a.platformFeature("mcp"), a.detachConversationMCP)
	org.POST("/conversations/:id/context/transcription/:sessionId", a.platformFeature("transcription"), a.attachConversationTranscription)
	org.DELETE("/conversations/:id/context/transcription/:sessionId", a.platformFeature("transcription"), a.detachConversationTranscription)
	org.POST("/conversations/:id/attachments", a.platformFeature("attachments"), a.createConversationAttachment)
	org.POST("/conversations/:id/attachments/url", a.platformFeature("attachments"), a.createConversationURLAttachment)
	org.POST("/conversations/:id/attachments/text", a.platformFeature("attachments"), a.createConversationTextAttachment)
	org.GET("/mcp/servers", a.platformFeature("mcp"), a.listMCPServers)
	org.POST("/mcp/servers", a.platformFeature("mcp"), a.createMCPServer)
	org.PATCH("/mcp/servers/:id", a.platformFeature("mcp"), a.updateMCPServer)
	org.DELETE("/mcp/servers/:id", a.platformFeature("mcp"), a.deleteMCPServer)
	org.POST("/mcp/servers/:id/test", a.platformFeature("mcp"), a.testMCPServer)
	org.GET("/mcp/servers/:id/tools", a.platformFeature("mcp"), a.listMCPTools)
	org.GET("/mcp/servers/:id/resources", a.platformFeature("mcp"), a.listMCPResources)
	org.POST("/mcp/servers/:id/resources/read", a.platformFeature("mcp"), a.readMCPResource)
	org.GET("/mcp/servers/:id/prompts", a.platformFeature("mcp"), a.listMCPPrompts)
	org.POST("/mcp/servers/:id/prompts/get", a.platformFeature("mcp"), a.getMCPPrompt)
	org.POST("/mcp/apps", a.platformFeature("mcp"), a.mcpAppsBridge)
	org.GET("/mcp/servers/:id/oauth/start", a.platformFeature("mcp"), a.mcpOAuthStart)
	org.GET("/conversations", a.listConversations)
	org.POST("/conversations", a.createConversation)
	org.GET("/conversations/:id", a.getConversation)
	org.PATCH("/conversations/:id", a.updateConversation)
	org.DELETE("/conversations/:id", a.deleteConversation)
	org.GET("/conversations/:id/export", a.exportConversation)
	org.GET("/conversations/:id/canvas/:document", a.canvasDocument)
	org.PUT("/conversations/:id/canvas/:document", a.canvasDocument)
	org.GET("/conversations/:id/messages", a.listConversationMessages)
	org.PUT("/conversations/:id/messages/:messageId", a.upsertAssistantMessage)
	org.PATCH("/conversations/:id/messages/:messageId", a.updateAssistantMessage)
	org.POST("/tools/redaction/extract", a.scopedRateLimit("redaction-extract", 20), a.extractRedactionText)
	org.POST("/tools/redaction/export", a.scopedRateLimit("redaction-export", 20), a.exportRedactedPDF)
	org.POST("/tools/redaction/scan", a.platformFeature("ai"), a.scopedRateLimit("redaction-scan", 60), a.scanRedactionText)
	org.POST("/tools/redaction/docx", a.scopedRateLimit("redaction-export", 20), a.exportRewrittenDOCX)
	org.POST("/tools/documents/text", a.scopedRateLimit("document-text", 20), a.extractDocumentText)
	org.POST("/tools/documents/searchable", a.scopedRateLimit("document-text", 20), a.exportSearchablePDF)
	org.POST("/tools/compare/summarize", a.platformFeature("ai"), a.scopedRateLimit("compare-summary", 20), a.summarizeDocumentChanges)
	org.POST("/tools/canvas/revise", a.platformFeature("ai"), a.scopedRateLimit("canvas-revise", 20), a.reviseCanvasSelection)
	org.POST("/chat", a.platformFeature("ai"), a.scopedRateLimit("chat", 60), a.assistantUIChat)
	org.GET("/chat/resume/:streamId", a.platformFeature("ai"), a.resumeChatStream)

	protected.GET("/streams/voice", a.platformFeature("voice"), a.voiceSSE)
	protected.GET("/mcp/servers/:id/icon", a.serveMCPServerIcon)
	protected.POST("/mcp/servers/:id/icon", a.uploadMCPServerIcon)
	protected.DELETE("/mcp/servers/:id/icon", a.deleteMCPServerIcon)
	router.GET("/api/v1/streams/transcription", a.platformFeature("transcription"), a.transcriptionSSE)
	router.POST("/api/v1/streams/:streamId/events", a.writeHTTPStreamEvent)
	router.POST("/api/v1/streams/:streamId/audio", a.writeHTTPStreamAudio)
	protected.GET("/organizations/:id/members/:userId/avatar", a.serveOrganizationMemberAvatar)
	organizationRoutes := protected.Group("/organizations/:id")
	organizationRoutes.Use(middleware.RequireOrg(a.DB))
	organizationRoutes.PATCH("", middleware.RequireOrgRole("owner", "admin"), a.updateOrganization)
	organizationRoutes.POST("/archive", middleware.RequireOrgRole("owner"), a.archiveOrganization)
	organizationRoutes.DELETE("", middleware.RequireOrgRole("owner"), a.deleteOrganization)
	organizationRoutes.DELETE("/leave", a.leaveOrganization)
	organizationRoutes.GET("/admin/defaults", middleware.RequireOrgRole("owner", "admin"), a.getOrganizationAdminDefaults)
	organizationRoutes.PUT("/admin/defaults", middleware.RequireOrgRole("owner", "admin"), a.putOrganizationAdminDefaults)
	organizationRoutes.GET("/admin/analytics", middleware.RequireOrgRole("owner", "admin"), a.getOrganizationAnalytics)
	organizationRoutes.GET("/admin/transcriptions", middleware.RequireOrgRole("owner", "admin"), a.listAdminTranscriptions)
	organizationRoutes.POST("/admin/transcriptions/:sessionId/support", middleware.RequireOrgRole("owner", "admin"), a.grantSupportAccess)
	organizationRoutes.DELETE("/admin/transcriptions/:sessionId/support", middleware.RequireOrgRole("owner", "admin"), a.endSupportAccess)
	organizationRoutes.GET("/admin/usage", middleware.RequireOrgRole("owner", "admin"), a.getOrganizationUsage)
	organizationRoutes.PUT("/admin/usage/default", middleware.RequireOrgRole("owner", "admin"), a.putOrganizationUsageDefault)
	organizationRoutes.PUT("/admin/usage/members/:userId", middleware.RequireOrgRole("owner", "admin"), a.putMemberUsageLimit)
	organizationRoutes.GET("/members", a.listOrganizationMembers)
	organizationRoutes.POST("/members", middleware.RequireOrgRole("owner", "admin"), a.addOrganizationMember)
	organizationRoutes.PATCH("/members/:userId", middleware.RequireOrgRole("owner", "admin"), a.updateOrganizationMember)
	organizationRoutes.DELETE("/members/:userId", middleware.RequireOrgRole("owner", "admin"), a.removeOrganizationMember)
	return router
}

func (a *App) registerAuthRoutes(router *gin.Engine) {
	group := router.Group("/api/v1/auth")
	group.POST("/register", a.register)
	group.POST("/login", a.login)
	group.POST("/setup-code", a.verifySetupCode)
	group.GET("/oidc/start", a.oidcStart)
	group.GET("/oidc/:provider/start", a.oidcStart)
	group.GET("/oidc/callback", a.oidcCallback)
	group.GET("/config", a.authConfig)
}

func (a *App) issueSession(c *gin.Context, user models.User) error {
	if _, err := a.issueSessionToken(c, user); err != nil {
		return err
	}
	organizations, err := a.organizationsFor(c, user.ID)
	if err != nil {
		return err
	}
	c.JSON(http.StatusOK, gin.H{"user": user, "organizations": organizations})
	return nil
}

func (a *App) issueSessionToken(c *gin.Context, user models.User) (string, error) {
	sessionID := uuid.New()
	if _, err := a.DB.ExecContext(c, `INSERT INTO user_sessions (id, user_id, expires_at, user_agent, ip_address) VALUES ($1, $2, now() + interval '12 hours', $3, NULLIF($4, '')::inet)`, sessionID, user.ID, truncateSessionUserAgent(c.GetHeader("User-Agent")), remoteIP(c)); err != nil {
		return "", err
	}
	token, err := a.Tokens.IssueWithSession(user.ID, user.Email, user.PlatformAdmin, sessionID.String(), user.SessionVersion)
	if err != nil {
		return "", err
	}
	a.setSessionCookie(c, token, 12*60*60)
	if err := a.setCSRFCookie(c); err != nil {
		return "", err
	}
	return token, nil
}

func (a *App) setSessionCookie(c *gin.Context, token string, maxAge int) {
	c.SetSameSite(a.cookieSameSite())
	c.SetCookie("justai_session", token, maxAge, "/", a.Config.CookieDomain, a.Config.SecureCookies, true)
	if maxAge < 0 {
		c.SetCookie("justai_csrf", "", maxAge, "/", a.Config.CookieDomain, a.Config.SecureCookies, false)
	}
}

func (a *App) setCSRFCookie(c *gin.Context) error {
	value := make([]byte, 32)
	if _, err := rand.Read(value); err != nil {
		return err
	}
	c.SetSameSite(a.cookieSameSite())
	c.SetCookie("justai_csrf", base64.RawURLEncoding.EncodeToString(value), 12*60*60, "/", a.Config.CookieDomain, a.Config.SecureCookies, false)
	return nil
}

func remoteIP(c *gin.Context) string {
	if c == nil || c.Request == nil {
		return ""
	}
	value := strings.TrimSpace(c.Request.RemoteAddr)
	if host, _, err := net.SplitHostPort(value); err == nil {
		return host
	}
	return value
}

func truncateSessionUserAgent(value string) string {
	value = strings.TrimSpace(value)
	if len(value) > 512 {
		return value[:512]
	}
	return value
}

func (a *App) cookieSameSite() http.SameSite {
	switch strings.ToLower(strings.TrimSpace(a.Config.CookieSameSite)) {
	case "strict":
		return http.SameSiteStrictMode
	case "none":
		return http.SameSiteNoneMode
	default:
		return http.SameSiteLaxMode
	}
}

func (a *App) userByID(ctx context.Context, userID uuid.UUID) (models.User, error) {
	var user models.User
	err := a.DB.QueryRowContext(ctx, `SELECT id, email, display_name, is_platform_admin, COALESCE(status, 'active'), suspended_at, COALESCE(suspended_reason, ''), COALESCE(session_version, 0), last_login_at, CASE WHEN EXISTS (SELECT 1 FROM user_avatars WHERE user_id=$1) THEN '/api/v1/profile/avatar' ELSE '' END, COALESCE((SELECT floor(extract(epoch FROM updated_at) * 1000000)::text FROM user_avatars WHERE user_id=$1), '') FROM users WHERE id = $1`, userID).Scan(&user.ID, &user.Email, &user.DisplayName, &user.PlatformAdmin, &user.Status, &user.SuspendedAt, &user.SuspendedReason, &user.SessionVersion, &user.LastLoginAt, &user.AvatarURL, &user.AvatarVersion)
	return user, err
}

func (a *App) organizationsFor(ctx context.Context, userID uuid.UUID) ([]models.Organization, error) {
	rows, err := a.DB.QueryContext(ctx, `SELECT o.id, o.name, o.slug, om.role, COALESCE(o.status, 'active') FROM organizations o JOIN organization_members om ON om.organization_id = o.id WHERE om.user_id = $1 AND COALESCE(o.status, 'active') = 'active' ORDER BY o.created_at`, userID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	result := []models.Organization{}
	for rows.Next() {
		var item models.Organization
		if err := rows.Scan(&item.ID, &item.Name, &item.Slug, &item.Role, &item.Status); err != nil {
			return nil, err
		}
		result = append(result, item)
	}
	return result, rows.Err()
}

func (a *App) me(c *gin.Context) {
	principal, _ := middleware.GetPrincipal(c)
	user, err := a.userByID(c, principal.UserID)
	if err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	organizations, err := a.organizationsFor(c, user.ID)
	if err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	c.JSON(http.StatusOK, gin.H{"user": user, "organizations": organizations})
}

func (a *App) authConfig(c *gin.Context) {
	settings, err := a.readPlatformSettings(c)
	controlsUnavailable := err != nil
	if err != nil {
		// The public config controls whether the login and signup UI is offered.
		// Never advertise those capabilities while the authoritative control row
		// cannot be read; auth handlers apply the same fail-closed policy.
		settings = platformSettings{MaintenanceMessage: "Platform controls are temporarily unavailable"}
	}
	providers := a.publicOIDCProviders(c)
	var setupRequired bool
	// Only the empty installation advertises administrator account creation.
	_ = a.DB.QueryRowContext(c, `SELECT NOT EXISTS (SELECT 1 FROM users)`).Scan(&setupRequired)
	c.JSON(http.StatusOK, gin.H{
		"setupRequired":       setupRequired,
		"setupCodeRequired":   setupRequired && a.setupCodeRequired,
		"oidcEnabled":         len(providers) > 0,
		"oidcLabel":           "Continue with OIDC",
		"oidcProviders":       providers,
		"loginEnabled":        settings.LoginEnabled,
		"localAuthEnabled":    settings.LocalAuthEnabled,
		"signupEnabled":       settings.SignupEnabled,
		"maintenanceMessage":  settings.MaintenanceMessage,
		"maintenance":         publicMaintenance(settings),
		"banners":             a.activePlatformBanners(c),
		"controlsUnavailable": controlsUnavailable,
		// Opt-in features the interface offers only when they are on.
		"features": gin.H{"bundestag": settings.BundestagEnabled, "chatgpt": settings.ChatGPTEnabled, "apiAccess": settings.APIAccessEnabled, "speakerLibrary": a.voiceLibraryEnabled(c)},
	})
}

func (a *App) listOrganizations(c *gin.Context) {
	principal, _ := middleware.GetPrincipal(c)
	organizations, err := a.organizationsFor(c, principal.UserID)
	if err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	c.JSON(http.StatusOK, gin.H{"organizations": organizations})
}

func (a *App) logout(c *gin.Context) {
	if principal, ok := middleware.GetPrincipal(c); ok && principal.SessionID != uuid.Nil {
		if _, err := a.DB.ExecContext(c, `UPDATE user_sessions SET revoked_at = COALESCE(revoked_at, now()) WHERE id = $1 AND user_id = $2`, principal.SessionID, principal.UserID); err != nil {
			writeError(c, http.StatusInternalServerError, err)
			return
		}
	}
	a.setSessionCookie(c, "", -1)
	c.Status(http.StatusNoContent)
}

func decodeJSON(c *gin.Context, target any) bool {
	if err := c.ShouldBindJSON(target); err != nil {
		writeError(c, http.StatusBadRequest, publicError("invalid_request", "request body is invalid"))
		return false
	}
	return true
}

func jsonRaw(value any) []byte {
	encoded, _ := json.Marshal(value)
	return encoded
}

func nullableString(value string) any {
	if strings.TrimSpace(value) == "" {
		return nil
	}
	return value
}
