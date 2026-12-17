package server

import (
	"bytes"
	"context"
	"database/sql"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"image/jpeg"
	"justai-backend/middleware"
	"net/http"
	"strconv"
	"strings"
)

type speakerDetails struct {
	First        string `json:"first"`
	Last         string `json:"last"`
	Organization string `json:"organization"`
	Role         string `json:"role"`
	Aliases      string `json:"aliases"`
	Tags         string `json:"tags"`
	Notes        string `json:"notes"`
	Photo        string `json:"photo"`
}
type profileRequest struct {
	Name        string         `json:"name"`
	Details     speakerDetails `json:"details"`
	Target      uuid.UUID      `json:"target"`
	Destination string         `json:"destination"`
}

type voiceAccess struct {
	org, user uuid.UUID
	scope     string
	policy    voicePolicy
	manage    bool
}

func (a *App) voiceAccess(c *gin.Context) (voiceAccess, bool) {
	principal, _ := middleware.GetPrincipal(c)
	org, _ := middleware.GetOrganizationID(c)
	p, err := a.voicePolicy(c, org, uuid.Nil)
	if err != nil {
		writeError(c, 500, err)
		return voiceAccess{}, false
	}
	scope := c.Query("scope")
	manage := scope == "personal" || canManageVoices(c, p)
	if scope == "bundestag" {
		// The Bundestag library is shared by every workspace of the platform.
		manage = principal.PlatformAdmin
	}
	v := voiceAccess{org, principal.UserID, scope, p, manage}
	if !p.allows(scope) || (c.Request.Method != "GET" && !v.manage) {
		c.Status(403)
		return v, false
	}
	return v, true
}

func (a *App) voiceDirectory(c *gin.Context) {
	v, ok := a.voiceAccess(c)
	if !ok {
		return
	}
	if c.Request.Method == "DELETE" {
		id, err := uuid.Parse(c.Param("sample"))
		if err != nil {
			c.Status(400)
			return
		}
		result, err := a.DB.ExecContext(c, `DELETE FROM transcription_voiceprints WHERE speaker_id=$1 AND (organization_id=$2 OR organization_id IS NULL) AND scope=$3 AND (owner_id=$4 OR (scope<>'personal' AND profile_id IS NOT NULL))`, id, v.org, v.scope, v.user)
		if err != nil {
			writeError(c, 500, err)
			return
		}
		if n, _ := result.RowsAffected(); n == 0 {
			c.Status(404)
			return
		}
		c.Status(204)
		return
	}
	limit, _ := strconv.Atoi(c.DefaultQuery("limit", "48"))
	offset, _ := strconv.Atoi(c.Query("offset"))
	if limit < 1 || limit > 200 || offset < 0 {
		c.Status(400)
		return
	}
	search := strings.NewReplacer(`\`, `\\`, "%", `\%`, "_", `\_`).Replace(strings.TrimSpace(c.Query("q")))
	// Profiles with playable samples come first so every page splits cleanly
	// into the two sections. Transcript links stay counts here; titles load
	// per profile, and only for the caller's own transcripts.
	var profiles json.RawMessage
	var total, withAudio int
	err := a.DB.QueryRowContext(c, `WITH base AS (
 SELECT p.id,p.name,p.details,p.demo,p.created_at,
  COALESCE((SELECT json_agg(x.speaker_id ORDER BY x.created_at DESC) FROM (SELECT v.speaker_id,v.created_at FROM transcription_voiceprints v
   WHERE v.profile_id=p.id AND v.audio IS NOT NULL AND v.scope=$3 AND (v.owner_id=$2 OR v.scope<>'personal') AND (v.organization_id=$1 OR v.organization_id IS NULL) ORDER BY v.created_at DESC LIMIT 12) x),'[]') AS clips,
  (SELECT count(*) FROM speaker_profile_links l JOIN transcription_sessions t ON t.id=l.session_id WHERE l.profile_id=p.id AND t.user_id=$2 AND t.organization_id=$1) AS links
 FROM speaker_profiles p
 WHERE p.organization_id IS NOT DISTINCT FROM (CASE WHEN p.scope='bundestag' THEN NULL ELSE $1::uuid END) AND (p.owner_id=$2 OR p.scope<>'personal') AND p.scope=$3
  AND ($4='' OR (p.name||' '||COALESCE((SELECT string_agg(e.value,' ') FROM jsonb_each_text(p.details-'photo') e),'')) ILIKE '%'||$4||'%' ESCAPE '\')
), page AS (
 SELECT *,row_number() OVER () AS n FROM (SELECT * FROM base
  ORDER BY clips::text<>'[]' DESC, CASE WHEN $5 THEN created_at END DESC, lower(name), id LIMIT $6 OFFSET $7) ordered
)
SELECT COALESCE((SELECT json_agg(json_build_object('id',id,'name',name,'details',details,'demo',demo,'created',created_at,'clips',clips,'links',links) ORDER BY n) FROM page),'[]'),
 (SELECT count(*) FROM base),(SELECT count(*) FROM base WHERE clips::text<>'[]')`,
		v.org, v.user, v.scope, search, c.Query("sort") == "newest", limit, offset).Scan(&profiles, &total, &withAudio)
	if err != nil {
		writeError(c, 500, err)
		return
	}
	pending := json.RawMessage("[]")
	if offset == 0 && search == "" {
		if err = a.DB.QueryRowContext(c, `SELECT COALESCE(json_agg(json_build_object('id',x.speaker_id,'profileId',NULL,'date',x.created_at,'audio',x.audio,'recognized',x.recognized,'quality',x.quality,'seconds',x.seconds,'source',x.source) ORDER BY x.created_at DESC),'[]')
 FROM (SELECT v.speaker_id,v.created_at,v.audio IS NOT NULL AS audio,v.ciphertext IS NOT NULL AS recognized,v.quality,v.seconds,CASE WHEN t.user_id=$2 THEN t.title ELSE '' END AS source
  FROM transcription_voiceprints v LEFT JOIN transcription_speakers s ON s.id=v.source_id LEFT JOIN transcription_sessions t ON t.id=s.session_id
  WHERE v.organization_id=$1 AND v.owner_id=$2 AND v.profile_id IS NULL AND v.scope=$3 ORDER BY v.created_at DESC LIMIT 100) x`, v.org, v.user, v.scope).Scan(&pending); err != nil {
			writeError(c, 500, err)
			return
		}
	}
	c.JSON(200, gin.H{"profiles": profiles, "total": total, "withAudio": withAudio, "pending": pending, "manage": v.manage})
}

// voiceProfile returns what the profile dialog shows: samples and the
// caller's own linked transcripts. Never another user's transcript title.
func (a *App) voiceProfile(c *gin.Context) {
	v, ok := a.voiceAccess(c)
	if !ok {
		return
	}
	id, err := uuid.Parse(c.Param("profile"))
	if err != nil {
		c.Status(400)
		return
	}
	var profile, links, samples json.RawMessage
	err = a.DB.QueryRowContext(c, `SELECT json_build_object('id',p.id,'name',p.name,'details',p.details,'demo',p.demo,'created',p.created_at,
  'clips',COALESCE((SELECT json_agg(x.speaker_id ORDER BY x.created_at DESC) FROM (SELECT v.speaker_id,v.created_at FROM transcription_voiceprints v
   WHERE v.profile_id=p.id AND v.audio IS NOT NULL AND v.scope=$3 AND (v.owner_id=$2 OR v.scope<>'personal') AND (v.organization_id=$1 OR v.organization_id IS NULL) ORDER BY v.created_at DESC LIMIT 12) x),'[]'),
  'links',(SELECT count(*) FROM speaker_profile_links l JOIN transcription_sessions t ON t.id=l.session_id WHERE l.profile_id=p.id AND t.user_id=$2 AND t.organization_id=$1)),
 COALESCE((SELECT json_agg(json_build_object('id',t.id,'title',t.title,'video',EXISTS(SELECT 1 FROM transcription_video_uploads u WHERE u.session_id=t.id)) ORDER BY t.created_at DESC)
  FROM speaker_profile_links l JOIN transcription_sessions t ON t.id=l.session_id WHERE l.profile_id=p.id AND t.user_id=$2 AND t.organization_id=$1),'[]'),
 COALESCE((SELECT json_agg(json_build_object('id',v.speaker_id,'profileId',v.profile_id,'date',v.created_at,'audio',v.audio IS NOT NULL,'recognized',v.ciphertext IS NOT NULL,'quality',v.quality,'seconds',v.seconds,'source',CASE WHEN t.user_id=$2 THEN t.title ELSE '' END) ORDER BY v.created_at DESC)
  FROM transcription_voiceprints v LEFT JOIN transcription_speakers s ON s.id=v.source_id LEFT JOIN transcription_sessions t ON t.id=s.session_id
  WHERE v.profile_id=p.id AND v.scope=$3 AND (v.owner_id=$2 OR v.scope<>'personal') AND (v.organization_id=$1 OR v.organization_id IS NULL)),'[]')
 FROM speaker_profiles p WHERE p.id=$4 AND p.organization_id IS NOT DISTINCT FROM (CASE WHEN p.scope='bundestag' THEN NULL ELSE $1::uuid END) AND (p.owner_id=$2 OR p.scope<>'personal') AND p.scope=$3`, v.org, v.user, v.scope, id).Scan(&profile, &links, &samples)
	if err == sql.ErrNoRows {
		c.Status(404)
		return
	}
	if err != nil {
		writeError(c, 500, err)
		return
	}
	c.JSON(200, gin.H{"profile": profile, "links": links, "samples": samples})
}

// voiceProfileNames lists every profile name of a library, for merge targets.
func (a *App) voiceProfileNames(c *gin.Context) {
	v, ok := a.voiceAccess(c)
	if !ok {
		return
	}
	var names json.RawMessage
	err := a.DB.QueryRowContext(c, `SELECT COALESCE(json_agg(json_build_object('id',id,'name',name,'demo',demo) ORDER BY lower(name)),'[]')
 FROM speaker_profiles WHERE organization_id IS NOT DISTINCT FROM (CASE WHEN scope='bundestag' THEN NULL ELSE $1::uuid END) AND (owner_id=$2 OR scope<>'personal') AND scope=$3`, v.org, v.user, v.scope).Scan(&names)
	if err != nil {
		writeError(c, 500, err)
		return
	}
	c.JSON(200, names)
}

func (a *App) changeVoiceProfile(c *gin.Context) {
	v, ok := a.voiceAccess(c)
	if !ok {
		return
	}
	var req profileRequest
	if c.Request.Method != "DELETE" && !decodeJSON(c, &req) {
		return
	}
	req.Name = strings.TrimSpace(req.Name)
	details, _ := json.Marshal(req.Details)
	if len(req.Name) > 256 || len(details) > 180000 || len(req.Details.Notes) > 8000 || (req.Details.Photo != "" && !strings.HasPrefix(req.Details.Photo, "data:image/jpeg;base64,")) {
		writeError(c, 400, fmt.Errorf("invalid profile"))
		return
	}
	if req.Details.Photo != "" {
		raw, err := base64.StdEncoding.DecodeString(strings.TrimPrefix(req.Details.Photo, "data:image/jpeg;base64,"))
		if err != nil {
			c.Status(400)
			return
		}
		size, err := jpeg.DecodeConfig(bytes.NewReader(raw))
		if err != nil || size.Width > 512 || size.Height > 512 {
			c.Status(400)
			return
		}
	}
	tx, err := a.DB.BeginTx(c, nil)
	if err != nil {
		writeError(c, 500, err)
		return
	}
	defer tx.Rollback()
	var id uuid.UUID
	if c.Request.Method == "POST" {
		if req.Name == "" {
			c.Status(400)
			return
		}
		err = tx.QueryRowContext(c, "INSERT INTO speaker_profiles(organization_id,owner_id,scope,name,details) VALUES($1,$2,$3,$4,$5) RETURNING id", libraryOrg(v.scope, v.org), v.user, v.scope, req.Name, string(details)).Scan(&id)
	} else {
		id, err = uuid.Parse(c.Param("profile"))
		if err != nil {
			c.Status(400)
			return
		}
		var owner uuid.NullUUID
		var demo bool
		err = tx.QueryRowContext(c, `SELECT owner_id,demo FROM speaker_profiles WHERE id=$1 AND organization_id IS NOT DISTINCT FROM (CASE WHEN scope='bundestag' THEN NULL ELSE $2::uuid END) AND scope=$3 AND (owner_id=$4 OR scope<>'personal') FOR UPDATE`, id, v.org, v.scope, v.user).Scan(&owner, &demo)
		if err != nil {
			c.Status(404)
			return
		}
		switch {
		case c.Request.Method == "DELETE":
			_, err = tx.ExecContext(c, "DELETE FROM speaker_profiles WHERE id=$1", id)
		case req.Target != uuid.Nil:
			var targetName string
			if req.Target == id || tx.QueryRowContext(c, `SELECT name FROM speaker_profiles WHERE id=$1 AND organization_id IS NOT DISTINCT FROM (CASE WHEN scope='bundestag' THEN NULL ELSE $2::uuid END) AND scope=$3 AND (owner_id=$4 OR scope<>'personal') AND demo=$5 FOR UPDATE`, req.Target, v.org, v.scope, v.user, demo).Scan(&targetName) != nil {
				c.Status(400)
				return
			}
			_, err = tx.ExecContext(c, "UPDATE transcription_voiceprints SET profile_id=$1,library_name=$2 WHERE profile_id=$3", req.Target, targetName, id)
			if err == nil {
				_, err = tx.ExecContext(c, "INSERT INTO speaker_profile_links SELECT $1,session_id FROM speaker_profile_links WHERE profile_id=$2 ON CONFLICT DO NOTHING", req.Target, id)
			}
			if err == nil {
				_, err = tx.ExecContext(c, "DELETE FROM speaker_profiles WHERE id=$1", id)
			}
			id = req.Target
		case req.Destination != "":
			if !owner.Valid || owner.UUID != v.user || demo || v.scope == "bundestag" || req.Destination == "bundestag" || !v.policy.allows(req.Destination) || (req.Destination != "personal" && !canManageVoices(c, v.policy)) {
				c.Status(403)
				return
			}
			var foreign bool
			if err = tx.QueryRowContext(c, "SELECT EXISTS(SELECT 1 FROM transcription_voiceprints WHERE profile_id=$1 AND owner_id<>$2)", id, v.user).Scan(&foreign); err != nil || foreign {
				c.Status(403)
				return
			}
			_, err = tx.ExecContext(c, "UPDATE speaker_profiles SET scope=$1 WHERE id=$2", req.Destination, id)
			if err == nil {
				_, err = tx.ExecContext(c, "UPDATE transcription_voiceprints SET scope=$1 WHERE profile_id=$2", req.Destination, id)
			}
		default:
			if req.Name == "" {
				c.Status(400)
				return
			}
			_, err = tx.ExecContext(c, "UPDATE speaker_profiles SET name=$1,details=$2 WHERE id=$3", req.Name, string(details), id)
			if err == nil {
				_, err = tx.ExecContext(c, "UPDATE transcription_voiceprints SET library_name=$1 WHERE profile_id=$2", req.Name, id)
			}
		}
	}
	if err != nil {
		writeError(c, http.StatusConflict, fmt.Errorf("could not save profile; check for duplicate names"))
		return
	}
	if err = tx.Commit(); err != nil {
		writeError(c, 500, err)
		return
	}
	c.JSON(200, gin.H{"id": id})
}

// Only confirmed samples become recognition candidates. The profile and
// encrypted sample survive removal of their source recording.
func enrollVoice(ctx context.Context, db *sql.DB, org, user, sid, source uuid.UUID, scope, name string, create bool) error {
	tx, err := db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	var profile uuid.UUID
	// Workspaces may add samples to the platform's Bundestag library, but only
	// platform admins add people to it.
	if create {
		_, err = tx.ExecContext(ctx, "INSERT INTO speaker_profiles(organization_id,owner_id,scope,name) VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING", libraryOrg(scope, org), user, scope, name)
		if err != nil {
			return err
		}
	}
	var canonical string
	err = tx.QueryRowContext(ctx, `SELECT id,name FROM speaker_profiles WHERE organization_id IS NOT DISTINCT FROM (CASE WHEN scope='bundestag' THEN NULL ELSE $1::uuid END) AND (scope<>'personal' OR owner_id=$2) AND scope=$3 AND lower(name)=lower($4) AND NOT demo FOR UPDATE`, org, user, scope, name).Scan(&profile, &canonical)
	if err != nil {
		return err
	}
	result, err := tx.ExecContext(ctx, `UPDATE transcription_voiceprints SET profile_id=$1,library_name=$2 WHERE source_id=$3 AND owner_id=$4 AND scope=$5 AND organization_id=$6 AND profile_id IS NULL`, profile, canonical, source, user, scope, org)
	if err != nil {
		return err
	}
	if n, _ := result.RowsAffected(); n != 1 {
		return sql.ErrNoRows
	}
	if _, err = tx.ExecContext(ctx, "INSERT INTO speaker_profile_links VALUES($1,$2) ON CONFLICT DO NOTHING", profile, sid); err != nil {
		return err
	}
	if _, err = tx.ExecContext(ctx, "UPDATE transcription_speakers SET profile_id=$1 WHERE id=$2", profile, source); err != nil {
		return err
	}
	return tx.Commit()
}

// libraryOrg returns the workspace a profile belongs to. Bundestag profiles are
// shared by the whole platform and therefore have no workspace.
func libraryOrg(scope string, org uuid.UUID) uuid.NullUUID {
	if scope == "bundestag" {
		return uuid.NullUUID{}
	}
	return uuid.NullUUID{UUID: org, Valid: true}
}
