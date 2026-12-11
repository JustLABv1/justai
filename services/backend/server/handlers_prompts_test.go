package server

import (
	"database/sql"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/DATA-DOG/go-sqlmock"
	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
)

func promptRows() *sqlmock.Rows {
	return sqlmock.NewRows([]string{"id", "title", "description", "content", "visibility", "user_id", "display_name", "created_at", "updated_at"})
}

func TestPromptsListOwnAndSharedWithPermissions(t *testing.T) {
	db, mock, err := sqlmock.New()
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	app := &App{DB: db}
	org, user, colleague := uuid.New(), uuid.New(), uuid.New()
	mine, shared := uuid.New(), uuid.New()
	now := time.Now().UTC()
	mock.ExpectQuery("FROM prompts p LEFT JOIN users u").WithArgs(org, user).WillReturnRows(promptRows().
		AddRow(mine, "Mine", "", "Text", "private", user, "Me", now, now).
		AddRow(shared, "Shared", "", "Text", "workspace", colleague, "Colleague", now, now))
	c, w := summaryTemplateTestContext("GET", "/", nil, org, user, "member")
	app.listPrompts(c)
	if w.Code != http.StatusOK {
		t.Fatalf("list: %d %s", w.Code, w.Body.String())
	}
	body := w.Body.String()
	if strings.Count(body, `"canEdit":true`) != 1 || strings.Count(body, `"canEdit":false`) != 1 {
		t.Fatalf("a member may edit only their own prompt: %s", body)
	}
	if err := mock.ExpectationsWereMet(); err != nil {
		t.Fatal(err)
	}
}

func TestPromptCreateValidatesInput(t *testing.T) {
	db, mock, err := sqlmock.New()
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	app := &App{DB: db}
	org, user := uuid.New(), uuid.New()
	for _, input := range []map[string]any{
		{"title": " ", "content": "Text"},
		{"title": "Name", "content": "   "},
		{"title": "Name", "content": "Text", "visibility": "public"},
		{"title": strings.Repeat("x", maxPromptTitle+1), "content": "Text"},
	} {
		c, w := summaryTemplateTestContext("POST", "/", input, org, user, "member")
		app.createPrompt(c)
		if w.Code != http.StatusBadRequest {
			t.Fatalf("invalid prompt %v accepted: %d", input, w.Code)
		}
	}
	now := time.Now().UTC()
	mock.ExpectQuery("INSERT INTO prompts").WithArgs(org, user, "private", "Summarize", "", "Summarize {{topic}}").WillReturnRows(sqlmock.NewRows([]string{"id", "created_at", "updated_at"}).AddRow(uuid.New(), now, now))
	c, w := summaryTemplateTestContext("POST", "/", map[string]any{"title": " Summarize ", "content": "Summarize {{topic}}\n"}, org, user, "member")
	app.createPrompt(c)
	if w.Code != http.StatusCreated || !strings.Contains(w.Body.String(), `"visibility":"private"`) {
		t.Fatalf("create: %d %s", w.Code, w.Body.String())
	}
	if err := mock.ExpectationsWereMet(); err != nil {
		t.Fatal(err)
	}
}

func TestPromptUpdateProtectsSharedPrompts(t *testing.T) {
	db, mock, err := sqlmock.New()
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	app := &App{DB: db}
	org, owner, member := uuid.New(), uuid.New(), uuid.New()
	id := uuid.New()
	now := time.Now().UTC()
	body := map[string]any{"title": "Shared", "content": "New text", "visibility": "workspace", "revision": now.Format(time.RFC3339Nano)}
	update := func(user uuid.UUID, role string, input map[string]any) *httptest.ResponseRecorder {
		c, w := summaryTemplateTestContext("PUT", "/", input, org, user, role)
		c.Params = gin.Params{{Key: "id", Value: id.String()}}
		app.updatePrompt(c)
		return w
	}

	// A member cannot edit a colleague's shared prompt.
	mock.ExpectQuery("FROM prompts p LEFT JOIN users u").WithArgs(id, org, member).WillReturnRows(promptRows().AddRow(id, "Shared", "", "Text", "workspace", owner, "", now, now))
	if w := update(member, "member", body); w.Code != http.StatusForbidden {
		t.Fatalf("member edited a shared prompt: %d", w.Code)
	}

	// An admin can edit it, but not take it away from the workspace.
	mock.ExpectQuery("FROM prompts p LEFT JOIN users u").WithArgs(id, org, member).WillReturnRows(promptRows().AddRow(id, "Shared", "", "Text", "workspace", owner, "", now, now))
	private := map[string]any{"title": "Shared", "content": "New text", "visibility": "private", "revision": body["revision"]}
	if w := update(member, "admin", private); w.Code != http.StatusForbidden {
		t.Fatalf("admin changed visibility of someone else's prompt: %d", w.Code)
	}
	mock.ExpectQuery("FROM prompts p LEFT JOIN users u").WithArgs(id, org, member).WillReturnRows(promptRows().AddRow(id, "Shared", "", "Text", "workspace", owner, "", now, now))
	mock.ExpectQuery("UPDATE prompts SET").WithArgs(id, org, member, true, "Shared", "", "New text", "workspace", now).WillReturnRows(sqlmock.NewRows([]string{"updated_at"}).AddRow(now.Add(time.Second)))
	if w := update(member, "admin", body); w.Code != http.StatusOK {
		t.Fatalf("admin edit: %d %s", w.Code, w.Body.String())
	}

	// A stale revision is a conflict, not a silent overwrite.
	mock.ExpectQuery("FROM prompts p LEFT JOIN users u").WithArgs(id, org, owner).WillReturnRows(promptRows().AddRow(id, "Shared", "", "Text", "workspace", owner, "", now, now.Add(time.Second)))
	mock.ExpectQuery("UPDATE prompts SET").WithArgs(id, org, owner, false, "Shared", "", "New text", "workspace", now).WillReturnError(sql.ErrNoRows)
	if w := update(owner, "member", body); w.Code != http.StatusConflict {
		t.Fatalf("stale save: %d", w.Code)
	}

	// A private prompt of someone else is invisible.
	mock.ExpectQuery("FROM prompts p LEFT JOIN users u").WithArgs(id, org, member).WillReturnError(sql.ErrNoRows)
	if w := update(member, "admin", body); w.Code != http.StatusNotFound {
		t.Fatalf("private prompt of another user: %d", w.Code)
	}
	if err := mock.ExpectationsWereMet(); err != nil {
		t.Fatal(err)
	}
}

func TestPromptDeleteIsScoped(t *testing.T) {
	db, mock, err := sqlmock.New()
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	app := &App{DB: db}
	org, user, id := uuid.New(), uuid.New(), uuid.New()
	mock.ExpectExec("DELETE FROM prompts").WithArgs(id, org, user, false).WillReturnResult(sqlmock.NewResult(0, 0))
	c, w := summaryTemplateTestContext("DELETE", "/", nil, org, user, "member")
	c.Params = gin.Params{{Key: "id", Value: id.String()}}
	app.deletePrompt(c)
	if w.Code != http.StatusNotFound {
		t.Fatalf("delete of an unowned prompt: %d", w.Code)
	}
	if err := mock.ExpectationsWereMet(); err != nil {
		t.Fatal(err)
	}
}
