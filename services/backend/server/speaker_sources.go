package server

import (
	"context"
	"database/sql"

	"github.com/google/uuid"

	"justai-backend/models"
)

// Name sources of transcript speakers. Each source keeps the last name it gave
// a speaker, whether or not that name became the speaker's name, so readers
// see where names come from and where sources disagree.

const (
	speakerSourceProtocol     = "protocol"
	speakerSourceCaption      = "caption"
	speakerSourceAnnouncement = "announcement"
)

type sqlExecer interface {
	ExecContext(ctx context.Context, query string, args ...any) (sql.Result, error)
}

func recordSpeakerSource(ctx context.Context, db sqlExecer, speaker uuid.UUID, source, name string, confidence float64, evidence string) error {
	if name == "" {
		return nil
	}
	var score any
	if confidence > 0 {
		score = confidence
	}
	_, err := db.ExecContext(ctx, `INSERT INTO transcription_speaker_sources(speaker_id,source,name,confidence,evidence) VALUES($1,$2,$3,$4,$5)
 ON CONFLICT (speaker_id,source) DO UPDATE SET name=EXCLUDED.name,confidence=EXCLUDED.confidence,evidence=EXCLUDED.evidence,updated_at=now()`,
		speaker, source, name, score, evidence)
	return err
}

// addSpeakerSources attaches every source's name to the snapshot's speakers.
func (a *App) addSpeakerSources(ctx context.Context, snapshot map[string]any, sid uuid.UUID) {
	speakers, _ := snapshot["speakers"].([]models.TranscriptionSpeaker)
	if len(speakers) == 0 {
		return
	}
	rows, err := a.DB.QueryContext(ctx, `SELECT c.speaker_id,c.source,c.name,COALESCE(c.confidence,0),c.evidence FROM transcription_speaker_sources c
 JOIN transcription_speakers s ON s.id=c.speaker_id WHERE s.session_id=$1 ORDER BY c.speaker_id,array_position(ARRAY['protocol','caption','announcement'],c.source)`, sid)
	if err != nil {
		return
	}
	defer rows.Close()
	found := map[uuid.UUID][]models.SpeakerNameSource{}
	for rows.Next() {
		var id uuid.UUID
		var s models.SpeakerNameSource
		if rows.Scan(&id, &s.Source, &s.Name, &s.Confidence, &s.Evidence) != nil {
			return
		}
		found[id] = append(found[id], s)
	}
	if rows.Err() != nil {
		return
	}
	for i := range speakers {
		speakers[i].Sources = found[speakers[i].ID]
	}
}

// enrollAgreedSamples adds the stored sample of every speaker whose voice and
// plenary protocol name the same person to that person's profile: such
// speeches are as reliable as an imported one. Only good samples are taken,
// and a workspace adds at most speakerAgreedSampleCap samples per person.
func (a *App) enrollAgreedSamples(ctx context.Context, sid uuid.UUID) error {
	_, err := a.DB.ExecContext(ctx, `WITH agreed AS (
 SELECT s.id,s.profile_id,p.name FROM transcription_speakers s
 JOIN transcription_speaker_sources c ON c.speaker_id=s.id AND c.source='protocol'
 JOIN speaker_profiles p ON p.id=s.profile_id AND NOT p.demo
 JOIN transcription_voiceprints m ON m.speaker_id=s.voice_match AND m.profile_id=s.profile_id
 WHERE s.session_id=$1 AND s.merged_into IS NULL
 AND lower(btrim(regexp_replace(c.name,'\s*\([^()]*\)\s*$','')))=`+speakerNameKey+`
), pending AS (
 SELECT v.speaker_id,a.profile_id,a.name,row_number() OVER (PARTITION BY a.profile_id,v.organization_id ORDER BY v.seconds DESC) AS n,
  (SELECT count(*) FROM transcription_voiceprints c WHERE c.profile_id=a.profile_id AND c.organization_id IS NOT DISTINCT FROM v.organization_id) AS stored
 FROM agreed a JOIN transcription_voiceprints v ON v.source_id=a.id
 JOIN speaker_profiles p ON p.id=a.profile_id AND p.scope=v.scope
 WHERE v.profile_id IS NULL AND v.quality='good' AND v.ciphertext IS NOT NULL
)
UPDATE transcription_voiceprints v SET profile_id=pending.profile_id,library_name=pending.name
FROM pending WHERE v.speaker_id=pending.speaker_id AND pending.stored+pending.n<=$2`, sid, speakerAgreedSampleCap)
	return err
}

const speakerAgreedSampleCap = 10
