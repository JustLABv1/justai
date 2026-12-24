package server

import (
	"database/sql"
	"encoding/json"
	"fmt"
	"log/slog"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"justai-backend/middleware"
)

const platformCatalogRouteKey = "justai.platform_catalog_route"

func markPlatformCatalogRoute(c *gin.Context) {
	c.Set(platformCatalogRouteKey, true)
}

func isPlatformCatalogRoute(c *gin.Context) bool {
	value, exists := c.Get(platformCatalogRouteKey)
	marked, ok := value.(bool)
	return exists && ok && marked
}

type platformSettingsRequest struct {
	LoginEnabled         *bool              `json:"loginEnabled"`
	LocalAuthEnabled     *bool              `json:"localAuthEnabled"`
	SignupEnabled        *bool              `json:"signupEnabled"`
	AIEnabled            *bool              `json:"aiEnabled"`
	VoiceEnabled         *bool              `json:"voiceEnabled"`
	TranscriptionEnabled *bool              `json:"transcriptionEnabled"`
	MCPEnabled           *bool              `json:"mcpEnabled"`
	KnowledgeEnabled     *bool              `json:"knowledgeEnabled"`
	AttachmentsEnabled   *bool              `json:"attachmentsEnabled"`
	AgentsEnabled        *bool              `json:"agentsEnabled"`
	BundestagEnabled     *bool              `json:"bundestagEnabled"`
	ChatGPTEnabled       *bool              `json:"chatgptEnabled"`
	APIAccessEnabled     *bool              `json:"apiAccessEnabled"`
	MaintenanceMessage   *string            `json:"maintenanceMessage"`
	MaintenanceEnabled   *bool              `json:"maintenanceEnabled"`
	MaintenanceTitle     *string            `json:"maintenanceTitle"`
	MaintenanceLinks     *[]maintenanceLink `json:"maintenanceLinks"`
	ExpectedUpdatedAt    *time.Time         `json:"expectedUpdatedAt"`
}

type platformHealthSnapshot struct {
	Database  platformDatabaseHealth `json:"database"`
	Workers   platformWorkerHealth   `json:"workers"`
	Providers platformProviderHealth `json:"providers"`
	MCP       platformMCPHealth      `json:"mcp"`
	Agents    platformAgentHealth    `json:"agents"`
	CheckedAt time.Time              `json:"checkedAt"`
}

type platformDatabaseHealth struct {
	OK bool `json:"ok"`
}

type platformWorkerHealth struct {
	RAG           bool                    `json:"rag"`
	Transcription bool                    `json:"transcription"`
	Agents        bool                    `json:"agents"`
	Details       []workerHealthAdminView `json:"details,omitempty"`
}

type platformAgentHealth struct {
	OK               bool `json:"ok"`
	Total            int  `json:"total"`
	Enabled          int  `json:"enabled"`
	ActiveRuns       int  `json:"activeRuns"`
	PendingApprovals int  `json:"pendingApprovals"`
}

type platformProviderHealth struct {
	OK             bool `json:"ok"`
	Total          int  `json:"total"`
	Enabled        int  `json:"enabled"`
	RecentFailures int  `json:"recentFailures"`
}

type platformMCPHealth struct {
	OK       bool `json:"ok"`
	Total    int  `json:"total"`
	Enabled  int  `json:"enabled"`
	Failures int  `json:"failures"`
}

type platformAttentionItem struct {
	ID          string `json:"id"`
	Severity    string `json:"severity"`
	Title       string `json:"title"`
	Description string `json:"description"`
	Tab         string `json:"tab"`
	Metric      any    `json:"metric,omitempty"`
}

type platformActivityItem struct {
	ID           int64     `json:"id"`
	Action       string    `json:"action"`
	ResourceType string    `json:"resourceType"`
	CreatedAt    time.Time `json:"createdAt"`
}

func (a *App) platformSettingsJSON(c *gin.Context) (platformSettings, bool) {
	if !a.requirePlatformAdmin(c) {
		return platformSettings{}, false
	}
	settings, err := a.readPlatformSettings(c)
	if err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return platformSettings{}, false
	}
	return settings, true
}

func (a *App) getPlatformSettings(c *gin.Context) {
	settings, ok := a.platformSettingsJSON(c)
	if ok {
		c.JSON(http.StatusOK, settings)
	}
}

func (a *App) putPlatformSettings(c *gin.Context) {
	if !a.requirePlatformAdmin(c) {
		return
	}
	var request platformSettingsRequest
	if !decodeJSON(c, &request) {
		return
	}
	current, err := a.readPlatformSettings(c)
	if err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	previous := current
	if request.LoginEnabled != nil {
		current.LoginEnabled = *request.LoginEnabled
	}
	if request.LocalAuthEnabled != nil {
		current.LocalAuthEnabled = *request.LocalAuthEnabled
	}
	if request.SignupEnabled != nil {
		current.SignupEnabled = *request.SignupEnabled
	}
	if request.AIEnabled != nil {
		current.AIEnabled = *request.AIEnabled
	}
	if request.VoiceEnabled != nil {
		current.VoiceEnabled = *request.VoiceEnabled
	}
	if request.TranscriptionEnabled != nil {
		current.TranscriptionEnabled = *request.TranscriptionEnabled
	}
	if request.MCPEnabled != nil {
		current.MCPEnabled = *request.MCPEnabled
	}
	if request.KnowledgeEnabled != nil {
		current.KnowledgeEnabled = *request.KnowledgeEnabled
	}
	if request.AttachmentsEnabled != nil {
		current.AttachmentsEnabled = *request.AttachmentsEnabled
	}
	if request.AgentsEnabled != nil {
		current.AgentsEnabled = *request.AgentsEnabled
	}
	if request.BundestagEnabled != nil {
		current.BundestagEnabled = *request.BundestagEnabled
	}
	if request.ChatGPTEnabled != nil {
		current.ChatGPTEnabled = *request.ChatGPTEnabled
	}
	if request.APIAccessEnabled != nil {
		current.APIAccessEnabled = *request.APIAccessEnabled
	}
	if request.MaintenanceMessage != nil {
		current.MaintenanceMessage = strings.TrimSpace(*request.MaintenanceMessage)
		if len([]rune(current.MaintenanceMessage)) > maxMaintenanceMessageLen {
			writeError(c, http.StatusBadRequest, fmt.Errorf("the maintenance message can be at most %d characters", maxMaintenanceMessageLen))
			return
		}
	}
	if request.MaintenanceEnabled != nil {
		current.MaintenanceEnabled = *request.MaintenanceEnabled
	}
	if request.MaintenanceTitle != nil {
		current.MaintenanceTitle = strings.TrimSpace(*request.MaintenanceTitle)
		if len([]rune(current.MaintenanceTitle)) > maxMaintenanceTitleLen {
			writeError(c, http.StatusBadRequest, fmt.Errorf("the maintenance title can be at most %d characters", maxMaintenanceTitleLen))
			return
		}
	}
	if request.MaintenanceLinks != nil {
		links, linksErr := normalizeMaintenanceLinks(*request.MaintenanceLinks)
		if linksErr != nil {
			writeError(c, http.StatusBadRequest, linksErr)
			return
		}
		current.MaintenanceLinks = links
	}
	principal, _ := middleware.GetPrincipal(c)
	args := []any{current.LoginEnabled, current.LocalAuthEnabled, current.SignupEnabled, current.AIEnabled, current.VoiceEnabled, current.TranscriptionEnabled, current.MCPEnabled, current.KnowledgeEnabled, current.AttachmentsEnabled, current.AgentsEnabled, current.MaintenanceMessage, principal.UserID, current.BundestagEnabled, current.MaintenanceEnabled, current.MaintenanceTitle, current.MaintenanceLinks, current.ChatGPTEnabled, current.APIAccessEnabled}
	query := `UPDATE platform_settings SET login_enabled = $1, local_auth_enabled = $2, signup_enabled = $3, ai_enabled = $4, voice_enabled = $5, transcription_enabled = $6, mcp_enabled = $7, knowledge_enabled = $8, attachments_enabled = $9, agents_enabled = $10, maintenance_message = $11, updated_by = $12, bundestag_enabled = $13, maintenance_enabled = $14, maintenance_title = $15, maintenance_links = $16::jsonb, chatgpt_enabled = $17, api_access_enabled = $18, updated_at = now() WHERE id = TRUE`
	if request.ExpectedUpdatedAt != nil {
		query = `UPDATE platform_settings SET login_enabled = $1, local_auth_enabled = $2, signup_enabled = $3, ai_enabled = $4, voice_enabled = $5, transcription_enabled = $6, mcp_enabled = $7, knowledge_enabled = $8, attachments_enabled = $9, agents_enabled = $10, maintenance_message = $11, updated_by = $12, bundestag_enabled = $13, maintenance_enabled = $14, maintenance_title = $15, maintenance_links = $16::jsonb, chatgpt_enabled = $17, api_access_enabled = $18, updated_at = now() WHERE id = TRUE AND updated_at = $19`
		args = append(args, *request.ExpectedUpdatedAt)
	}
	result, err := a.DB.ExecContext(c, query, args...)
	if err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	if request.ExpectedUpdatedAt != nil {
		if affected, affectedErr := result.RowsAffected(); affectedErr != nil {
			writeError(c, http.StatusInternalServerError, affectedErr)
			return
		} else if affected == 0 {
			writeError(c, http.StatusConflict, fmt.Errorf("platform settings changed since they were loaded; refresh and try again"))
			return
		}
	}
	changes := map[string]any{}
	addChange := func(name string, from, to any, changed bool) {
		if changed {
			changes[name] = gin.H{"from": from, "to": to}
		}
	}
	addChange("loginEnabled", previous.LoginEnabled, current.LoginEnabled, request.LoginEnabled != nil)
	addChange("localAuthEnabled", previous.LocalAuthEnabled, current.LocalAuthEnabled, request.LocalAuthEnabled != nil)
	addChange("signupEnabled", previous.SignupEnabled, current.SignupEnabled, request.SignupEnabled != nil)
	addChange("aiEnabled", previous.AIEnabled, current.AIEnabled, request.AIEnabled != nil)
	addChange("voiceEnabled", previous.VoiceEnabled, current.VoiceEnabled, request.VoiceEnabled != nil)
	addChange("transcriptionEnabled", previous.TranscriptionEnabled, current.TranscriptionEnabled, request.TranscriptionEnabled != nil)
	addChange("mcpEnabled", previous.MCPEnabled, current.MCPEnabled, request.MCPEnabled != nil)
	addChange("knowledgeEnabled", previous.KnowledgeEnabled, current.KnowledgeEnabled, request.KnowledgeEnabled != nil)
	addChange("attachmentsEnabled", previous.AttachmentsEnabled, current.AttachmentsEnabled, request.AttachmentsEnabled != nil)
	addChange("agentsEnabled", previous.AgentsEnabled, current.AgentsEnabled, request.AgentsEnabled != nil)
	addChange("bundestagEnabled", previous.BundestagEnabled, current.BundestagEnabled, request.BundestagEnabled != nil)
	addChange("chatgptEnabled", previous.ChatGPTEnabled, current.ChatGPTEnabled, request.ChatGPTEnabled != nil)
	addChange("apiAccessEnabled", previous.APIAccessEnabled, current.APIAccessEnabled, request.APIAccessEnabled != nil)
	addChange("maintenanceMessage", previous.MaintenanceMessage, current.MaintenanceMessage, request.MaintenanceMessage != nil)
	addChange("maintenanceEnabled", previous.MaintenanceEnabled, current.MaintenanceEnabled, request.MaintenanceEnabled != nil)
	addChange("maintenanceTitle", previous.MaintenanceTitle, current.MaintenanceTitle, request.MaintenanceTitle != nil)
	addChange("maintenanceLinks", previous.MaintenanceLinks, current.MaintenanceLinks, request.MaintenanceLinks != nil)
	a.writePlatformAudit(c, "platform.settings.updated", "platform_settings", nil, gin.H{"changes": changes})
	// Read the server-generated timestamp so clients can use it as the next
	// optimistic-concurrency token.
	if refreshed, refreshErr := a.readPlatformSettings(c); refreshErr == nil {
		current = refreshed
	}
	c.JSON(http.StatusOK, current)
}

func (a *App) getPlatformOverview(c *gin.Context) {
	if !a.requirePlatformAdmin(c) {
		return
	}
	counts, err := a.readPlatformCounts(c)
	if err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	settings, err := a.readPlatformSettings(c)
	if err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	var databaseReady bool
	databaseReady = a.DB.PingContext(c) == nil
	c.JSON(http.StatusOK, gin.H{"counts": counts, "settings": settings, "readiness": gin.H{"database": databaseReady, "ragWorker": a.RAG != nil, "transcriptionWorker": a.Live != nil}})
}

func (a *App) readPlatformCounts(c *gin.Context) (map[string]int, error) {
	counts := map[string]int{}
	queries := map[string]string{
		"users":          `SELECT COUNT(*) FROM users`,
		"workspaces":     `SELECT COUNT(*) FROM organizations`,
		"endpoints":      `SELECT COUNT(*) FROM endpoint_settings`,
		"mcpServers":     `SELECT COUNT(*) FROM mcp_servers`,
		"agents":         `SELECT COUNT(*) FROM saved_assistants WHERE deleted_at IS NULL`,
		"agentWorkflows": `SELECT COUNT(*) FROM agent_workflows WHERE deleted_at IS NULL`,
		"conversations":  `SELECT COUNT(*) FROM conversations`,
		"transcriptions": `SELECT COUNT(*) FROM transcription_sessions`,
		"recentErrors":   `SELECT COUNT(*) FROM api_request_logs WHERE status_code >= 400 AND created_at >= now() - interval '24 hours'`,
	}
	for name, query := range queries {
		var count int
		if err := a.DB.QueryRowContext(c, query).Scan(&count); err != nil {
			return nil, err
		}
		counts[name] = count
	}
	return counts, nil
}

func (a *App) getPlatformDashboard(c *gin.Context) {
	if !a.requirePlatformAdmin(c) {
		return
	}
	counts, err := a.readPlatformCounts(c)
	if err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	settings, err := a.readPlatformSettings(c)
	if err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	health, err := a.readPlatformHealth(c)
	if err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	analytics, err := a.readAnalytics(c, nil)
	if err != nil {
		writeError(c, analyticsErrorStatus(err), err)
		return
	}
	activity, err := a.readRecentPlatformActivity(c)
	if err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	c.JSON(http.StatusOK, gin.H{
		"generatedAt":    time.Now().UTC(),
		"counts":         counts,
		"settings":       settings,
		"health":         health,
		"usage":          analytics,
		"attention":      append(platformAttentionItems(counts, settings, health, analytics.TranscriptionWorkers), a.storageAttention(c)...),
		"recentActivity": activity,
	})
}

func pageValues(c *gin.Context) (int, int, int) {
	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	pageSize, _ := strconv.Atoi(c.DefaultQuery("pageSize", "25"))
	if page < 1 {
		page = 1
	}
	if pageSize < 1 || pageSize > 100 {
		pageSize = 25
	}
	return page, pageSize, (page - 1) * pageSize
}

func (a *App) listPlatformUsers(c *gin.Context) {
	if !a.requirePlatformAdmin(c) {
		return
	}
	page, pageSize, offset := pageValues(c)
	query := strings.TrimSpace(c.Query("query"))
	status := strings.TrimSpace(c.Query("status"))
	rows, err := a.DB.QueryContext(c, `SELECT id, email, display_name, is_platform_admin, COALESCE(status, 'active'), suspended_at, COALESCE(suspended_reason, ''), last_login_at, created_at, COUNT(*) OVER() FROM users WHERE ($1 = '' OR email ILIKE '%' || $1 || '%' OR display_name ILIKE '%' || $1 || '%') AND ($2 = '' OR status = $2) ORDER BY created_at DESC LIMIT $3 OFFSET $4`, query, status, pageSize, offset)
	if err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	defer rows.Close()
	users := []gin.H{}
	total := 0
	for rows.Next() {
		var id uuid.UUID
		var email, displayName, state, reason string
		var admin bool
		var suspendedAt, lastLogin, createdAt sql.NullTime
		if err := rows.Scan(&id, &email, &displayName, &admin, &state, &suspendedAt, &reason, &lastLogin, &createdAt, &total); err != nil {
			writeError(c, http.StatusInternalServerError, err)
			return
		}
		users = append(users, gin.H{"id": id, "email": email, "displayName": displayName, "platformAdmin": admin, "status": state, "suspendedAt": nullTimeValue(suspendedAt), "suspendedReason": reason, "lastLoginAt": nullTimeValue(lastLogin), "createdAt": nullTimeValue(createdAt)})
	}
	c.JSON(http.StatusOK, gin.H{"users": users, "page": page, "pageSize": pageSize, "total": total})
}

func (a *App) getPlatformUser(c *gin.Context) {
	if !a.requirePlatformAdmin(c) {
		return
	}
	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		writeError(c, http.StatusBadRequest, fmt.Errorf("invalid user id"))
		return
	}
	var email, displayName, status, reason string
	var admin bool
	var suspendedAt, lastLogin, createdAt sql.NullTime
	if err := a.DB.QueryRowContext(c, `SELECT email, display_name, is_platform_admin, COALESCE(status, 'active'), suspended_at, COALESCE(suspended_reason, ''), last_login_at, created_at FROM users WHERE id = $1`, id).Scan(&email, &displayName, &admin, &status, &suspendedAt, &reason, &lastLogin, &createdAt); err != nil {
		writeError(c, http.StatusNotFound, fmt.Errorf("user not found"))
		return
	}
	orgRows, err := a.DB.QueryContext(c, `SELECT o.id, o.name, o.slug, om.role, COALESCE(o.status, 'active') FROM organizations o JOIN organization_members om ON om.organization_id = o.id WHERE om.user_id = $1 ORDER BY o.created_at`, id)
	if err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	defer orgRows.Close()
	orgs := []gin.H{}
	for orgRows.Next() {
		var orgID uuid.UUID
		var name, slug, role, orgStatus string
		if err := orgRows.Scan(&orgID, &name, &slug, &role, &orgStatus); err != nil {
			writeError(c, http.StatusInternalServerError, err)
			return
		}
		orgs = append(orgs, gin.H{"id": orgID, "name": name, "slug": slug, "role": role, "status": orgStatus})
	}
	c.JSON(http.StatusOK, gin.H{"user": gin.H{"id": id, "email": email, "displayName": displayName, "platformAdmin": admin, "status": status, "suspendedAt": nullTimeValue(suspendedAt), "suspendedReason": reason, "lastLoginAt": nullTimeValue(lastLogin), "createdAt": nullTimeValue(createdAt)}, "organizations": orgs})
}

func (a *App) listPlatformUserSessions(c *gin.Context) {
	if !a.requirePlatformAdmin(c) {
		return
	}
	userID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		writeError(c, http.StatusBadRequest, fmt.Errorf("invalid user id"))
		return
	}
	rows, err := a.DB.QueryContext(c, `SELECT id, issued_at, expires_at, last_seen_at, revoked_at, user_agent, ip_address::text FROM user_sessions WHERE user_id = $1 ORDER BY last_seen_at DESC`, userID)
	if err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	defer rows.Close()
	sessions := []gin.H{}
	for rows.Next() {
		var id uuid.UUID
		var issuedAt, expiresAt, lastSeenAt time.Time
		var revokedAt sql.NullTime
		var userAgent, ipAddress sql.NullString
		if err := rows.Scan(&id, &issuedAt, &expiresAt, &lastSeenAt, &revokedAt, &userAgent, &ipAddress); err != nil {
			writeError(c, http.StatusInternalServerError, err)
			return
		}
		sessions = append(sessions, gin.H{
			"id":         id,
			"issuedAt":   issuedAt,
			"expiresAt":  expiresAt,
			"lastSeenAt": lastSeenAt,
			"revokedAt":  nullTimeValue(revokedAt),
			"userAgent":  nullableStringValue(userAgent),
			"ipAddress":  nullableStringValue(ipAddress),
			"active":     !revokedAt.Valid && expiresAt.After(time.Now()),
		})
	}
	if err := rows.Err(); err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	c.JSON(http.StatusOK, gin.H{"sessions": sessions})
}

func (a *App) revokePlatformUserSession(c *gin.Context) {
	if !a.requirePlatformAdmin(c) {
		return
	}
	userID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		writeError(c, http.StatusBadRequest, fmt.Errorf("invalid user id"))
		return
	}
	sessionID, err := uuid.Parse(c.Param("sessionId"))
	if err != nil {
		writeError(c, http.StatusBadRequest, fmt.Errorf("invalid session id"))
		return
	}
	result, err := a.DB.ExecContext(c, `UPDATE user_sessions SET revoked_at = COALESCE(revoked_at, now()) WHERE id = $1 AND user_id = $2`, sessionID, userID)
	if err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	if affected, affectedErr := result.RowsAffected(); affectedErr != nil {
		writeError(c, http.StatusInternalServerError, affectedErr)
		return
	} else if affected == 0 {
		writeError(c, http.StatusNotFound, fmt.Errorf("session not found"))
		return
	}
	a.writePlatformAudit(c, "platform.user.session_revoked", "user_session", &sessionID, gin.H{"userId": userID})
	c.JSON(http.StatusOK, gin.H{"ok": true})
}

type platformUserPatch struct {
	Email           *string `json:"email"`
	DisplayName     *string `json:"displayName"`
	Status          *string `json:"status"`
	PlatformAdmin   *bool   `json:"platformAdmin"`
	SuspendedReason string  `json:"suspendedReason"`
}

func (a *App) updatePlatformUser(c *gin.Context) {
	if !a.requirePlatformAdmin(c) {
		return
	}
	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		writeError(c, http.StatusBadRequest, fmt.Errorf("invalid user id"))
		return
	}
	var request platformUserPatch
	if !decodeJSON(c, &request) {
		return
	}
	status := ""
	if request.Status != nil {
		status = strings.ToLower(strings.TrimSpace(*request.Status))
		if status != "active" && status != "suspended" {
			writeError(c, http.StatusBadRequest, fmt.Errorf("status must be active or suspended"))
			return
		}
	}
	transaction, err := a.DB.BeginTx(c, nil)
	if err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	defer transaction.Rollback()
	if _, err := transaction.ExecContext(c, `LOCK TABLE users IN SHARE ROW EXCLUSIVE MODE`); err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	var currentAdmin bool
	var currentStatus, currentEmail, currentDisplayName string
	if err := transaction.QueryRowContext(c, `SELECT email, display_name, is_platform_admin, COALESCE(status, 'active') FROM users WHERE id = $1 FOR UPDATE`, id).Scan(&currentEmail, &currentDisplayName, &currentAdmin, &currentStatus); err != nil {
		writeError(c, http.StatusNotFound, fmt.Errorf("user not found"))
		return
	}
	removingActiveAdmin := currentAdmin && currentStatus == "active" && ((request.PlatformAdmin != nil && !*request.PlatformAdmin) || status == "suspended")
	if removingActiveAdmin {
		var admins int
		if err := transaction.QueryRowContext(c, `SELECT COUNT(*) FROM users WHERE is_platform_admin = TRUE AND COALESCE(status, 'active') = 'active'`).Scan(&admins); err != nil {
			writeError(c, http.StatusInternalServerError, err)
			return
		}
		if admins <= 1 {
			message := "the final active platform administrator cannot be changed"
			if request.PlatformAdmin != nil && !*request.PlatformAdmin && status != "suspended" {
				message = "the final platform administrator cannot be demoted"
			} else if status == "suspended" && (request.PlatformAdmin == nil || *request.PlatformAdmin) {
				message = "the final active platform administrator cannot be suspended"
			}
			writeError(c, http.StatusConflict, fmt.Errorf("%s", message))
			return
		}
	}
	platformAdminChanged := request.PlatformAdmin != nil && *request.PlatformAdmin != currentAdmin
	if _, err := transaction.ExecContext(c, `UPDATE users SET email = COALESCE(NULLIF($2, ''), email), display_name = COALESCE(NULLIF($3, ''), display_name), status = COALESCE(NULLIF($4, ''), status), suspended_at = CASE WHEN $4 = 'suspended' THEN COALESCE(suspended_at, now()) WHEN $4 = 'active' THEN NULL ELSE suspended_at END, suspended_reason = CASE WHEN $4 = 'suspended' THEN NULLIF($5, '') WHEN $4 = 'active' THEN NULL ELSE suspended_reason END, is_platform_admin = COALESCE($6, is_platform_admin), session_version = CASE WHEN $7 THEN COALESCE(session_version, 0) + 1 ELSE COALESCE(session_version, 0) END, updated_at = now() WHERE id = $1`, id, valueOrEmpty(request.Email), valueOrEmpty(request.DisplayName), status, strings.TrimSpace(request.SuspendedReason), request.PlatformAdmin, request.Status != nil || platformAdminChanged); err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	if err := transaction.Commit(); err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	newEmail := currentEmail
	if strings.TrimSpace(valueOrEmpty(request.Email)) != "" {
		newEmail = strings.TrimSpace(valueOrEmpty(request.Email))
	}
	newDisplayName := currentDisplayName
	if strings.TrimSpace(valueOrEmpty(request.DisplayName)) != "" {
		newDisplayName = strings.TrimSpace(valueOrEmpty(request.DisplayName))
	}
	newStatus := currentStatus
	if status != "" {
		newStatus = status
	}
	a.writePlatformAudit(c, "platform.user.updated", "user", &id, gin.H{"changes": gin.H{
		"email":         gin.H{"from": currentEmail, "to": newEmail},
		"displayName":   gin.H{"from": currentDisplayName, "to": newDisplayName},
		"status":        gin.H{"from": currentStatus, "to": newStatus},
		"platformAdmin": gin.H{"from": currentAdmin, "to": request.PlatformAdmin != nil && *request.PlatformAdmin || request.PlatformAdmin == nil && currentAdmin},
	}})
	a.getPlatformUser(c)
}

func (a *App) revokePlatformUserSessions(c *gin.Context) {
	if !a.requirePlatformAdmin(c) {
		return
	}
	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		writeError(c, http.StatusBadRequest, fmt.Errorf("invalid user id"))
		return
	}
	result, err := a.DB.ExecContext(c, `UPDATE users SET session_version = COALESCE(session_version, 0) + 1, updated_at = now() WHERE id = $1`, id)
	if err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	if count, _ := result.RowsAffected(); count == 0 {
		writeError(c, http.StatusNotFound, fmt.Errorf("user not found"))
		return
	}
	// Signing someone out everywhere also ends their API tokens: both are used
	// when an account may be compromised.
	principal, _ := middleware.GetPrincipal(c)
	revokedTokens, err := a.revokeUserAPITokens(c, id, principal.UserID)
	if err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	removedDevices, err := a.removeUserVoiceDevices(c, id)
	if err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	a.writePlatformAudit(c, "platform.user.sessions_revoked", "user", &id, gin.H{"apiTokensRevoked": revokedTokens, "voiceDevicesRemoved": removedDevices})
	c.JSON(http.StatusOK, gin.H{"ok": true})
}

type platformUserDeleteRequest struct {
	Confirm               bool        `json:"confirm"`
	DeleteOrganizationIDs []uuid.UUID `json:"deleteOrganizationIds"`
}

func (a *App) deletePlatformUser(c *gin.Context) {
	if !a.requirePlatformAdmin(c) {
		return
	}
	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		writeError(c, http.StatusBadRequest, fmt.Errorf("invalid user id"))
		return
	}
	principal, _ := middleware.GetPrincipal(c)
	if principal.UserID == id {
		// The audit event and the caller's session both depend on the actor
		// remaining present. Require another platform administrator to remove
		// this account instead of leaving an unaudited, half-revoked session.
		writeError(c, http.StatusConflict, fmt.Errorf("you cannot delete your own platform administrator account"))
		return
	}
	var request platformUserDeleteRequest
	if !decodeJSON(c, &request) {
		return
	}
	if !request.Confirm {
		writeError(c, http.StatusBadRequest, fmt.Errorf("explicit confirmation is required"))
		return
	}
	transaction, err := a.DB.BeginTx(c, nil)
	if err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	defer transaction.Rollback()
	if _, err := transaction.ExecContext(c, `LOCK TABLE users IN SHARE ROW EXCLUSIVE MODE`); err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	var admin bool
	var status string
	if err := transaction.QueryRowContext(c, `SELECT is_platform_admin, COALESCE(status, 'active') FROM users WHERE id = $1 FOR UPDATE`, id).Scan(&admin, &status); err != nil {
		writeError(c, http.StatusNotFound, fmt.Errorf("user not found"))
		return
	}
	if admin && status == "active" {
		var activeAdmins int
		if err := transaction.QueryRowContext(c, `SELECT COUNT(*) FROM users WHERE is_platform_admin = TRUE AND COALESCE(status, 'active') = 'active'`).Scan(&activeAdmins); err != nil {
			writeError(c, http.StatusInternalServerError, err)
			return
		}
		if activeAdmins <= 1 {
			writeError(c, http.StatusConflict, fmt.Errorf("the final active platform administrator cannot be removed"))
			return
		}
	}
	rows, err := transaction.QueryContext(c, `SELECT organization_id FROM organization_members WHERE user_id = $1 AND role = 'owner'`, id)
	if err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	owned := []uuid.UUID{}
	for rows.Next() {
		var orgID uuid.UUID
		if err := rows.Scan(&orgID); err != nil {
			rows.Close()
			writeError(c, http.StatusInternalServerError, err)
			return
		}
		owned = append(owned, orgID)
	}
	rows.Close()
	requested := map[uuid.UUID]bool{}
	for _, orgID := range request.DeleteOrganizationIDs {
		requested[orgID] = true
	}
	for _, orgID := range owned {
		if !requested[orgID] {
			writeError(c, http.StatusConflict, fmt.Errorf("transfer or explicitly delete every workspace owned by this user"))
			return
		}
		if _, err := transaction.ExecContext(c, `DELETE FROM organizations WHERE id = $1`, orgID); err != nil {
			writeError(c, http.StatusInternalServerError, err)
			return
		}
	}
	if _, err := transaction.ExecContext(c, `DELETE FROM users WHERE id = $1`, id); err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	if err := transaction.Commit(); err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	a.writePlatformAudit(c, "platform.user.deleted", "user", &id, gin.H{"deletedWorkspaces": len(owned)})
	c.Status(http.StatusNoContent)
}

func (a *App) listPlatformOrganizations(c *gin.Context) {
	if !a.requirePlatformAdmin(c) {
		return
	}
	page, pageSize, offset := pageValues(c)
	query := strings.TrimSpace(c.Query("query"))
	status := strings.TrimSpace(c.Query("status"))
	rows, err := a.DB.QueryContext(c, `SELECT o.id, o.name, o.slug, COALESCE(o.status, 'active'), o.created_at, COUNT(om.user_id), COUNT(*) OVER() FROM organizations o LEFT JOIN organization_members om ON om.organization_id = o.id WHERE ($1 = '' OR o.name ILIKE '%' || $1 || '%' OR o.slug ILIKE '%' || $1 || '%') AND ($2 = '' OR o.status = $2) GROUP BY o.id ORDER BY o.created_at DESC LIMIT $3 OFFSET $4`, query, status, pageSize, offset)
	if err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	defer rows.Close()
	orgs := []gin.H{}
	total := 0
	for rows.Next() {
		var id uuid.UUID
		var name, slug, state string
		var createdAt time.Time
		var members int
		if err := rows.Scan(&id, &name, &slug, &state, &createdAt, &members, &total); err != nil {
			writeError(c, http.StatusInternalServerError, err)
			return
		}
		orgs = append(orgs, gin.H{"id": id, "name": name, "slug": slug, "status": state, "members": members, "createdAt": createdAt})
	}
	c.JSON(http.StatusOK, gin.H{"organizations": orgs, "page": page, "pageSize": pageSize, "total": total})
}

func (a *App) getPlatformOrganization(c *gin.Context) {
	if !a.requirePlatformAdmin(c) {
		return
	}
	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		writeError(c, http.StatusBadRequest, fmt.Errorf("invalid organization id"))
		return
	}
	var name, slug, status string
	var createdAt time.Time
	if err := a.DB.QueryRowContext(c, `SELECT name, slug, COALESCE(status, 'active'), created_at FROM organizations WHERE id = $1`, id).Scan(&name, &slug, &status, &createdAt); err != nil {
		writeError(c, http.StatusNotFound, fmt.Errorf("workspace not found"))
		return
	}
	rows, err := a.DB.QueryContext(c, `SELECT u.id, u.email, u.display_name, om.role, om.created_at FROM organization_members om JOIN users u ON u.id = om.user_id WHERE om.organization_id = $1 ORDER BY CASE om.role WHEN 'owner' THEN 1 WHEN 'admin' THEN 2 ELSE 3 END, u.display_name`, id)
	if err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	defer rows.Close()
	members := []gin.H{}
	for rows.Next() {
		var userID uuid.UUID
		var email, displayName, role string
		var joined time.Time
		if err := rows.Scan(&userID, &email, &displayName, &role, &joined); err != nil {
			writeError(c, http.StatusInternalServerError, err)
			return
		}
		members = append(members, gin.H{"id": userID, "email": email, "displayName": displayName, "role": role, "createdAt": joined})
	}
	resources := gin.H{}
	resourceQueries := map[string]string{
		"conversations":    `SELECT COUNT(*) FROM conversations WHERE organization_id = $1`,
		"endpoints":        `SELECT COUNT(*) FROM endpoint_settings WHERE scope_type = 'organization' AND scope_id = $1`,
		"mcpServers":       `SELECT COUNT(*) FROM mcp_servers WHERE scope_type = 'organization' AND scope_id = $1`,
		"knowledgeSources": `SELECT COUNT(*) FROM knowledge_sources WHERE scope_type = 'organization' AND scope_id = $1`,
		"transcriptions":   `SELECT COUNT(*) FROM transcription_sessions WHERE organization_id = $1`,
	}
	for resource, query := range resourceQueries {
		var count int
		if err := a.DB.QueryRowContext(c, query, id).Scan(&count); err != nil {
			writeError(c, http.StatusInternalServerError, err)
			return
		}
		resources[resource] = count
	}
	c.JSON(http.StatusOK, gin.H{"organization": gin.H{"id": id, "name": name, "slug": slug, "status": status, "createdAt": createdAt}, "members": members, "resources": resources})
}

type platformOrganizationPatch struct {
	Name   *string `json:"name"`
	Status *string `json:"status"`
}

func (a *App) updatePlatformOrganization(c *gin.Context) {
	if !a.requirePlatformAdmin(c) {
		return
	}
	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		writeError(c, http.StatusBadRequest, fmt.Errorf("invalid organization id"))
		return
	}
	var request platformOrganizationPatch
	if !decodeJSON(c, &request) {
		return
	}
	status := ""
	if request.Status != nil {
		status = strings.ToLower(strings.TrimSpace(*request.Status))
		if status != "active" && status != "archived" && status != "suspended" {
			writeError(c, http.StatusBadRequest, fmt.Errorf("status must be active, archived, or suspended"))
			return
		}
	}
	var currentName, currentStatus string
	if err := a.DB.QueryRowContext(c, `SELECT name, COALESCE(status, 'active') FROM organizations WHERE id = $1`, id).Scan(&currentName, &currentStatus); err != nil {
		writeError(c, http.StatusNotFound, fmt.Errorf("workspace not found"))
		return
	}
	_, err = a.DB.ExecContext(c, `UPDATE organizations SET name = COALESCE(NULLIF($2, ''), name), status = COALESCE(NULLIF($3, ''), status) WHERE id = $1`, id, valueOrEmpty(request.Name), status)
	if err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	newName := currentName
	if strings.TrimSpace(valueOrEmpty(request.Name)) != "" {
		newName = strings.TrimSpace(valueOrEmpty(request.Name))
	}
	newStatus := currentStatus
	if status != "" {
		newStatus = status
	}
	a.writePlatformAudit(c, "platform.organization.updated", "organization", &id, gin.H{"changes": gin.H{
		"name":   gin.H{"from": currentName, "to": newName},
		"status": gin.H{"from": currentStatus, "to": newStatus},
	}})
	a.getPlatformOrganization(c)
}

type transferOwnershipRequest struct {
	NewOwnerID uuid.UUID `json:"newOwnerId"`
}

func (a *App) transferPlatformOrganizationOwnership(c *gin.Context) {
	if !a.requirePlatformAdmin(c) {
		return
	}
	organizationID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		writeError(c, http.StatusBadRequest, fmt.Errorf("invalid organization id"))
		return
	}
	var request transferOwnershipRequest
	if !decodeJSON(c, &request) {
		return
	}
	if request.NewOwnerID == uuid.Nil {
		writeError(c, http.StatusBadRequest, fmt.Errorf("newOwnerId is required"))
		return
	}
	transaction, err := a.DB.BeginTx(c, nil)
	if err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	defer transaction.Rollback()
	// Serialize ownership changes for this workspace. The partial unique index
	// in migration 051 is the final invariant; row locks keep the transition
	// itself from briefly creating two owners under concurrent requests.
	var workspaceID uuid.UUID
	if err := transaction.QueryRowContext(c, `SELECT id FROM organizations WHERE id = $1 FOR UPDATE`, organizationID).Scan(&workspaceID); err != nil {
		if err == sql.ErrNoRows {
			writeError(c, http.StatusNotFound, fmt.Errorf("workspace not found"))
			return
		}
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	var currentOwner uuid.UUID
	if err := transaction.QueryRowContext(c, `SELECT user_id FROM organization_members WHERE organization_id = $1 AND role = 'owner' ORDER BY created_at, user_id LIMIT 1 FOR UPDATE`, organizationID).Scan(&currentOwner); err != nil {
		writeError(c, http.StatusNotFound, fmt.Errorf("workspace owner not found"))
		return
	}
	var newOwnerRole, newOwnerStatus string
	if err := transaction.QueryRowContext(c, `SELECT om.role, COALESCE(u.status, 'active') FROM organization_members om JOIN users u ON u.id = om.user_id WHERE om.organization_id = $1 AND om.user_id = $2 FOR UPDATE`, organizationID, request.NewOwnerID).Scan(&newOwnerRole, &newOwnerStatus); err != nil {
		if err == sql.ErrNoRows {
			writeError(c, http.StatusBadRequest, fmt.Errorf("new owner must already be an organization admin"))
		} else {
			writeError(c, http.StatusInternalServerError, err)
		}
		return
	}
	if newOwnerRole != "owner" && newOwnerRole != "admin" {
		writeError(c, http.StatusBadRequest, fmt.Errorf("new owner must already be an organization admin"))
		return
	}
	if newOwnerStatus != "active" {
		writeError(c, http.StatusBadRequest, fmt.Errorf("new owner is not active"))
		return
	}
	if _, err := transaction.ExecContext(c, `UPDATE organization_members SET role = 'owner' WHERE organization_id = $1 AND user_id = $2`, organizationID, request.NewOwnerID); err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	if currentOwner != request.NewOwnerID {
		if _, err := transaction.ExecContext(c, `UPDATE organization_members SET role = 'admin' WHERE organization_id = $1 AND user_id = $2 AND role = 'owner'`, organizationID, currentOwner); err != nil {
			writeError(c, http.StatusInternalServerError, err)
			return
		}
	}
	if err := transaction.Commit(); err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	a.writePlatformAudit(c, "platform.organization.ownership_transferred", "organization", &organizationID, gin.H{"newOwnerId": request.NewOwnerID})
	c.JSON(http.StatusOK, gin.H{"ok": true, "ownerId": request.NewOwnerID})
}

type platformOrganizationDeleteRequest struct {
	ConfirmName string `json:"confirmName"`
}

func (a *App) deletePlatformOrganization(c *gin.Context) {
	if !a.requirePlatformAdmin(c) {
		return
	}
	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		writeError(c, http.StatusBadRequest, fmt.Errorf("invalid organization id"))
		return
	}
	var name string
	if err := a.DB.QueryRowContext(c, `SELECT name FROM organizations WHERE id = $1`, id).Scan(&name); err != nil {
		writeError(c, http.StatusNotFound, fmt.Errorf("workspace not found"))
		return
	}
	var request platformOrganizationDeleteRequest
	if !decodeJSON(c, &request) {
		return
	}
	if strings.TrimSpace(request.ConfirmName) != name {
		writeError(c, http.StatusBadRequest, fmt.Errorf("type the workspace name to confirm deletion"))
		return
	}
	if _, err := a.DB.ExecContext(c, `DELETE FROM organizations WHERE id = $1`, id); err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	a.writePlatformAudit(c, "platform.organization.deleted", "organization", &id, nil)
	c.Status(http.StatusNoContent)
}

func (a *App) listPlatformEndpoints(c *gin.Context) {
	if !a.requirePlatformAdmin(c) {
		return
	}
	scope := strings.ToLower(strings.TrimSpace(c.Query("scope")))
	if scope != "" && scope != "global" && scope != "organization" && scope != "user" {
		writeError(c, http.StatusBadRequest, fmt.Errorf("scope must be global, organization, or user"))
		return
	}
	organizationID := strings.TrimSpace(c.Query("organizationId"))
	if organizationID != "" {
		if _, err := uuid.Parse(organizationID); err != nil {
			writeError(c, http.StatusBadRequest, fmt.Errorf("invalid organizationId"))
			return
		}
	}
	rows, err := a.DB.QueryContext(c, `SELECT id FROM endpoint_settings WHERE ($1 = '' OR scope_type = $1) AND (NULLIF($2, '') IS NULL OR (scope_type = 'organization' AND scope_id = NULLIF($2, '')::uuid)) ORDER BY created_at DESC`, scope, organizationID)
	if err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	defer rows.Close()
	endpoints := []any{}
	for rows.Next() {
		var id uuid.UUID
		if err := rows.Scan(&id); err != nil {
			writeError(c, http.StatusInternalServerError, err)
			return
		}
		item, err := a.getEndpoint(c, id)
		if err != nil {
			writeError(c, http.StatusInternalServerError, err)
			return
		}
		endpoints = append(endpoints, item)
	}
	c.JSON(http.StatusOK, gin.H{"endpoints": endpoints})
}

func (a *App) createPlatformEndpoint(c *gin.Context) {
	if !a.requirePlatformAdmin(c) {
		return
	}
	markPlatformCatalogRoute(c)
	if raw := strings.TrimSpace(c.GetHeader("X-Organization-ID")); raw != "" {
		if organizationID, err := uuid.Parse(raw); err == nil {
			c.Set(middleware.OrgIDKey, organizationID)
			c.Set(middleware.OrgRoleKey, "owner")
		}
	}
	a.createEndpoint(c)
	if c.Writer.Status() < http.StatusBadRequest {
		if value, exists := c.Get("justai.created_endpoint_id"); exists {
			if id, ok := value.(uuid.UUID); ok {
				a.writePlatformAudit(c, "platform.endpoint.created", "endpoint", &id, nil)
				return
			}
		}
		a.writePlatformAudit(c, "platform.endpoint.created", "endpoint", nil, nil)
	}
}

func (a *App) updatePlatformEndpoint(c *gin.Context) {
	if !a.requirePlatformAdmin(c) {
		return
	}
	markPlatformCatalogRoute(c)
	a.updateEndpoint(c)
	if c.Writer.Status() < http.StatusBadRequest {
		if id, err := uuid.Parse(c.Param("id")); err == nil {
			a.writePlatformAudit(c, "platform.endpoint.updated", "endpoint", &id, nil)
		}
	}
}

func (a *App) deletePlatformEndpoint(c *gin.Context) {
	if !a.requirePlatformAdmin(c) {
		return
	}
	markPlatformCatalogRoute(c)
	if id, err := uuid.Parse(c.Param("id")); err == nil {
		a.deleteEndpoint(c)
		if c.Writer.Status() < http.StatusBadRequest {
			a.writePlatformAudit(c, "platform.endpoint.deleted", "endpoint", &id, nil)
		}
		return
	}
	a.deleteEndpoint(c)
}

func (a *App) testPlatformEndpoint(c *gin.Context) {
	if !a.requirePlatformAdmin(c) {
		return
	}
	a.testEndpoint(c)
	if c.Writer.Status() < http.StatusBadRequest {
		if id, err := uuid.Parse(c.Param("id")); err == nil {
			a.writePlatformAudit(c, "platform.endpoint.tested", "endpoint", &id, nil)
		}
	}
}

func (a *App) listPlatformMCPServers(c *gin.Context) {
	if !a.requirePlatformAdmin(c) {
		return
	}
	scope := strings.ToLower(strings.TrimSpace(c.Query("scope")))
	if scope != "" && scope != "global" && scope != "organization" && scope != "user" {
		writeError(c, http.StatusBadRequest, fmt.Errorf("scope must be global, organization, or user"))
		return
	}
	organizationID := strings.TrimSpace(c.Query("organizationId"))
	if organizationID != "" {
		if _, err := uuid.Parse(organizationID); err != nil {
			writeError(c, http.StatusBadRequest, fmt.Errorf("invalid organizationId"))
			return
		}
	}
	rows, err := a.DB.QueryContext(c, `SELECT id, scope_type, scope_id, name, CASE WHEN EXISTS (SELECT 1 FROM mcp_server_icons msi WHERE msi.server_id = mcp_servers.id) THEN '/api/v1/mcp/servers/' || mcp_servers.id::text || '/icon' ELSE COALESCE(icon_url, '') END, endpoint_url, auth_type, encrypted_credential IS NOT NULL, enabled, allowed_tools, denied_tools, trusted_read_only, auto_discover, oauth_expires_at, last_tested_at, COALESCE(last_error, ''), COALESCE(protocol_version, ''), (SELECT COUNT(*) FROM mcp_server_tools mst WHERE mst.server_id = mcp_servers.id), created_at, updated_at FROM mcp_servers WHERE ($1 = '' OR scope_type = $1) AND (NULLIF($2, '') IS NULL OR (scope_type = 'organization' AND scope_id = NULLIF($2, '')::uuid)) ORDER BY created_at DESC`, scope, organizationID)
	if err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	defer rows.Close()
	servers := []any{}
	for rows.Next() {
		item, err := scanMCPServer(rows)
		if err != nil {
			writeError(c, http.StatusInternalServerError, err)
			return
		}
		servers = append(servers, item)
	}
	c.JSON(http.StatusOK, gin.H{"servers": servers})
}

func (a *App) createPlatformMCPServer(c *gin.Context) {
	if !a.requirePlatformAdmin(c) {
		return
	}
	markPlatformCatalogRoute(c)
	a.createMCPServer(c)
	if c.Writer.Status() < http.StatusBadRequest {
		if value, exists := c.Get("justai.created_mcp_server_id"); exists {
			if id, ok := value.(uuid.UUID); ok {
				a.writePlatformAudit(c, "platform.mcp.created", "mcp_server", &id, nil)
				return
			}
		}
		a.writePlatformAudit(c, "platform.mcp.created", "mcp_server", nil, nil)
	}
}

func (a *App) updatePlatformMCPServer(c *gin.Context) {
	if !a.requirePlatformAdmin(c) {
		return
	}
	markPlatformCatalogRoute(c)
	a.updateMCPServer(c)
	if c.Writer.Status() < http.StatusBadRequest {
		if id, err := uuid.Parse(c.Param("id")); err == nil {
			a.writePlatformAudit(c, "platform.mcp.updated", "mcp_server", &id, nil)
		}
	}
}

func (a *App) deletePlatformMCPServer(c *gin.Context) {
	if !a.requirePlatformAdmin(c) {
		return
	}
	markPlatformCatalogRoute(c)
	if id, err := uuid.Parse(c.Param("id")); err == nil {
		a.deleteMCPServer(c)
		if c.Writer.Status() < http.StatusBadRequest {
			a.writePlatformAudit(c, "platform.mcp.deleted", "mcp_server", &id, nil)
		}
		return
	}
	a.deleteMCPServer(c)
}

func (a *App) testPlatformMCPServer(c *gin.Context) {
	if !a.requirePlatformAdmin(c) {
		return
	}
	markPlatformCatalogRoute(c)
	a.testMCPServer(c)
	if c.Writer.Status() < http.StatusBadRequest {
		if id, err := uuid.Parse(c.Param("id")); err == nil {
			a.writePlatformAudit(c, "platform.mcp.tested", "mcp_server", &id, nil)
		}
	}
}

func (a *App) discoverPlatformMCPTools(c *gin.Context) {
	if !a.requirePlatformAdmin(c) {
		return
	}
	markPlatformCatalogRoute(c)
	a.listMCPTools(c)
	if c.Writer.Status() < http.StatusBadRequest {
		if id, err := uuid.Parse(c.Param("id")); err == nil {
			a.writePlatformAudit(c, "platform.mcp.tools_discovered", "mcp_server", &id, nil)
		}
	}
}

// listPlatformAuditOptions returns catalog values across all audit pages.
func (a *App) listPlatformAuditOptions(c *gin.Context) {
	if !a.requirePlatformAdmin(c) {
		return
	}
	rows, err := a.DB.QueryContext(c, `SELECT 'action' AS kind, action AS value FROM audit_events WHERE action <> '' GROUP BY action UNION ALL SELECT 'resourceType' AS kind, resource_type AS value FROM audit_events WHERE resource_type <> '' GROUP BY resource_type ORDER BY kind, value`)
	if err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	defer rows.Close()
	actions, resourceTypes := []string{}, []string{}
	for rows.Next() {
		var kind, value string
		if err := rows.Scan(&kind, &value); err != nil {
			writeError(c, http.StatusInternalServerError, err)
			return
		}
		if kind == "action" {
			actions = append(actions, value)
		} else {
			resourceTypes = append(resourceTypes, value)
		}
	}
	if err := rows.Err(); err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	c.JSON(http.StatusOK, gin.H{"actions": actions, "resourceTypes": resourceTypes})
}

func (a *App) listPlatformAudit(c *gin.Context) {
	if !a.requirePlatformAdmin(c) {
		return
	}
	page, pageSize, offset := pageValues(c)
	args := []any{}
	filters := []string{"TRUE"}
	add := func(expression string, value any) {
		args = append(args, value)
		filters = append(filters, fmt.Sprintf(expression, len(args)))
	}
	if value := strings.TrimSpace(c.Query("search")); value != "" {
		args = append(args, value)
		position := len(args)
		filters = append(filters, fmt.Sprintf("(action ILIKE '%%' || $%d || '%%' OR resource_type ILIKE '%%' || $%d || '%%' OR details::text ILIKE '%%' || $%d || '%%')", position, position, position))
	}
	if value := strings.TrimSpace(c.Query("action")); value != "" {
		add("action = $%d", value)
	}
	if value := strings.TrimSpace(c.Query("resourceType")); value != "" {
		add("resource_type = $%d", value)
	}
	if value := strings.TrimSpace(c.Query("actorId")); value != "" {
		id, err := uuid.Parse(value)
		if err != nil {
			writeError(c, http.StatusBadRequest, fmt.Errorf("invalid actorId"))
			return
		}
		add("user_id = $%d", id)
	}
	if value := strings.TrimSpace(c.Query("organizationId")); value != "" {
		id, err := uuid.Parse(value)
		if err != nil {
			writeError(c, http.StatusBadRequest, fmt.Errorf("invalid organizationId"))
			return
		}
		add("organization_id = $%d", id)
	}
	if value := strings.TrimSpace(c.Query("from")); value != "" {
		from, err := parseAnalyticsTime(value, false)
		if err != nil {
			writeError(c, http.StatusBadRequest, fmt.Errorf("invalid from date"))
			return
		}
		add("created_at >= $%d", from)
	}
	if value := strings.TrimSpace(c.Query("to")); value != "" {
		to, err := parseAnalyticsTime(value, true)
		if err != nil {
			writeError(c, http.StatusBadRequest, fmt.Errorf("invalid to date"))
			return
		}
		add("created_at < $%d", to)
	}
	args = append(args, pageSize, offset)
	query := `SELECT id, user_id, organization_id, action, resource_type, resource_id, details, created_at, request_id, outcome, ip_address::text, user_agent, COUNT(*) OVER() FROM audit_events WHERE ` + strings.Join(filters, " AND ") + fmt.Sprintf(" ORDER BY created_at DESC LIMIT $%d OFFSET $%d", len(args)-1, len(args))
	rows, err := a.DB.QueryContext(c, query, args...)
	if err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	defer rows.Close()
	events := []gin.H{}
	total := 0
	for rows.Next() {
		var id int64
		var userID, orgID, resourceID uuid.NullUUID
		var action, resourceType string
		var details []byte
		var createdAt time.Time
		var requestID, outcome, ipAddress, userAgent sql.NullString
		if err := rows.Scan(&id, &userID, &orgID, &action, &resourceType, &resourceID, &details, &createdAt, &requestID, &outcome, &ipAddress, &userAgent, &total); err != nil {
			writeError(c, http.StatusInternalServerError, err)
			return
		}
		events = append(events, gin.H{"id": id, "userId": nullableAdminUUID(userID), "organizationId": nullableAdminUUID(orgID), "action": action, "resourceType": resourceType, "resourceId": nullableAdminUUID(resourceID), "details": json.RawMessage(details), "createdAt": createdAt, "requestId": nullableStringValue(requestID), "outcome": nullableStringValue(outcome), "ipAddress": nullableStringValue(ipAddress), "userAgent": nullableStringValue(userAgent)})
	}
	if err := rows.Err(); err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	c.JSON(http.StatusOK, gin.H{"events": events, "page": page, "pageSize": pageSize, "total": total})
}

func (a *App) readPlatformHealth(c *gin.Context) (platformHealthSnapshot, error) {
	databaseOK := a.DB != nil && a.DB.PingContext(c) == nil
	workerDetails := a.workerHealthAdminViews()
	if databaseOK {
		if persisted, heartbeatErr := a.workerHealthAdminViewsFromDB(c); heartbeatErr == nil && len(persisted) > 0 {
			workerDetails = persisted
		} else if heartbeatErr != nil {
			slog.Debug("platform worker heartbeat read failed", "error", heartbeatErr)
		}
	}
	workerHealthy := func(name string) bool {
		for _, worker := range workerDetails {
			if worker.WorkerName == name || worker.Name == name {
				return worker.Healthy
			}
		}
		return false
	}
	var recentFailures, endpointTotal, endpointEnabled, mcpTotal, mcpEnabled, mcpFailures int
	var agentTotal, agentEnabled, activeRuns, pendingApprovals int
	if databaseOK {
		if err := a.DB.QueryRowContext(c, `SELECT COUNT(*) FROM api_request_logs WHERE status_code >= 500 AND created_at >= now() - interval '1 hour'`).Scan(&recentFailures); err != nil {
			return platformHealthSnapshot{}, err
		}
		if err := a.DB.QueryRowContext(c, `SELECT COUNT(*), COUNT(*) FILTER (WHERE enabled = TRUE) FROM endpoint_settings`).Scan(&endpointTotal, &endpointEnabled); err != nil {
			return platformHealthSnapshot{}, err
		}
		if err := a.DB.QueryRowContext(c, `SELECT COUNT(*), COUNT(*) FILTER (WHERE enabled = TRUE), COUNT(*) FILTER (WHERE last_error IS NOT NULL AND last_error <> '' AND last_tested_at >= now() - interval '1 hour') FROM mcp_servers`).Scan(&mcpTotal, &mcpEnabled, &mcpFailures); err != nil {
			return platformHealthSnapshot{}, err
		}
		if err := a.DB.QueryRowContext(c, `SELECT COUNT(*), COUNT(*) FILTER (WHERE agent_kind = 'native' OR connection_id IS NOT NULL) FROM saved_assistants WHERE deleted_at IS NULL`).Scan(&agentTotal, &agentEnabled); err != nil {
			return platformHealthSnapshot{}, err
		}
		if err := a.DB.QueryRowContext(c, `SELECT COUNT(*) FROM agent_runs WHERE status IN ('queued', 'running', 'waiting_approval')`).Scan(&activeRuns); err != nil {
			return platformHealthSnapshot{}, err
		}
		if err := a.DB.QueryRowContext(c, `SELECT COUNT(*) FROM agent_run_approvals WHERE status = 'pending' AND expires_at > now()`).Scan(&pendingApprovals); err != nil {
			return platformHealthSnapshot{}, err
		}
	}
	return platformHealthSnapshot{
		Database:  platformDatabaseHealth{OK: databaseOK},
		Workers:   platformWorkerHealth{RAG: workerHealthy("rag"), Transcription: workerHealthy("transcription"), Agents: workerHealthy("agent"), Details: workerDetails},
		Providers: platformProviderHealth{OK: databaseOK && endpointEnabled > 0 && recentFailures == 0, Total: endpointTotal, Enabled: endpointEnabled, RecentFailures: recentFailures},
		MCP:       platformMCPHealth{OK: databaseOK && (mcpEnabled == 0 || mcpFailures == 0), Total: mcpTotal, Enabled: mcpEnabled, Failures: mcpFailures},
		Agents:    platformAgentHealth{OK: databaseOK && workerHealthy("agent"), Total: agentTotal, Enabled: agentEnabled, ActiveRuns: activeRuns, PendingApprovals: pendingApprovals},
		CheckedAt: time.Now().UTC(),
	}, nil
}

func (a *App) getPlatformHealth(c *gin.Context) {
	if !a.requirePlatformAdmin(c) {
		return
	}
	health, err := a.readPlatformHealth(c)
	if err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	c.JSON(http.StatusOK, health)
}

func (a *App) readRecentPlatformActivity(c *gin.Context) ([]platformActivityItem, error) {
	rows, err := a.DB.QueryContext(c, `SELECT id, action, resource_type, created_at FROM audit_events ORDER BY created_at DESC LIMIT 6`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	activity := []platformActivityItem{}
	for rows.Next() {
		var item platformActivityItem
		if err := rows.Scan(&item.ID, &item.Action, &item.ResourceType, &item.CreatedAt); err != nil {
			return nil, err
		}
		activity = append(activity, item)
	}
	return activity, rows.Err()
}

func platformAttentionItems(counts map[string]int, settings platformSettings, health platformHealthSnapshot, workers transcriptionWorkerAnalytics) []platformAttentionItem {
	items := []platformAttentionItem{}
	add := func(id, severity, title, description, tab string, metric any) {
		items = append(items, platformAttentionItem{ID: id, Severity: severity, Title: title, Description: description, Tab: tab, Metric: metric})
	}
	if !health.Database.OK {
		add("database-unavailable", "critical", "Database unavailable", "The platform cannot confirm database connectivity.", "health", nil)
	}
	if !health.Workers.RAG {
		add("rag-worker-offline", "warning", "RAG worker is offline", "Knowledge indexing and retrieval jobs may be delayed.", "health", nil)
	}
	if !health.Workers.Transcription {
		add("transcription-worker-offline", "warning", "Transcription worker is offline", "Live and video transcription processing may be unavailable.", "health", nil)
	}
	if !health.Workers.Agents {
		add("agent-worker-offline", "warning", "Agent worker is offline", "Scheduled workflows and queued agent runs may be delayed.", "health", nil)
	}
	if workers.Queued > 0 && workers.Active >= workers.Capacity {
		add("transcription-capacity-saturated", "warning", "Transcription capacity is saturated", "All video worker slots are occupied; new videos are waiting in the queue.", "analytics", workers.Queued)
	}
	if health.Providers.Enabled == 0 {
		add("no-enabled-endpoints", "critical", "No enabled model endpoints", "New AI requests have no enabled provider available for routing.", "endpoints", counts["endpoints"])
	}
	if health.Providers.RecentFailures > 0 {
		add("provider-failures", "warning", "Provider failures detected", "One or more model requests failed in the last hour.", "health", health.Providers.RecentFailures)
	}
	if health.MCP.Failures > 0 {
		add("mcp-failures", "warning", "MCP failures detected", "One or more configured MCP servers reported a recent error.", "mcp", health.MCP.Failures)
	}
	if counts["recentErrors"] > 0 {
		add("recent-api-errors", "warning", "Recent API errors", "Requests returned errors during the last 24 hours.", "analytics", counts["recentErrors"])
	}
	if !settings.AIEnabled {
		add("ai-disabled", "info", "AI chat is disabled", "Model requests are currently blocked by platform controls.", "controls", nil)
	}
	if !settings.LoginEnabled {
		add("login-disabled", "info", "Login is disabled", "Existing sessions may continue, but new sign-ins are blocked.", "controls", nil)
	}
	return items
}

func (a *App) writePlatformAudit(c *gin.Context, action, resourceType string, resourceID *uuid.UUID, details any) {
	a.writePlatformAuditOutcome(c, action, resourceType, resourceID, details, "success")
}

// writePlatformAuditOutcome keeps privileged mutations correlated with the
// request log while retaining a small, structured payload that is safe to
// display in the admin console. Audit failures are surfaced in server logs;
// callers should not turn a completed mutation into a misleading 500 response.
func (a *App) writePlatformAuditOutcome(c *gin.Context, action, resourceType string, resourceID *uuid.UUID, details any, outcome string) {
	principal, ok := middleware.GetPrincipal(c)
	if !ok || a.DB == nil {
		return
	}
	var organizationID any
	if id, exists := middleware.GetOrganizationID(c); exists && id != uuid.Nil {
		organizationID = id
	}
	requestID := middleware.GetRequestID(c)
	ipAddress := strings.TrimSpace(c.ClientIP())
	userAgent := c.GetHeader("User-Agent")
	if len(userAgent) > 512 {
		userAgent = userAgent[:512]
	}
	var insertErr error
	if requestID != "" {
		// The request-id middleware runs before every production route, so normal
		// writes use the indexed diagnostic columns added by migration 051.
		var ipValue any
		if ipAddress != "" {
			ipValue = ipAddress
		}
		_, insertErr = a.DB.ExecContext(c, `INSERT INTO audit_events (user_id, organization_id, action, resource_type, resource_id, request_id, outcome, ip_address, user_agent, details) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`, principal.UserID, organizationID, action, resourceType, resourceID, requestID, outcome, ipValue, userAgent, jsonRaw(details))
	} else {
		// Keep the original insert shape compatible with direct unit-test
		// handlers and rolling migrations that have not installed the additive
		// columns yet. Preserve context in a reserved metadata object there.
		insertDetails := details
		if ipAddress != "" || userAgent != "" || outcome != "success" {
			insertDetails = gin.H{
				"details": details,
				"_meta": gin.H{
					"requestId": requestID,
					"outcome":   outcome,
					"ipAddress": ipAddress,
					"userAgent": userAgent,
				},
			}
		}
		_, insertErr = a.DB.ExecContext(c, `INSERT INTO audit_events (user_id, organization_id, action, resource_type, resource_id, details) VALUES ($1, $2, $3, $4, $5, $6)`, principal.UserID, organizationID, action, resourceType, resourceID, jsonRaw(insertDetails))
	}
	if insertErr != nil {
		slog.Warn("platform_audit_write_failed", "requestId", requestID, "action", action, "resourceType", resourceType, "error", insertErr)
	}
}

func nullTimeValue(value sql.NullTime) any {
	if value.Valid {
		return value.Time
	}
	return nil
}

func nullableAdminUUID(value uuid.NullUUID) any {
	if value.Valid {
		return value.UUID
	}
	return nil
}

func nullableStringValue(value sql.NullString) any {
	if value.Valid {
		return value.String
	}
	return nil
}

func valueOrEmpty(value *string) string {
	if value == nil {
		return ""
	}
	return strings.TrimSpace(*value)
}
