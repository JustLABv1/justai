package server

import (
	"context"
	"database/sql"
	"fmt"

	"github.com/google/uuid"
)

// How a name from one source stands against the other sources' names.
type nameOutcome int

const (
	// nameKept: the speaker keeps the name it has; the new one is only recorded.
	nameKept nameOutcome = iota
	// nameAgrees: the speaker already has this name.
	nameAgrees
	// nameApplied: the name becomes the speaker's name.
	nameApplied
	// nameSuggested: the name waits for a person.
	nameSuggested
)

// sourceNameKey compares names like speakerNameKey, for any expression.
func sourceNameKey(expression string) string {
	return `lower(btrim(regexp_replace(` + expression + `,'\s*\([^()]*\)\s*$','')))`
}

type nameQueryer interface {
	sqlExecer
	QueryRowContext(ctx context.Context, query string, args ...any) *sql.Row
}

// nameStanding is what is known about a speaker before a source names it.
type nameStanding struct {
	current, nameSource string
	// same: the speaker already has the new name.
	same bool
	// forCurrent and forNew count the other sources (voice, transcript, picture,
	// protocol) behind either name.
	forCurrent, forNew int
	// own: the current name came from the source asking now.
	own      bool
	protocol bool
}

// decide weighs a source's name. A name two sources agree on counts as certain.
// A single source never replaces a name another one gave: both stay recorded and
// the transcript asks for a check. certain says the source itself is sure; auto
// whether names may be applied without a person.
func (s nameStanding) decide(certain, auto bool) nameOutcome {
	if s.current != "" && s.nameSource != "ai" {
		return nameKept
	}
	if s.same {
		return nameAgrees
	}
	if !auto || !certain && s.forNew == 0 {
		if s.current != "" {
			return nameKept
		}
		return nameSuggested
	}
	if s.current == "" {
		return nameApplied
	}
	if s.protocol {
		return nameKept
	}
	behind := s.forCurrent
	if behind == 0 && !s.own && s.current != parliamentChairName {
		behind = 1 // named before sources were recorded
	}
	if s.forNew+1 > behind {
		return nameApplied
	}
	return nameKept
}

// applySourceName records the name a source gives a speaker and applies or
// suggests it, depending on the other sources.
func applySourceName(ctx context.Context, db nameQueryer, sessionID, speaker uuid.UUID, source, name string, confidence float64, evidence string, certain, auto bool) (nameOutcome, error) {
	if name == "" {
		return nameKept, nil
	}
	key := sourceNameKey
	var s nameStanding
	err := db.QueryRowContext(ctx, `WITH signals AS (
 SELECT source,`+key("name")+` AS key FROM transcription_speaker_sources WHERE speaker_id=$1
 UNION ALL
 SELECT 'voice',`+key("COALESCE(p.name,v.library_name)")+` FROM transcription_speakers s
 JOIN transcription_voiceprints v ON v.speaker_id=s.voice_match LEFT JOIN speaker_profiles p ON p.id=v.profile_id WHERE s.id=$1)
SELECT s.display_name,s.name_source,`+speakerNameKey+`=`+key("$3::text")+`,
 (SELECT count(*) FROM signals WHERE source<>$2 AND key=`+speakerNameKey+`),
 (SELECT count(*) FROM signals WHERE source<>$2 AND key=`+key("$3::text")+`),
 EXISTS(SELECT 1 FROM signals WHERE source=$2 AND key=`+speakerNameKey+`),
 EXISTS(SELECT 1 FROM signals WHERE source='protocol' AND source<>$2 AND key=`+speakerNameKey+`)
 FROM transcription_speakers s WHERE s.id=$1 AND s.session_id=$4 AND s.merged_into IS NULL FOR UPDATE OF s`, speaker, source, name, sessionID).
		Scan(&s.current, &s.nameSource, &s.same, &s.forCurrent, &s.forNew, &s.own, &s.protocol)
	if err == sql.ErrNoRows {
		return nameKept, nil // merged or removed meanwhile
	}
	if err != nil {
		return nameKept, fmt.Errorf("could not compare speaker names: %w", err)
	}
	if err := recordSpeakerSource(ctx, db, speaker, source, name, confidence, evidence); err != nil {
		return nameKept, err
	}
	outcome := s.decide(certain, auto)
	query := ""
	switch outcome {
	case nameApplied:
		query = `UPDATE transcription_speakers SET profile_id=NULL,display_name=$3,name_source='ai',suggested_name='',suggestion_confidence=$4,suggestion_evidence=$5,updated_at=now() WHERE id=$1 AND session_id=$2 AND merged_into IS NULL AND (display_name='' OR name_source='ai')`
	case nameSuggested:
		query = `UPDATE transcription_speakers SET suggested_name=$3,suggestion_confidence=$4,suggestion_evidence=$5,updated_at=now() WHERE id=$1 AND session_id=$2 AND merged_into IS NULL AND display_name=''`
	default:
		return outcome, nil
	}
	result, err := db.ExecContext(ctx, query, speaker, sessionID, name, confidence, evidence)
	if err != nil {
		return nameKept, err
	}
	if n, _ := result.RowsAffected(); n != 1 {
		return nameKept, nil
	}
	return outcome, nil
}
