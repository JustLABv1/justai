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
)

// topicSpeakerState tells an agenda item's own transcript where its speakers come from.
// Without it the transcript lists a single voice and nobody knows whether separation is
// still coming, running or broken.
type topicSpeakerState struct {
	TopicID uuid.UUID `json:"topicId"`
	// waiting: separated with the sitting once capture ends; processing; failed;
	// edited: the transcript was changed, so speakers are no longer separated for it.
	Status string `json:"status"`
	Error  string `json:"error,omitempty"`
}

// topicSpeakerStale: a run that has said nothing for this long was interrupted (for
// example by a restart) and counts as failed, so it can be retried.
const topicSpeakerStale = topicDiarizationTimeout + 5*time.Minute

// loadTopicSpeakerState returns the state for a topic's transcript copy, or nil when
// the copy has its speakers or none were asked for.
func loadTopicSpeakerState(ctx context.Context, db *sql.DB, copyID uuid.UUID) (*topicSpeakerState, error) {
	var (
		state                  topicSpeakerState
		wanted                 bool
		sittingStatus          string
		syncedAt, statusUpdate sql.NullTime
	)
	err := db.QueryRowContext(ctx, `SELECT t.id, t.speaker_status, t.speaker_error, t.transcript_synced_at, t.updated_at,
		s.diarization_endpoint_id IS NOT NULL, COALESCE(p.diarization_status, '')
		FROM transcription_topics t
		JOIN transcription_sessions s ON s.id = t.session_id
		LEFT JOIN transcription_live_processing p ON p.session_id = t.session_id
		WHERE t.transcript_session_id = $1
		LIMIT 1`, copyID).
		Scan(&state.TopicID, &state.Status, &state.Error, &syncedAt, &statusUpdate, &wanted, &sittingStatus)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	if !wanted || sittingStatus == "" || sittingStatus == "completed" || sittingStatus == "skipped" {
		return nil, nil // nothing asked for, or the copy now carries the sitting's speakers
	}
	switch state.Status {
	case "completed":
		return nil, nil
	case "processing":
		if statusUpdate.Valid && time.Since(statusUpdate.Time) > topicSpeakerStale {
			state.Status, state.Error = "failed", "The speaker separation was interrupted."
		}
		return &state, nil
	case "failed":
		return &state, nil
	}
	if sittingStatus == "processing" {
		state.Status = "processing" // the sitting is being separated right now
		return &state, nil
	}
	if syncedAt.Valid {
		var touched bool
		if err := db.QueryRowContext(ctx, topicTranscriptTouchedQuery, copyID, syncedAt.Time).Scan(&touched); err != nil {
			return nil, err
		}
		if touched {
			state.Status = "edited"
			return &state, nil
		}
	}
	if sittingStatus == "failed" {
		state.Status, state.Error = "failed", "The speaker separation of the sitting failed."
		return &state, nil
	}
	state.Status = "waiting"
	return &state, nil
}

// retryTopicSpeakers: POST /transcription/topics/:id/speakers separates the speakers of
// a finished item's transcript again.
func (a *App) retryTopicSpeakers(c *gin.Context) {
	topic, ok := a.authorizeTopic(c, accessEdit)
	if !ok {
		return
	}
	if topic.Status != "done" || topic.TranscriptSessionID == nil {
		writeError(c, http.StatusConflict, fmt.Errorf("the topic has no finished transcript yet"))
		return
	}
	if _, err := a.DB.ExecContext(c, `UPDATE transcription_topics SET speaker_status = 'none', speaker_error = '', updated_at = now() WHERE id = $1 AND speaker_status = 'failed'`, topic.ID); err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	a.Live.diarizeTopicTranscriptLater(topic.SessionID, topic.ID)
	c.JSON(http.StatusAccepted, gin.H{"topicId": topic.ID})
}
