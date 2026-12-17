package server

import (
	"context"
	"database/sql"
	"encoding/json"
	"fmt"
	"strings"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"github.com/lib/pq"
	"justai-backend/middleware"
	"justai-backend/models"
)

// viewerVoiceScopes lists the libraries a viewer may read for a session, the
// session's own library first. Name matches prefer earlier libraries.
func (a *App) viewerVoiceScopes(ctx context.Context, sid uuid.UUID) (uuid.UUID, []string, error) {
	var org uuid.UUID
	if err := a.DB.QueryRowContext(ctx, `SELECT organization_id FROM transcription_sessions WHERE id=$1`, sid).Scan(&org); err != nil {
		return org, nil, err
	}
	p, err := a.voicePolicy(ctx, org, sid)
	if err != nil {
		return org, nil, err
	}
	var scopes []string
	for _, s := range []string{p.Options.Scope, "bundestag", "workspace", "personal"} {
		if s != "" && p.allows(s) && !containsString(scopes, s) {
			scopes = append(scopes, s)
		}
	}
	return org, scopes, nil
}

// addSpeakerProfiles resolves every speaker to a library profile the viewer
// can see: the confirmed link if it is visible, otherwise a profile whose name
// or alias equals the speaker name without a trailing "(Party)" or "(Role)".
func (a *App) addSpeakerProfiles(ctx context.Context, snapshot map[string]any, sid, viewer uuid.UUID) {
	speakers, _ := snapshot["speakers"].([]models.TranscriptionSpeaker)
	if len(speakers) == 0 {
		return
	}
	org, scopes, err := a.viewerVoiceScopes(ctx, sid)
	if err != nil || len(scopes) == 0 {
		return
	}
	rows, err := a.DB.QueryContext(ctx, `WITH visible AS (
 SELECT p.id,p.scope,p.name,p.details FROM speaker_profiles p
 WHERE p.organization_id IS NOT DISTINCT FROM (CASE WHEN p.scope='bundestag' THEN NULL ELSE $2::uuid END) AND p.scope=ANY($4) AND (p.scope<>'personal' OR p.owner_id=$3) AND NOT p.demo
), names AS (
 SELECT id,scope,lower(btrim(name)) AS key,0 AS alias FROM visible
 UNION ALL
 SELECT v.id,v.scope,lower(btrim(a)),1 FROM visible v, regexp_split_to_table(COALESCE(v.details->>'aliases',''),'[,;]') a WHERE btrim(a)<>''
), speakers AS (
 SELECT s.id,s.profile_id,lower(btrim(regexp_replace(s.display_name,'\s*\([^()]*\)\s*$',''))) AS key
 FROM transcription_speakers s WHERE s.session_id=$1
)
SELECT s.id,COALESCE(c.id,m.id),COALESCE(c.scope,m.scope),c.id IS NOT NULL
FROM speakers s
LEFT JOIN visible c ON c.id=s.profile_id
LEFT JOIN LATERAL (SELECT n.id,n.scope FROM names n WHERE s.key<>'' AND n.key=s.key
 ORDER BY array_position($4,n.scope),n.alias LIMIT 1) m ON c.id IS NULL
WHERE c.id IS NOT NULL OR m.id IS NOT NULL`, sid, org, viewer, pq.Array(scopes))
	if err != nil {
		return
	}
	defer rows.Close()
	found := map[uuid.UUID]*models.SpeakerProfileRef{}
	for rows.Next() {
		var id uuid.UUID
		ref := &models.SpeakerProfileRef{}
		if rows.Scan(&id, &ref.ID, &ref.Scope, &ref.Confirmed) != nil {
			return
		}
		found[id] = ref
	}
	if rows.Err() != nil {
		return
	}
	for i := range speakers {
		speakers[i].Profile = found[speakers[i].ID]
	}
}

// linkSpeakerProfile confirms which library profile a transcript speaker is,
// creating the profile when asked; DELETE removes the confirmation.
func (a *App) linkSpeakerProfile(c *gin.Context) {
	principal, _ := middleware.GetPrincipal(c)
	org, _ := middleware.GetOrganizationID(c)
	sid, err := uuid.Parse(c.Param("id"))
	speaker, err2 := uuid.Parse(c.Param("speakerId"))
	if err != nil || err2 != nil {
		c.Status(400)
		return
	}
	if err := a.authorizeTranscriptionAccess(c, sid, principal.UserID, accessEdit); err != nil {
		writeError(c, 404, err)
		return
	}
	var req struct {
		ProfileID uuid.UUID      `json:"profileId"`
		Scope     string         `json:"scope"`
		Name      string         `json:"name"`
		Details   speakerDetails `json:"details"`
	}
	// Read the policy before taking a connection for the transaction.
	var p voicePolicy
	if c.Request.Method != "DELETE" {
		if !decodeJSON(c, &req) {
			return
		}
		if p, err = a.voicePolicy(c, org, uuid.Nil); err != nil {
			writeError(c, 500, err)
			return
		}
		if !p.allows(req.Scope) {
			c.Status(403)
			return
		}
	}
	tx, err := a.DB.BeginTx(c, nil)
	if err != nil {
		writeError(c, 500, err)
		return
	}
	defer tx.Rollback()
	var current sql.NullString
	if err = tx.QueryRowContext(c, `SELECT profile_id FROM transcription_speakers WHERE id=$1 AND session_id=$2 FOR UPDATE`, speaker, sid).Scan(&current); err != nil {
		c.Status(404)
		return
	}
	if c.Request.Method == "DELETE" {
		if _, err = tx.ExecContext(c, `UPDATE transcription_speakers SET profile_id=NULL WHERE id=$1`, speaker); err == nil && current.Valid {
			_, err = tx.ExecContext(c, `DELETE FROM speaker_profile_links l WHERE l.profile_id=$1 AND l.session_id=$2
 AND NOT EXISTS(SELECT 1 FROM transcription_speakers s WHERE s.session_id=$2 AND s.profile_id=$1)`, current.String, sid)
		}
		if err == nil {
			err = tx.Commit()
		}
		if err != nil {
			writeError(c, 500, err)
			return
		}
		c.Status(204)
		return
	}
	profile := req.ProfileID
	if profile == uuid.Nil {
		req.Name = strings.TrimSpace(req.Name)
		details, _ := json.Marshal(req.Details)
		if req.Name == "" || len(req.Name) > 256 || req.Details.Photo != "" || len(details) > 20000 {
			writeError(c, 400, fmt.Errorf("invalid profile"))
			return
		}
		if (req.Scope == "bundestag" && !principal.PlatformAdmin) || (req.Scope != "personal" && !canManageVoices(c, p)) {
			c.Status(403)
			return
		}
		if _, err = tx.ExecContext(c, `INSERT INTO speaker_profiles(organization_id,owner_id,scope,name,details) VALUES($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING`, libraryOrg(req.Scope, org), principal.UserID, req.Scope, req.Name, string(details)); err != nil {
			writeError(c, 500, err)
			return
		}
		err = tx.QueryRowContext(c, `SELECT id FROM speaker_profiles WHERE organization_id IS NOT DISTINCT FROM (CASE WHEN scope='bundestag' THEN NULL ELSE $1::uuid END) AND scope=$2 AND (scope<>'personal' OR owner_id=$3) AND lower(name)=lower($4) AND NOT demo`, org, req.Scope, principal.UserID, req.Name).Scan(&profile)
	} else {
		err = tx.QueryRowContext(c, `SELECT id FROM speaker_profiles WHERE id=$1 AND organization_id IS NOT DISTINCT FROM (CASE WHEN scope='bundestag' THEN NULL ELSE $2::uuid END) AND scope=$3 AND (scope<>'personal' OR owner_id=$4) AND NOT demo`, profile, org, req.Scope, principal.UserID).Scan(&profile)
	}
	if err != nil {
		c.Status(404)
		return
	}
	if _, err = tx.ExecContext(c, `UPDATE transcription_speakers SET profile_id=$1 WHERE id=$2`, profile, speaker); err == nil {
		_, err = tx.ExecContext(c, `INSERT INTO speaker_profile_links VALUES($1,$2) ON CONFLICT DO NOTHING`, profile, sid)
	}
	if err == nil && current.Valid && current.String != profile.String() {
		_, err = tx.ExecContext(c, `DELETE FROM speaker_profile_links l WHERE l.profile_id=$1 AND l.session_id=$2
 AND NOT EXISTS(SELECT 1 FROM transcription_speakers s WHERE s.session_id=$2 AND s.profile_id=$1)`, current.String, sid)
	}
	if err == nil {
		err = tx.Commit()
	}
	if err != nil {
		writeError(c, 500, err)
		return
	}
	c.JSON(200, models.SpeakerProfileRef{ID: profile, Scope: req.Scope, Confirmed: true})
}
