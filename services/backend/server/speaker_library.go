package server

import (
	"context"
	"database/sql"
	"encoding/json"
	"fmt"
	"math"
	"strings"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"justai-backend/middleware"
	"justai-backend/models"
	"justai-backend/provider"
)

func (a *App) storeSpeakerPrints(ctx context.Context, sid uuid.UUID, p voicePolicy, ids map[string]uuid.UUID, turns []provider.DiarizationSegment) error {
	duration := map[string]float64{}
	vectors := map[string]provider.DiarizationSegment{}
	for _, t := range turns {
		label := strings.TrimSpace(t.Speaker)
		if t.End > t.Start {
			duration[label] += t.End - t.Start
		}
		if len(t.Voiceprint) > 0 {
			vectors[label] = t
		}
	}
	if len(ids) == 0 {
		return nil
	}
	var library voiceLibrary
	var err error
	if p.Options.Recognize {
		library, err = a.loadVoiceLibrary(ctx, sid, p)
		if err != nil {
			return err
		}
	}
	tx, err := a.DB.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	for label, id := range ids {
		// A new diarization can assign the same label to a different person.
		if _, err = tx.ExecContext(ctx, "DELETE FROM transcription_voiceprints WHERE source_id=$1 AND profile_id IS NULL", id); err != nil {
			return err
		}
		if _, err = tx.ExecContext(ctx, "UPDATE transcription_speakers SET voice_match=NULL,voice_score=NULL WHERE id=$1 AND (voice_match IS NOT NULL OR voice_score IS NOT NULL)", id); err != nil {
			return err
		}
		t := vectors[label]
		if duration[label] < float64(p.Platform.Minimum) || t.VoiceModel == "" || len(t.Voiceprint) < 16 || len(t.Voiceprint) > 4096 {
			continue
		}
		if p.Options.Recognize {
			hit, score := library.best(voiceSample{ID: id, model: t.VoiceModel, vector: t.Voiceprint}, p.Platform.Suggest)
			if hit.Name != "" {
				err = applyVoiceMatch(ctx, tx, id, hit, score, p)
				if err != nil {
					return err
				}
			}
		}
		if !p.Options.Save {
			continue
		}
		data, err := json.Marshal(t.Voiceprint)
		if err != nil {
			return err
		}
		encrypted, err := a.Secrets.Encrypt(string(data))
		if err != nil {
			return err
		}
		var audio []byte
		if len(t.Clip) > 44 && len(t.Clip) <= 400000 {
			audio, err = a.Secrets.Encrypt(string(t.Clip))
			if err != nil {
				return err
			}
		}
		if _, err = tx.ExecContext(ctx, `INSERT INTO transcription_voiceprints(source_id,model,ciphertext,scope,owner_id,organization_id,audio,seconds,quality)
 SELECT $1,$2,$3,$4,user_id,organization_id,$5,$6,$7 FROM transcription_sessions WHERE id=$8`, id, t.VoiceModel, encrypted, p.Options.Scope, audio, duration[label], t.Quality, sid); err != nil {
			return err
		}
	}
	if err = tx.Commit(); err != nil {
		return err
	}
	return a.confirmVoiceAgreement(ctx, sid)
}

// speakerNameKey is the SQL expression for a speaker name without a trailing
// "(Party)" or "(Role)", as profile names and aliases are compared.
const speakerNameKey = `lower(btrim(regexp_replace(s.display_name,'\s*\([^()]*\)\s*$','')))`

// confirmVoiceAgreement confirms the library profile of every speaker whose
// recognized voice belongs to the profile its name points to, whichever came
// first: the voice, or a name from the protocol, captions or a person.
// Disagreements are left for review (see addVoiceHints).
func (a *App) confirmVoiceAgreement(ctx context.Context, sid uuid.UUID) error {
	// A suggested name the recognized voice confirms is certain enough to use.
	if a.sessionVoicePolicy(ctx, sid).Options.Auto {
		if _, err := a.DB.ExecContext(ctx, `UPDATE transcription_speakers s SET display_name=s.suggested_name,suggested_name='',name_source='ai',updated_at=now()
 FROM transcription_voiceprints v LEFT JOIN speaker_profiles p ON p.id=v.profile_id
 WHERE s.session_id=$1 AND s.merged_into IS NULL AND s.display_name='' AND s.suggested_name<>'' AND v.speaker_id=s.voice_match
 AND `+sourceNameKey("s.suggested_name")+`=`+sourceNameKey("COALESCE(p.name,v.library_name)"), sid); err != nil {
			return err
		}
	}
	_, err := a.DB.ExecContext(ctx, `WITH confirmed AS (
 UPDATE transcription_speakers s SET profile_id=p.id
 FROM transcription_voiceprints v JOIN speaker_profiles p ON p.id=v.profile_id
 WHERE s.session_id=$1 AND s.profile_id IS NULL AND s.merged_into IS NULL AND v.speaker_id=s.voice_match AND NOT p.demo
 AND `+speakerNameKey+` IN (SELECT lower(btrim(p.name)) UNION ALL
  SELECT lower(btrim(a)) FROM regexp_split_to_table(COALESCE(p.details->>'aliases',''),'[,;]') a WHERE btrim(a)<>'')
 RETURNING s.session_id,p.id)
INSERT INTO speaker_profile_links(profile_id,session_id) SELECT id,session_id FROM confirmed ON CONFLICT DO NOTHING`, sid)
	if err != nil {
		return err
	}
	return a.enrollAgreedSamples(ctx, sid)
}

// applyVoiceMatch records a speaker's best library match. The match is kept
// even when a name comes from elsewhere, so both can be compared (see
// confirmVoiceAgreement); a confident match names an unnamed speaker.
func applyVoiceMatch(ctx context.Context, db sqlExecer, id uuid.UUID, hit voiceSample, score float64, p voicePolicy) error {
	if _, err := db.ExecContext(ctx, "UPDATE transcription_speakers SET voice_match=$2,voice_score=$3 WHERE id=$1", id, hit.ID, score); err != nil {
		return err
	}
	if !p.Options.Auto || score < p.Platform.Automatic {
		return nil
	}
	_, err := db.ExecContext(ctx, `WITH assigned AS (
 UPDATE transcription_speakers SET display_name=$2,name_source='ai',updated_at=now(),
  profile_id=(SELECT profile_id FROM transcription_voiceprints WHERE speaker_id=$3)
 WHERE id=$1 AND display_name='' AND suggested_name='' AND merged_into IS NULL RETURNING session_id)
 INSERT INTO speaker_profile_links(profile_id,session_id)
 SELECT v.profile_id,assigned.session_id FROM transcription_voiceprints v CROSS JOIN assigned
 WHERE v.speaker_id=$3 AND v.profile_id IS NOT NULL ON CONFLICT DO NOTHING`, id, hit.Name, hit.ID)
	return err
}

func voiceSimilarity(x, y []float64) float64 {
	if len(x) != len(y) {
		return 0
	}
	var dot, xx, yy float64
	for i, v := range x {
		dot += v * y[i]
		xx += v * v
		yy += y[i] * y[i]
	}
	if xx == 0 || yy == 0 {
		return 0
	}
	return dot / math.Sqrt(xx*yy)
}

// Conservative review hints only. These scores are not probabilities.
func voiceSuggestion(scores map[string]float64, threshold float64) string {
	var best, second float64
	var name string
	for n, v := range scores {
		if v > best {
			second, best, name = best, v, n
		} else if v > second {
			second = v
		}
	}
	if best < threshold || best-second < 0.08 {
		return ""
	}
	return name
}

func (a *App) speakerLibrary(c *gin.Context) {
	p, _ := middleware.GetPrincipal(c)
	org, _ := middleware.GetOrganizationID(c)
	sid, e := uuid.Parse(c.Param("id"))
	id, e2 := uuid.Parse(c.Param("speakerId"))
	if e != nil || e2 != nil {
		c.Status(400)
		return
	}
	var exists bool
	err := a.DB.QueryRowContext(c, `SELECT EXISTS(SELECT 1 FROM transcription_speakers s JOIN transcription_sessions t ON t.id=s.session_id WHERE s.id=$1 AND t.id=$2 AND t.user_id=$3 AND t.organization_id=$4)`, id, sid, p.UserID, org).Scan(&exists)
	if err != nil {
		writeError(c, 500, err)
		return
	}
	if !exists {
		c.Status(204)
		return
	}
	policy, err := a.voicePolicy(c, org, sid)
	if err != nil {
		writeError(c, 500, err)
		return
	}
	o := policy.Options
	if !o.active() {
		c.Status(204)
		return
	}
	manage := o.Save && (o.Scope == "personal" || canManageVoices(c, policy))
	if c.Request.Method == "POST" {
		if !manage {
			c.Status(403)
			return
		}
		var input struct {
			Name string `json:"name"`
		}
		if !decodeJSON(c, &input) {
			return
		}
		name := strings.TrimSpace(input.Name)
		if name == "" || len(name) > 256 {
			writeError(c, 400, fmt.Errorf("invalid speaker name"))
			return
		}
		if err := enrollVoice(c, a.DB, org, p.UserID, sid, id, o.Scope, name, o.Scope != "bundestag" || p.PlatformAdmin); err != nil {
			writeError(c, 409, fmt.Errorf("sample unavailable or already assigned"))
			return
		}
		c.Status(204)
		return
	}
	var available, enrolled bool
	var hint string
	err = a.DB.QueryRowContext(c, `SELECT EXISTS(SELECT 1 FROM transcription_voiceprints v WHERE v.source_id=s.id AND v.profile_id IS NULL AND v.scope=$2), EXISTS(SELECT 1 FROM transcription_voiceprints v WHERE v.source_id=s.id AND v.profile_id IS NOT NULL AND v.scope=$2),COALESCE(h.library_name,'')
 FROM transcription_speakers s
 LEFT JOIN transcription_voiceprints h ON h.speaker_id=s.voice_match AND h.scope=$2
 WHERE s.id=$1`, id, o.Scope).Scan(&available, &enrolled, &hint)
	if err != nil {
		writeError(c, 500, err)
		return
	}
	if !o.Review {
		hint = ""
	}
	names := []string{}
	if available && manage {
		rows, err := a.DB.QueryContext(c, `SELECT name FROM speaker_profiles WHERE organization_id IS NOT DISTINCT FROM (CASE WHEN scope='bundestag' THEN NULL ELSE $1::uuid END) AND scope=$2 AND (owner_id=$3 OR scope<>'personal') AND NOT demo ORDER BY name`, org, o.Scope, p.UserID)
		if err != nil {
			writeError(c, 500, err)
			return
		}
		defer rows.Close()
		for rows.Next() {
			var name string
			if err := rows.Scan(&name); err != nil {
				writeError(c, 500, err)
				return
			}
			names = append(names, name)
		}
		if err := rows.Err(); err != nil {
			writeError(c, 500, err)
			return
		}
	}
	c.JSON(200, gin.H{"names": names, "available": available && manage, "enrolled": enrolled, "scope": o.Scope, "suggestion": hint})
}

type voiceSample struct {
	ID     uuid.UUID `json:"id"`
	Name   string    `json:"name"`
	model  string
	vector []float64
}
type voiceLibrary struct{ samples []voiceSample }

func (l voiceLibrary) best(target voiceSample, threshold float64) (voiceSample, float64) {
	scores := map[string]float64{}
	winners := map[string]voiceSample{}
	for _, s := range l.samples {
		if s.ID == target.ID || s.model != target.model {
			continue
		}
		score := voiceSimilarity(target.vector, s.vector)
		if score > scores[s.Name] {
			scores[s.Name] = score
			winners[s.Name] = s
		}
	}
	name := voiceSuggestion(scores, threshold)
	return winners[name], scores[name]
}
func (a *App) loadVoiceLibrary(ctx context.Context, sid uuid.UUID, p voicePolicy) (voiceLibrary, error) {
	var l voiceLibrary
	rows, err := a.DB.QueryContext(ctx, `SELECT v.speaker_id,v.library_name,v.model,v.ciphertext
 FROM transcription_voiceprints v JOIN speaker_profiles p ON p.id=v.profile_id
 JOIN transcription_sessions target ON target.id=$1 AND (target.organization_id=p.organization_id OR (p.organization_id IS NULL AND p.scope='bundestag'))
 AND (v.organization_id IS NULL OR v.organization_id=target.organization_id)
 WHERE p.scope=$2 AND (p.scope<>'personal' OR p.owner_id=target.user_id)
 AND NOT p.demo AND v.ciphertext IS NOT NULL
 AND NOT EXISTS(SELECT 1 FROM transcription_speakers s WHERE s.id=v.source_id AND s.session_id=$1) AND v.created_at>now()-$3::int*interval '1 day'`, sid, p.Options.Scope, p.Platform.Days)
	if err != nil {
		return l, err
	}
	defer rows.Close()
	for rows.Next() {
		var sample voiceSample
		var encrypted []byte
		if err := rows.Scan(&sample.ID, &sample.Name, &sample.model, &encrypted); err != nil {
			return l, err
		}
		raw, err := a.Secrets.Decrypt(encrypted)
		if err != nil {
			return l, err
		}
		if err = json.Unmarshal([]byte(raw), &sample.vector); err != nil {
			return l, err
		}
		l.samples = append(l.samples, sample)
	}
	return l, rows.Err()
}
func (a *App) addVoiceHints(ctx context.Context, snapshot map[string]any, sid, user uuid.UUID) {
	speakers, _ := snapshot["speakers"].([]models.TranscriptionSpeaker)
	policy := a.sessionVoicePolicy(ctx, sid)
	if policy.Options.active() {
		snapshot["voiceOptions"] = policy.Options
	}
	if len(speakers) == 0 {
		return
	}
	// Personal matches are the owner's; shared ones every reader may see.
	rows, err := a.DB.QueryContext(ctx, `SELECT s.id,v.library_name,t.user_id=$2,p.id,p.name,COALESCE(s.voice_score,0)
 FROM transcription_speakers s JOIN transcription_voiceprints v ON v.speaker_id=s.voice_match JOIN transcription_sessions t ON t.id=s.session_id
 LEFT JOIN speaker_profiles p ON p.id=v.profile_id AND NOT p.demo
 WHERE s.session_id=$1 AND (t.user_id=$2 OR v.scope<>'personal') AND v.scope=$3`, sid, user, policy.Options.Scope)
	if err != nil {
		return
	}
	defer rows.Close()
	hints := map[uuid.UUID]string{}
	voices := map[uuid.UUID]*models.SpeakerVoiceRef{}
	for rows.Next() {
		var id uuid.UUID
		var name string
		var owner bool
		var profile uuid.NullUUID
		var profileName sql.NullString
		var score float64
		if rows.Scan(&id, &name, &owner, &profile, &profileName, &score) != nil {
			return
		}
		if owner && policy.Options.Review {
			hints[id] = name
		}
		if profile.Valid {
			voices[id] = &models.SpeakerVoiceRef{ProfileID: profile.UUID, Name: profileName.String, Scope: policy.Options.Scope, Score: math.Round(score*100) / 100}
		}
	}
	if rows.Err() != nil {
		return
	}
	for i, s := range speakers {
		if s.DisplayName == "" && s.SuggestedName == "" {
			speakers[i].VoiceHint = hints[s.ID]
		}
		speakers[i].Voice = voices[s.ID]
	}
}
