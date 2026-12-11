package server

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"net/http"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"

	"justai-backend/middleware"
)

// Corrections to transcript lines are kept as revisions: each says what a line read,
// or who said it, before and after a change, so the owner sees who changed what and
// can take a change back.

// recordedTextUpdate sets one line's edited text and keeps the change.
// $1 segment, $2 session, $3 text, $4 change, $5 user.
const recordedTextUpdate = `WITH old AS (
		SELECT id, edited_text FROM transcription_segments WHERE id = $1 AND session_id = $2 FOR UPDATE
	), changed AS (
		UPDATE transcription_segments s SET edited_text = $3, updated_at = now() FROM old WHERE s.id = old.id
		RETURNING s.id, old.edited_text AS before, s.edited_text AS after
	)
	INSERT INTO transcription_segment_revisions (change_id, session_id, segment_id, user_id, kind, before_text, after_text)
	SELECT $4, $2, id, $5, 'text', before, after FROM changed WHERE before IS DISTINCT FROM after`

// recordedSpeakerUpdate gives lines a speaker (or none) and keeps the change.
// $1 segments, $2 session, $3 speaker or NULL, $4 change, $5 user.
const recordedSpeakerUpdate = `WITH old AS (
		SELECT id, speaker_id FROM transcription_segments WHERE session_id = $2 AND id = ANY($1::uuid[]) FOR UPDATE
	), changed AS (
		UPDATE transcription_segments s SET speaker_id = $3::uuid, updated_at = now() FROM old WHERE s.id = old.id
		RETURNING s.id, old.speaker_id AS before, s.speaker_id AS after
	)
	INSERT INTO transcription_segment_revisions (change_id, session_id, segment_id, user_id, kind, before_speaker_id, after_speaker_id)
	SELECT $4, $2, id, $5, 'speaker', before, after FROM changed WHERE before IS DISTINCT FROM after`

// transcriptionChange is one action on the transcript: the lines it changed, and for
// its first line what it changed.
type transcriptionChange struct {
	ID            uuid.UUID  `json:"id"`
	Kind          string     `json:"kind"`
	Lines         int        `json:"lines"`
	By            string     `json:"by"`
	At            time.Time  `json:"at"`
	UndoneAt      *time.Time `json:"undoneAt,omitempty"`
	UndoneBy      string     `json:"undoneBy,omitempty"`
	SegmentID     uuid.UUID  `json:"segmentId"`
	StartOffsetMs int64      `json:"startOffsetMs"`
	BeforeText    string     `json:"beforeText,omitempty"`
	AfterText     string     `json:"afterText,omitempty"`
	BeforeSpeaker *uuid.UUID `json:"beforeSpeakerId,omitempty"`
	AfterSpeaker  *uuid.UUID `json:"afterSpeakerId,omitempty"`
}

const transcriptionChangeLimit = 200

// listTranscriptionChanges: GET /transcription/sessions/:id/changes, newest first.
func (a *App) listTranscriptionChanges(c *gin.Context) {
	sessionID, ok := a.authorizedProtocolSession(c, accessEdit)
	if !ok {
		return
	}
	rows, err := a.DB.QueryContext(c, `SELECT r.change_id, MIN(r.kind), COUNT(*), MIN(r.created_at),
			COALESCE(MIN(NULLIF(u.display_name, '')), MIN(u.email), ''), MAX(r.undone_at), COALESCE(MIN(NULLIF(ub.display_name, '')), MIN(ub.email), ''),
			(array_agg(r.segment_id ORDER BY s.start_offset_ms))[1], MIN(s.start_offset_ms),
			(array_agg(COALESCE(r.before_text, NULLIF(s.polished_text, ''), s.text) ORDER BY s.start_offset_ms))[1],
			(array_agg(COALESCE(r.after_text, NULLIF(s.polished_text, ''), s.text) ORDER BY s.start_offset_ms))[1],
			(array_agg(r.before_speaker_id ORDER BY s.start_offset_ms))[1],
			(array_agg(r.after_speaker_id ORDER BY s.start_offset_ms))[1]
		FROM transcription_segment_revisions r
		JOIN transcription_segments s ON s.id = r.segment_id
		LEFT JOIN users u ON u.id = r.user_id
		LEFT JOIN users ub ON ub.id = r.undone_by
		WHERE r.session_id = $1
		GROUP BY r.change_id
		ORDER BY MIN(r.created_at) DESC
		LIMIT $2`, sessionID, transcriptionChangeLimit)
	if err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	defer rows.Close()
	changes := []transcriptionChange{}
	for rows.Next() {
		var change transcriptionChange
		var undoneAt sql.NullTime
		var before, after uuid.NullUUID
		if err := rows.Scan(&change.ID, &change.Kind, &change.Lines, &change.At, &change.By, &undoneAt, &change.UndoneBy,
			&change.SegmentID, &change.StartOffsetMs, &change.BeforeText, &change.AfterText, &before, &after); err != nil {
			writeError(c, http.StatusInternalServerError, err)
			return
		}
		if undoneAt.Valid {
			change.UndoneAt = &undoneAt.Time
		} else {
			change.UndoneBy = ""
		}
		if change.Kind != "text" {
			change.BeforeText, change.AfterText = "", ""
		}
		if before.Valid {
			change.BeforeSpeaker = &before.UUID
		}
		if after.Valid {
			change.AfterSpeaker = &after.UUID
		}
		changes = append(changes, change)
	}
	if err := rows.Err(); err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	c.JSON(http.StatusOK, gin.H{"changes": changes})
}

var errChangeUndone = publicError("change_undone", "this change was undone already")

// undoTranscriptionChange: POST /transcription/sessions/:id/changes/:changeId/undo puts
// the lines of a change back. A line changed again since keeps its later change.
func (a *App) undoTranscriptionChange(c *gin.Context) {
	sessionID, ok := a.authorizedProtocolSession(c, accessEdit)
	if !ok {
		return
	}
	changeID, err := uuid.Parse(c.Param("changeId"))
	if err != nil {
		writeError(c, http.StatusBadRequest, fmt.Errorf("invalid change id"))
		return
	}
	principal, _ := middleware.GetPrincipal(c)
	restored, total, err := a.undoChange(c, sessionID, changeID, principal.UserID)
	switch {
	case errors.Is(err, sql.ErrNoRows):
		writeError(c, http.StatusNotFound, fmt.Errorf("change not found"))
		return
	case errors.Is(err, errChangeUndone):
		writeError(c, http.StatusConflict, err)
		return
	case err != nil:
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	if len(restored) > 0 {
		if segments, err := loadTranscriptionSegments(c, a.DB, sessionID); err == nil {
			changed := make(map[uuid.UUID]bool, len(restored))
			for _, id := range restored {
				changed[id] = true
			}
			for _, segment := range segments {
				if changed[segment.ID] {
					a.Live.broadcast(sessionID, "transcription.segment.updated", ginData{"segment": segment})
				}
			}
		}
	}
	c.JSON(http.StatusOK, gin.H{"restored": len(restored), "kept": total - len(restored)})
}

func (a *App) undoChange(c context.Context, sessionID, changeID, userID uuid.UUID) ([]uuid.UUID, int, error) {
	tx, err := a.DB.BeginTx(c, nil)
	if err != nil {
		return nil, 0, err
	}
	defer tx.Rollback()
	var kind string
	var total int
	var undone bool
	if err := tx.QueryRowContext(c, `SELECT MIN(kind), COUNT(*), bool_or(undone_at IS NOT NULL) FROM transcription_segment_revisions
		WHERE change_id = $1 AND session_id = $2 HAVING COUNT(*) > 0`, changeID, sessionID).Scan(&kind, &total, &undone); err != nil {
		return nil, 0, err
	}
	if undone {
		return nil, 0, errChangeUndone
	}
	query := `UPDATE transcription_segments s SET edited_text = r.before_text, updated_at = now()
		FROM transcription_segment_revisions r
		WHERE r.change_id = $1 AND r.session_id = $2 AND s.id = r.segment_id AND s.edited_text IS NOT DISTINCT FROM r.after_text
		RETURNING s.id`
	if kind == "speaker" {
		// The speaker it had may have been merged into another since: then it stays.
		query = `UPDATE transcription_segments s SET speaker_id = r.before_speaker_id, updated_at = now()
			FROM transcription_segment_revisions r
			WHERE r.change_id = $1 AND r.session_id = $2 AND s.id = r.segment_id AND s.speaker_id IS NOT DISTINCT FROM r.after_speaker_id
			AND (r.before_speaker_id IS NULL OR EXISTS (SELECT 1 FROM transcription_speakers sp WHERE sp.id = r.before_speaker_id AND sp.session_id = $2 AND sp.merged_into IS NULL))
			RETURNING s.id`
	}
	rows, err := tx.QueryContext(c, query, changeID, sessionID)
	if err != nil {
		return nil, 0, err
	}
	var restored []uuid.UUID
	for rows.Next() {
		var id uuid.UUID
		if rows.Scan(&id) == nil {
			restored = append(restored, id)
		}
	}
	rows.Close()
	if err := rows.Err(); err != nil {
		return nil, 0, err
	}
	if _, err := tx.ExecContext(c, `UPDATE transcription_segment_revisions SET undone_at = now(), undone_by = $3 WHERE change_id = $1 AND session_id = $2`, changeID, sessionID, userID); err != nil {
		return nil, 0, err
	}
	return restored, total, tx.Commit()
}
