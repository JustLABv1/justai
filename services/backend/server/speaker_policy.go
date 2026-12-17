package server

import (
	"context"
	"encoding/json"
	"fmt"
	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"justai-backend/middleware"
)

type voiceSettings struct {
	Enabled     bool    `json:"enabled"`
	Recognition bool    `json:"recognition"`
	Storage     bool    `json:"storage"`
	Minimum     int     `json:"minimum"`
	Suggest     float64 `json:"suggest"`
	Automatic   float64 `json:"automatic"`
	Days        int     `json:"days"`
}
type voiceWorkspace struct {
	Personal      bool `json:"personal"`
	Shared        bool `json:"shared"`
	Recognition   bool `json:"recognition"`
	MembersManage bool `json:"membersManage"`
}
type voiceOptions struct {
	Scope     string `json:"scope"`
	Recognize bool   `json:"recognize"`
	Save      bool   `json:"save"`
	Auto      bool   `json:"auto"`
	Review    bool   `json:"review"`
}
type voicePolicy struct {
	Platform  voiceSettings  `json:"platform"`
	Workspace voiceWorkspace `json:"workspace"`
	Options   voiceOptions   `json:"-"`
	Manage    bool           `json:"manage"`
	// Only platform admins add people to the platform-wide Bundestag library.
	PlatformAdmin bool `json:"platformAdmin"`
}

func defaultVoicePolicy() voicePolicy {
	return voicePolicy{Platform: voiceSettings{Recognition: true, Storage: true, Minimum: 8, Suggest: .7, Automatic: .9, Days: 365}, Workspace: voiceWorkspace{Personal: true, Recognition: true}}
}
func (p voicePolicy) allows(scope string) bool {
	return p.Platform.Enabled && ((scope == "personal" && p.Workspace.Personal) || ((scope == "workspace" || scope == "bundestag") && p.Workspace.Shared))
}
func (p voicePolicy) effective(o voiceOptions) voiceOptions {
	if !p.allows(o.Scope) {
		return voiceOptions{}
	}
	o.Recognize = o.Recognize && p.Platform.Recognition && p.Workspace.Recognition
	o.Auto = o.Auto && o.Recognize
	o.Review = o.Review && o.Recognize
	o.Save = o.Save && p.Platform.Storage
	return o
}
func (a *App) voicePolicy(ctx context.Context, org, sid uuid.UUID) (voicePolicy, error) {
	p := defaultVoicePolicy()
	var global, local, opts []byte
	err := a.DB.QueryRowContext(ctx, `SELECT g.settings, o.speaker_policy, COALESCE(t.voice_options,'{}')
 FROM speaker_library_settings g CROSS JOIN organizations o
 LEFT JOIN transcription_sessions t ON t.organization_id=o.id AND t.id=$2
 WHERE o.id=$1 OR ($1='00000000-0000-0000-0000-000000000000' AND t.id=$2)`, org, sid).Scan(&global, &local, &opts)
	if err != nil {
		return voicePolicy{}, err
	}
	for _, v := range []struct {
		data []byte
		dest any
	}{{global, &p.Platform}, {local, &p.Workspace}, {opts, &p.Options}} {
		if err = json.Unmarshal(v.data, v.dest); err != nil {
			return voicePolicy{}, err
		}
	}
	p.Options = p.effective(p.Options)
	return p, nil
}
func (a *App) sessionVoicePolicy(ctx context.Context, sid uuid.UUID) voicePolicy {
	p, _ := a.voicePolicy(ctx, uuid.Nil, sid)
	return p
}
func (a *App) platformVoiceSettings(c *gin.Context) {
	if !a.requirePlatformAdmin(c) {
		return
	}
	s := defaultVoicePolicy().Platform
	if c.Request.Method == "PUT" {
		if !decodeJSON(c, &s) {
			return
		}
		if s.Minimum < 1 || s.Minimum > 600 || s.Days < 1 || s.Days > 3650 || s.Suggest < .01 || s.Automatic > 1 || s.Automatic < s.Suggest {
			writeError(c, 400, fmt.Errorf("invalid duration, retention or similarity thresholds"))
			return
		}
		data, _ := json.Marshal(s)
		if _, err := a.DB.ExecContext(c, "UPDATE speaker_library_settings SET settings=$1", string(data)); err != nil {
			writeError(c, 500, err)
			return
		}
	} else {
		var raw []byte
		if err := a.DB.QueryRowContext(c, "SELECT settings FROM speaker_library_settings").Scan(&raw); err != nil {
			writeError(c, 500, err)
			return
		}
		if err := json.Unmarshal(raw, &s); err != nil {
			writeError(c, 500, err)
			return
		}
	}
	c.JSON(200, s)
}
func (a *App) workspaceVoiceSettings(c *gin.Context) {
	org, _ := middleware.GetOrganizationID(c)
	if c.Request.Method == "PUT" {
		var settings voiceWorkspace
		if !decodeJSON(c, &settings) {
			return
		}
		data, _ := json.Marshal(settings)
		if _, err := a.DB.ExecContext(c, "UPDATE organizations SET speaker_policy=$1 WHERE id=$2", string(data), org); err != nil {
			writeError(c, 500, err)
			return
		}
	}
	p, err := a.voicePolicy(c, org, uuid.Nil)
	if err != nil {
		writeError(c, 500, err)
		return
	}
	p.Manage = canManageVoices(c, p)
	principal, _ := middleware.GetPrincipal(c)
	p.PlatformAdmin = principal.PlatformAdmin
	c.JSON(200, p)
}
func canManageVoices(c *gin.Context, p voicePolicy) bool {
	role := middleware.GetOrganizationRole(c)
	return p.Workspace.MembersManage || role == "admin" || role == "owner"
}
func (m *TranscriptionManager) expireVoices(ctx context.Context) {
	_, _ = m.DB.ExecContext(ctx, `DELETE FROM transcription_voiceprints v USING speaker_library_settings g WHERE v.created_at <= now() - COALESCE((g.settings->>'days')::int,365)*interval '1 day'`)
}
func (o voiceOptions) active() bool { return o.Save || o.Recognize }

// Validate explicit recording choices before opening the session transaction.
func (a *App) validateVoiceOptions(c *gin.Context, org, endpointID uuid.UUID, o voiceOptions) ([]byte, bool) {
	if !o.active() {
		return nil, true
	}
	p, err := a.voicePolicy(c, org, uuid.Nil)
	if err != nil {
		writeError(c, 500, err)
		return nil, false
	}
	if endpointID == uuid.Nil || p.effective(o) != o || (o.Save && o.Scope != "personal" && !canManageVoices(c, p)) {
		writeError(c, 403, fmt.Errorf("speaker library options are not allowed"))
		return nil, false
	}
	endpoint, err := a.getEndpoint(c, endpointID)
	if err != nil || endpoint.ProviderType != "pyannote" {
		writeError(c, 400, fmt.Errorf("speaker library requires Pyannote"))
		return nil, false
	}
	data, _ := json.Marshal(o)
	return data, true
}
