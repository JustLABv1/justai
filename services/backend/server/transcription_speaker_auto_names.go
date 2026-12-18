package server

import (
	"context"
	"errors"
	"log/slog"

	"github.com/google/uuid"
)

// nameSpeakersFromTranscript looks for names in what was said once the voices are
// separated: introductions and people addressing each other. It runs when the
// session asked for name recognition, and not for Bundestag sittings, whose chair
// announces every speaker. Naming is a bonus, so failures never stop processing.
func (m *TranscriptionManager) nameSpeakersFromTranscript(ctx context.Context, sessionID uuid.UUID) {
	if m.app == nil || m.isParliamentSession(ctx, sessionID) {
		return
	}
	wanted, auto := m.transcriptNamesWanted(ctx, sessionID)
	if !wanted {
		return
	}
	if _, err := m.app.namesFromTranscript(ctx, sessionID, auto); err != nil && !errors.Is(err, errNoSpeakersToIdentify) {
		slog.Warn("speakers could not be named from the transcript", "sessionId", sessionID, "error", err)
	}
}

// transcriptNamesWanted reports whether the session has name recognition on, with
// known voices or names on screen, and whether certain names may be applied.
func (m *TranscriptionManager) transcriptNamesWanted(ctx context.Context, sessionID uuid.UUID) (wanted, auto bool) {
	if options := m.app.sessionVoicePolicy(ctx, sessionID).Options; options.Recognize {
		return true, options.Auto
	}
	if options, err := loadSessionCaptionOptions(ctx, m.DB, sessionID); err == nil && options != nil {
		return true, options.AutoApply
	}
	// Uploads keep their caption settings with the file.
	if err := m.DB.QueryRowContext(ctx, `SELECT COALESCE((caption_options->>'autoApply')::boolean,false) FROM transcription_video_uploads
 WHERE session_id=$1 AND jsonb_typeof(caption_options)='object' ORDER BY created_at DESC LIMIT 1`, sessionID).Scan(&auto); err != nil {
		return false, false
	}
	return true, auto
}
