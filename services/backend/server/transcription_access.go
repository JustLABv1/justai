package server

import (
	"context"
	"database/sql"
	"fmt"

	"github.com/google/uuid"
)

// A transcription belongs to the person who made it. It is shared with their workspace
// unless they opted out, and they can invite anyone by email. Everyone it is shared with
// reads all of it; "edit" also lets them correct it (lines, speakers, agenda items).
// Deleting, sharing, sources and settings stay with the owner. The database function
// transcription_access decides, so every check reads the same rules.

const (
	accessView  = "view"
	accessEdit  = "edit"
	accessOwner = "owner"
)

func accessRank(role string) int {
	switch role {
	case accessOwner:
		return 3
	case accessEdit:
		return 2
	case accessView:
		return 1
	}
	return 0
}

// accessAllows reports whether a role covers the needed one.
func accessAllows(role, need string) bool {
	return accessRank(role) > 0 && accessRank(role) >= accessRank(need)
}

// transcriptionRole is the person's role for a transcription, or "" without access.
func (a *App) transcriptionRole(ctx context.Context, sessionID, userID uuid.UUID) (string, error) {
	var role sql.NullString
	if err := a.DB.QueryRowContext(ctx, `SELECT transcription_access($1, $2)`, sessionID, userID).Scan(&role); err != nil {
		return "", err
	}
	return role.String, nil
}

// authorizeTranscriptionAccess allows the owner and anyone the transcription is shared
// with at the needed role. Without access it reports "not found", as for the owner check.
func (a *App) authorizeTranscriptionAccess(ctx context.Context, sessionID, userID uuid.UUID, need string) error {
	role, err := a.transcriptionRole(ctx, sessionID, userID)
	if err != nil {
		return err
	}
	if !accessAllows(role, need) {
		return fmt.Errorf("transcription session not found")
	}
	return nil
}

// addViewerAccess tells the page what the person may do with the transcription
// ("access") and, when it was shared with them, whose it is ("sharedBy").
func (a *App) addViewerAccess(ctx context.Context, snapshot map[string]any, sessionID, userID uuid.UUID) error {
	role, err := a.transcriptionRole(ctx, sessionID, userID)
	if err != nil {
		return err
	}
	snapshot["access"] = role
	a.addSpeakerProfiles(ctx, snapshot, sessionID, userID)
	// Hints and personal matches stay with the owner (see addVoiceHints).
	a.addVoiceHints(ctx, snapshot, sessionID, userID)
	a.addSpeakerSources(ctx, snapshot, sessionID)
	if role != accessOwner {
		var owner string
		if err := a.DB.QueryRowContext(ctx, `SELECT COALESCE(NULLIF(u.display_name, ''), u.email) FROM transcription_sessions s JOIN users u ON u.id = s.user_id WHERE s.id = $1`, sessionID).Scan(&owner); err != nil {
			return err
		}
		snapshot["sharedBy"] = owner
		// A workspace admin working on it under support access sees until when.
		var until sql.NullTime
		if err := a.DB.QueryRowContext(ctx, `SELECT sa.expires_at FROM transcription_support_access sa
			WHERE sa.user_id = $2 AND sa.expires_at > now() AND sa.session_id = COALESCE(
				(SELECT t.session_id FROM transcription_topics t WHERE t.transcript_session_id = $1 LIMIT 1), $1)`, sessionID, userID).Scan(&until); err == nil && until.Valid {
			snapshot["supportUntil"] = until.Time
		}
	}
	mode := "auto"
	_ = a.DB.QueryRowContext(ctx, `SELECT topic_detection FROM transcription_sessions WHERE id = $1`, sessionID).Scan(&mode)
	snapshot["topicDetection"] = mode
	return nil
}

// workspaceAccessValue checks a workspace role sent by the client.
func workspaceAccessValue(value string) (string, bool) {
	switch value {
	case "none", accessView, accessEdit:
		return value, true
	}
	return "", false
}
