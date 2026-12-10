package server

import (
	"context"
	"encoding/json"
	"testing"

	"github.com/DATA-DOG/go-sqlmock"
	"github.com/google/uuid"
)

func TestChatTranscriptionReadRequiresOwnership(t *testing.T) {
	db, mock, err := sqlmock.New()
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	user, org, session := uuid.New(), uuid.New(), uuid.New()
	mock.ExpectQuery("SELECT transcription_enabled").WillReturnRows(sqlmock.NewRows([]string{"enabled"}).AddRow(true))
	mock.ExpectQuery("SELECT transcription_access").WithArgs(session, user).WillReturnRows(sqlmock.NewRows([]string{"role"}).AddRow(nil))
	_, err = (&App{DB: db}).transcriptionChatTool(context.Background(), user, org, "get_transcription", map[string]any{"sessionId": session.String()})
	if err == nil {
		t.Fatal("expected an inaccessible transcript to be rejected")
	}
	if err := mock.ExpectationsWereMet(); err != nil {
		t.Fatal(err)
	}
}

func TestChatTranscriptionReadsCanonicalEditedText(t *testing.T) {
	db, mock, err := sqlmock.New()
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	user, org, session := uuid.New(), uuid.New(), uuid.New()
	mock.ExpectQuery("SELECT transcription_enabled").WillReturnRows(sqlmock.NewRows([]string{"enabled"}).AddRow(true))
	mock.ExpectQuery("SELECT transcription_access").WithArgs(session, user).WillReturnRows(sqlmock.NewRows([]string{"role"}).AddRow("view"))
	mock.ExpectQuery("SELECT title, status").WithArgs(session).WillReturnRows(sqlmock.NewRows([]string{"title", "status"}).AddRow("Meeting", "completed"))
	mock.ExpectQuery("FROM transcription_topics WHERE session_id").WithArgs(session).WillReturnRows(sqlmock.NewRows(nil))
	mock.ExpectQuery("SELECT COALESCE.*canonical = TRUE.*ORDER BY s.start_offset_ms, s.id").WithArgs(session, nil, nil).WillReturnRows(sqlmock.NewRows([]string{"speaker", "text"}).AddRow("Anna", "Corrected transcript").AddRow("Anna", "Second line").AddRow("", "Unknown voice"))
	raw, err := (&App{DB: db}).transcriptionChatTool(context.Background(), user, org, "get_transcription", map[string]any{"sessionId": session.String()})
	if err != nil {
		t.Fatal(err)
	}
	var result map[string]any
	if err := json.Unmarshal(raw, &result); err != nil {
		t.Fatal(err)
	}
	// A change of speaker starts a paragraph with the speaker's name.
	if result["transcript"] != "Anna: Corrected transcript\nSecond line\n\nUnknown voice\n" || result["status"] != "completed" {
		t.Fatalf("unexpected transcript: %s", raw)
	}
	if err := mock.ExpectationsWereMet(); err != nil {
		t.Fatal(err)
	}
}
