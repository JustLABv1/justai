package server

import (
	"context"
	"database/sql"
	"fmt"
	"net/http"
	"strings"

	"github.com/gin-gonic/gin"
	"justai-backend/middleware"
)

// platformCapabilityEnabled is used by long-lived chat and voice workflows
// that cannot be wrapped in a Gin middleware without turning off the entire
// workflow. A missing settings row/table must fail closed for a running
// application; isolated nil-DB fixtures retain their historical defaults.
func (a *App) platformCapabilityEnabled(ctx context.Context, feature string) bool {
	if a.DB == nil {
		// A nil DB is used by a few isolated unit-test handlers. A running
		// application always has a database and must not silently re-enable a
		// capability when its control-plane state cannot be read.
		return false
	}
	column := map[string]string{
		"mcp":       "mcp_enabled",
		"agents":    "agents_enabled",
		"knowledge": "knowledge_enabled",
		// unified_knowledge is the product-facing capability name. Keep the
		// existing platform setting as the storage-compatible source of truth
		// while deployments roll out the new workspace.
		"unified_knowledge": "knowledge_enabled",
		"attachments":       "attachments_enabled",
		"ai":                "ai_enabled",
		"voice":             "voice_enabled",
		"transcription":     "transcription_enabled",
		"bundestag":         "bundestag_enabled",
		"chatgpt":           "chatgpt_enabled",
		"api":               "api_access_enabled",
	}[strings.ToLower(feature)]
	if column == "" {
		return true
	}
	var enabled bool
	if err := a.DB.QueryRowContext(ctx, `SELECT `+column+` FROM platform_settings WHERE id = TRUE`).Scan(&enabled); err != nil {
		return false
	}
	return enabled
}

type platformSettings struct {
	LoginEnabled         bool `json:"loginEnabled"`
	LocalAuthEnabled     bool `json:"localAuthEnabled"`
	SignupEnabled        bool `json:"signupEnabled"`
	AIEnabled            bool `json:"aiEnabled"`
	VoiceEnabled         bool `json:"voiceEnabled"`
	TranscriptionEnabled bool `json:"transcriptionEnabled"`
	MCPEnabled           bool `json:"mcpEnabled"`
	KnowledgeEnabled     bool `json:"knowledgeEnabled"`
	AttachmentsEnabled   bool `json:"attachmentsEnabled"`
	AgentsEnabled        bool `json:"agentsEnabled"`
	// BundestagEnabled turns on the opt-in Bundestag features; off by default.
	BundestagEnabled bool `json:"bundestagEnabled"`
	// ChatGPTEnabled turns on the opt-in "Sign in with ChatGPT" endpoints;
	// off by default.
	ChatGPTEnabled bool `json:"chatgptEnabled"`
	// APIAccessEnabled turns on personal API tokens and the OpenAI-compatible
	// API; off by default.
	APIAccessEnabled   bool   `json:"apiAccessEnabled"`
	MaintenanceMessage string `json:"maintenanceMessage"`
	// MaintenanceEnabled replaces the interface with the maintenance page for
	// everyone except platform administrators.
	MaintenanceEnabled bool             `json:"maintenanceEnabled"`
	MaintenanceTitle   string           `json:"maintenanceTitle"`
	MaintenanceLinks   maintenanceLinks `json:"maintenanceLinks"`
	UpdatedBy          any              `json:"updatedBy,omitempty"`
	UpdatedAt          any              `json:"updatedAt,omitempty"`
}

func (a *App) readPlatformSettings(c *gin.Context) (platformSettings, error) {
	if a.DB == nil {
		return platformSettings{LoginEnabled: true, LocalAuthEnabled: true, SignupEnabled: true, AIEnabled: true, VoiceEnabled: true, TranscriptionEnabled: true, MCPEnabled: true, KnowledgeEnabled: true, AttachmentsEnabled: true, AgentsEnabled: true, BundestagEnabled: true, ChatGPTEnabled: true, APIAccessEnabled: true}, nil
	}
	// Scan by returned column name so an older deployment (or an older
	// compatibility fixture) that predates agents_enabled remains readable.
	// The migration adds the column, but settings are also read during startup
	// and must not silently reset unrelated controls if that migration is still
	// rolling out.
	settings := platformSettings{LoginEnabled: true, LocalAuthEnabled: true, SignupEnabled: true, AIEnabled: true, VoiceEnabled: true, TranscriptionEnabled: true, MCPEnabled: true, KnowledgeEnabled: true, AttachmentsEnabled: true, AgentsEnabled: true}
	rows, err := a.DB.QueryContext(c, `SELECT login_enabled, local_auth_enabled, signup_enabled, ai_enabled, voice_enabled, transcription_enabled, mcp_enabled, knowledge_enabled, attachments_enabled, agents_enabled, bundestag_enabled, chatgpt_enabled, api_access_enabled, maintenance_message, maintenance_enabled, maintenance_title, maintenance_links, updated_by, updated_at FROM platform_settings WHERE id = TRUE`)
	if err != nil {
		return settings, err
	}
	defer rows.Close()
	if !rows.Next() {
		if err := rows.Err(); err != nil {
			return settings, err
		}
		return settings, sql.ErrNoRows
	}
	columns, err := rows.Columns()
	if err != nil {
		return settings, err
	}
	destinations := make([]any, len(columns))
	for index, column := range columns {
		switch strings.ToLower(column) {
		case "login_enabled":
			destinations[index] = &settings.LoginEnabled
		case "local_auth_enabled":
			destinations[index] = &settings.LocalAuthEnabled
		case "signup_enabled":
			destinations[index] = &settings.SignupEnabled
		case "ai_enabled":
			destinations[index] = &settings.AIEnabled
		case "voice_enabled":
			destinations[index] = &settings.VoiceEnabled
		case "transcription_enabled":
			destinations[index] = &settings.TranscriptionEnabled
		case "mcp_enabled":
			destinations[index] = &settings.MCPEnabled
		case "knowledge_enabled":
			destinations[index] = &settings.KnowledgeEnabled
		case "attachments_enabled":
			destinations[index] = &settings.AttachmentsEnabled
		case "agents_enabled":
			destinations[index] = &settings.AgentsEnabled
		case "bundestag_enabled":
			destinations[index] = &settings.BundestagEnabled
		case "chatgpt_enabled":
			destinations[index] = &settings.ChatGPTEnabled
		case "api_access_enabled":
			destinations[index] = &settings.APIAccessEnabled
		case "maintenance_message":
			destinations[index] = &settings.MaintenanceMessage
		case "maintenance_enabled":
			destinations[index] = &settings.MaintenanceEnabled
		case "maintenance_title":
			destinations[index] = &settings.MaintenanceTitle
		case "maintenance_links":
			destinations[index] = &settings.MaintenanceLinks
		case "updated_by":
			destinations[index] = &settings.UpdatedBy
		case "updated_at":
			destinations[index] = &settings.UpdatedAt
		default:
			var ignored any
			destinations[index] = &ignored
		}
	}
	if err := rows.Scan(destinations...); err != nil {
		return settings, err
	}
	if settings.MaintenanceLinks == nil {
		settings.MaintenanceLinks = maintenanceLinks{}
	}
	return settings, nil
}

func (a *App) featureEnabled(c *gin.Context, feature string) bool {
	settings, err := a.readPlatformSettings(c)
	if err != nil {
		middleware.AbortError(c, http.StatusServiceUnavailable, "platform_controls_unavailable", "Platform controls are temporarily unavailable")
		return false
	}
	var enabled bool
	switch strings.ToLower(feature) {
	case "ai":
		enabled = settings.AIEnabled
	case "voice":
		enabled = settings.VoiceEnabled
	case "transcription":
		enabled = settings.TranscriptionEnabled
	case "mcp":
		enabled = settings.MCPEnabled
	case "knowledge":
		enabled = settings.KnowledgeEnabled
	case "unified_knowledge":
		enabled = settings.KnowledgeEnabled
	case "attachments":
		enabled = settings.AttachmentsEnabled
	case "agents":
		enabled = settings.AgentsEnabled
	case "bundestag":
		enabled = settings.BundestagEnabled
		if !enabled {
			// An opt-in feature is not "temporarily disabled": it was never turned on.
			middleware.AbortError(c, http.StatusServiceUnavailable, "feature_disabled", "The Bundestag features are not enabled on this platform")
			return false
		}
	case "chatgpt":
		if !settings.ChatGPTEnabled {
			middleware.AbortError(c, http.StatusServiceUnavailable, "feature_disabled", "The ChatGPT plan integration is not enabled on this platform")
			return false
		}
		return true
	case "api":
		if !settings.APIAccessEnabled {
			middleware.AbortError(c, http.StatusServiceUnavailable, "feature_disabled", "API access is not enabled on this platform")
			return false
		}
		return true
	default:
		enabled = true
	}
	if enabled {
		return true
	}
	message := strings.TrimSpace(settings.MaintenanceMessage)
	if message == "" {
		message = fmt.Sprintf("%s is temporarily disabled by the platform administrator", feature)
	}
	middleware.AbortError(c, http.StatusServiceUnavailable, "feature_disabled", message)
	return false
}

func (a *App) requirePlatformAdmin(c *gin.Context) bool {
	principal, ok := middleware.GetPrincipal(c)
	if ok && principal.PlatformAdmin {
		return true
	}
	middleware.AbortError(c, http.StatusForbidden, "platform_admin_required", "platform administrator access required")
	return false
}

func (a *App) platformFeature(feature string) gin.HandlerFunc {
	return func(c *gin.Context) {
		if a.featureEnabled(c, feature) {
			c.Next()
		}
	}
}
