package server

import (
	"context"
	"fmt"
	"regexp"
	"sort"
	"strings"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"justai-backend/middleware"
)

const captionEvidenceMaxImages = 6

// captionEvidenceImage points to an image a name was read from. It is loaded like
// any analyzed image, from the session and analysis named here.
type captionEvidenceImage struct {
	SessionID  uuid.UUID `json:"sessionId"`
	RunID      uuid.UUID `json:"runId"`
	FrameIndex int       `json:"frameIndex"`
	// OffsetMs is a moment in that session, which may be the sitting of an agenda item.
	OffsetMs int64  `json:"offsetMs"`
	Caption  string `json:"caption"`
}

var captionNameSuffix = regexp.MustCompile(`\s*\([^()]*\)\s*$`)

// captionNameKey compares names like sourceNameKey.
func captionNameKey(name string) string {
	return strings.ToLower(strings.TrimSpace(captionNameSuffix.ReplaceAllString(name, "")))
}

// captionEvidence picks the images of a finished analysis that gave the speaker
// the name. Speakers are rebuilt when a recording is processed again, so a voice
// is also recognized by its label.
func captionEvidence(r speakerCaptionRun, ids map[uuid.UUID]bool, labels map[string]bool, name string) []captionEvidenceImage {
	var images []captionEvidenceImage
	seen := map[int]bool{}
	for _, result := range r.Results {
		if result.Name == "" || captionNameKey(result.Name) != captionNameKey(name) {
			continue
		}
		for _, index := range result.FrameIndices {
			if index < 0 || index >= len(r.Frames) || index >= len(r.Observations) || seen[index] {
				continue
			}
			if !ids[result.SpeakerID] && !labels[r.Frames[index].Label] {
				continue
			}
			seen[index] = true
			images = append(images, captionEvidenceImage{SessionID: r.SessionID, RunID: r.ID, FrameIndex: index, OffsetMs: r.Frames[index].OffsetMs, Caption: observationsForFrame(r.Observations, index).Caption})
		}
	}
	sort.SliceStable(images, func(i, j int) bool { return images[i].OffsetMs < images[j].OffsetMs })
	// The same moment may have been read in several crops.
	unique := images[:0]
	for _, image := range images {
		if len(unique) == 0 || unique[len(unique)-1].OffsetMs != image.OffsetMs {
			unique = append(unique, image)
		}
	}
	return unique[:min(len(unique), captionEvidenceMaxImages)]
}

// speakerCaptionEvidence lists the images the given name was read from.
func (a *App) speakerCaptionEvidence(c *gin.Context) {
	sessionID, ok := a.captionSession(c)
	if !ok {
		return
	}
	speakerID, err := uuid.Parse(c.Param("speakerId"))
	name := strings.TrimSpace(c.Query("name"))
	if err != nil || name == "" {
		writeError(c, 400, fmt.Errorf("a speaker and a name are required"))
		return
	}
	images, err := a.findCaptionEvidence(c, sessionID, speakerID, name)
	if err != nil {
		writeError(c, 500, err)
		return
	}
	c.JSON(200, gin.H{"images": images})
}

func (a *App) findCaptionEvidence(c *gin.Context, sessionID, speakerID uuid.UUID, name string) ([]captionEvidenceImage, error) {
	images := []captionEvidenceImage{}
	ids, labels, err := a.speakerIdentities(c, sessionID, speakerID)
	if err != nil || len(ids) == 0 {
		return images, err
	}
	principal, _ := middleware.GetPrincipal(c)
	org, _ := middleware.GetOrganizationID(c)
	// Names travel between a sitting and the transcripts of its agenda items, the
	// analysis stays where it ran. Only sessions the user may open are searched.
	rows, err := a.DB.QueryContext(c, `WITH related AS (
 SELECT $1::uuid AS id, 0 AS distance
 UNION SELECT session_id, 1 FROM transcription_topics WHERE transcript_session_id=$1
 UNION SELECT transcript_session_id, 1 FROM transcription_topics WHERE session_id=$1 AND transcript_session_id IS NOT NULL)
SELECT `+captionRunColumnsOf("r")+` FROM related JOIN transcription_speaker_caption_runs r ON r.session_id=related.id
 JOIN transcription_sessions s ON s.id=related.id AND s.user_id=$2 AND s.organization_id=$3
 WHERE r.status='completed' ORDER BY related.distance, r.created_at DESC, r.id DESC LIMIT 40`, sessionID, principal.UserID, org)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	for rows.Next() {
		run, err := scanSpeakerCaptionRun(rows)
		if err != nil {
			return nil, err
		}
		if found := captionEvidence(run, ids, labels, name); len(found) > 0 {
			return found, nil
		}
	}
	return images, rows.Err()
}

func captionRunColumnsOf(table string) string {
	return table + "." + strings.ReplaceAll(captionRunColumns, ", ", ", "+table+".")
}

// speakerIdentities returns the speaker with the voices merged into it.
func (a *App) speakerIdentities(ctx context.Context, sessionID, speakerID uuid.UUID) (map[uuid.UUID]bool, map[string]bool, error) {
	rows, err := a.DB.QueryContext(ctx, `SELECT id,label FROM transcription_speakers WHERE session_id=$1 AND (id=$2 OR merged_into=$2)`, sessionID, speakerID)
	if err != nil {
		return nil, nil, err
	}
	defer rows.Close()
	ids, labels := map[uuid.UUID]bool{}, map[string]bool{}
	for rows.Next() {
		var id uuid.UUID
		var label string
		if err := rows.Scan(&id, &label); err != nil {
			return nil, nil, err
		}
		ids[id], labels[label] = true, true
	}
	return ids, labels, rows.Err()
}
