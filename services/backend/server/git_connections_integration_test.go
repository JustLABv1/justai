package server

import (
	"context"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/gin-gonic/gin"

	"github.com/google/uuid"
	"github.com/lib/pq"

	"justai-backend/middleware"
	"justai-backend/security"
)

func TestGitConnectionsStorageIntegration(t *testing.T) {
	ctx := context.Background()
	db := backupTestDatabase(t, ctx)
	userID, otherUserID, orgID, otherOrgID := uuid.New(), uuid.New(), uuid.New(), uuid.New()
	for _, statement := range []struct {
		query string
		args  []any
	}{
		{`INSERT INTO users (id, email, display_name) VALUES ($1, 'ada@example.com', 'Ada')`, []any{userID}},
		{`INSERT INTO users (id, email, display_name) VALUES ($1, 'bob@example.com', 'Bob')`, []any{otherUserID}},
		{`INSERT INTO organizations (id, name, slug) VALUES ($1, 'Lab', 'lab')`, []any{orgID}},
		{`INSERT INTO organizations (id, name, slug) VALUES ($1, 'Other', 'other')`, []any{otherOrgID}},
	} {
		if _, err := db.ExecContext(ctx, statement.query, statement.args...); err != nil {
			t.Fatal(err)
		}
	}
	app := &App{DB: db, Secrets: security.NewSecretBox([]byte("0123456789abcdef0123456789abcdef"))}
	encrypted, err := app.Secrets.Encrypt("glpat-secret")
	if err != nil {
		t.Fatal(err)
	}
	insert := `INSERT INTO git_connections (organization_id, scope, user_id, provider, base_url, label, account_login, encrypted_token, repositories) VALUES ($1, $2, $3, 'gitlab', 'https://git.example.com', $4, 'bot', $5, $6) RETURNING id`
	var personalID, sharedID uuid.UUID
	if err := db.QueryRowContext(ctx, insert, orgID, "personal", userID, "Mine", encrypted, pq.Array([]string{})).Scan(&personalID); err != nil {
		t.Fatal(err)
	}
	if err := db.QueryRowContext(ctx, insert, orgID, "workspace", nil, "Product", encrypted, pq.Array([]string{"group/product"})).Scan(&sharedID); err != nil {
		t.Fatal(err)
	}
	if _, err := db.ExecContext(ctx, insert, orgID, "workspace", nil, "Open", encrypted, pq.Array([]string{})); err == nil {
		t.Fatal("a workspace connection without repositories must be rejected")
	}
	if _, err := db.ExecContext(ctx, insert, orgID, "workspace", userID, "Owned", encrypted, pq.Array([]string{"a/b"})); err == nil {
		t.Fatal("a workspace connection must not have an owner")
	}
	if _, err := db.ExecContext(ctx, insert, orgID, "personal", nil, "Orphan", encrypted, pq.Array([]string{})); err == nil {
		t.Fatal("a personal connection needs an owner")
	}

	connections, err := app.availableGitConnections(ctx, userID, orgID)
	if err != nil || len(connections) != 2 || connections[0].Scope != "personal" || connections[1].Repositories[0] != "group/product" {
		t.Fatalf("owner sees own and shared: %+v %v", connections, err)
	}
	connections, err = app.availableGitConnections(ctx, otherUserID, orgID)
	if err != nil || len(connections) != 1 || connections[0].ID != sharedID {
		t.Fatalf("another member sees only the shared connection: %+v %v", connections, err)
	}
	if connections, _ := app.availableGitConnections(ctx, userID, otherOrgID); len(connections) != 0 {
		t.Fatalf("other workspaces see nothing: %+v", connections)
	}
	if _, err := app.gitClient(connections0(t, app, ctx, otherUserID, orgID)); err != nil {
		t.Fatal(err)
	}
	if _, err := app.gitChatTool(ctx, otherUserID, orgID, "git_get_issue", map[string]any{"repository": "group/secret", "number": 1}); err == nil {
		t.Fatal("a repository outside the shared list must be refused before any request")
	}

	shared := connections0(t, app, ctx, otherUserID, orgID)
	app.recordGitConnectionUse(ctx, shared, otherUserID, "git_get_issue", "group/product")
	var uses int
	if err := db.QueryRowContext(ctx, `SELECT COUNT(*) FROM git_connection_usage WHERE connection_id = $1 AND user_id = $2 AND repository = 'group/product'`, sharedID, otherUserID).Scan(&uses); err != nil || uses != 1 {
		t.Fatalf("usage of a shared connection must be logged: %d %v", uses, err)
	}
	app.recordGitConnectionUse(ctx, connections0(t, app, ctx, userID, orgID), userID, "git_list_commits", "a/b")
	if err := db.QueryRowContext(ctx, `SELECT COUNT(*) FROM git_connection_usage WHERE connection_id = $1`, personalID).Scan(&uses); err != nil || uses != 0 {
		t.Fatalf("personal use is not logged: %d %v", uses, err)
	}
}

func connections0(t *testing.T, app *App, ctx context.Context, userID, orgID uuid.UUID) gitConnection {
	t.Helper()
	connections, err := app.availableGitConnections(ctx, userID, orgID)
	if err != nil || len(connections) == 0 {
		t.Fatalf("no connections: %v", err)
	}
	return connections[0]
}

func gitHandlerContext(method, path, body string, userID, orgID uuid.UUID, role string, params ...gin.Param) (*gin.Context, *httptest.ResponseRecorder) {
	gin.SetMode(gin.TestMode)
	recorder := httptest.NewRecorder()
	c, _ := gin.CreateTestContext(recorder)
	c.Request = httptest.NewRequest(method, path, strings.NewReader(body))
	c.Request.Header.Set("Content-Type", "application/json")
	c.Set(middleware.PrincipalKey, middleware.Principal{UserID: userID})
	c.Set(middleware.OrgIDKey, orgID)
	c.Set(middleware.OrgRoleKey, role)
	c.Params = params
	return c, recorder
}

func TestGitConnectionPermissionsIntegration(t *testing.T) {
	ctx := context.Background()
	db := backupTestDatabase(t, ctx)
	ownerID, memberID, orgID := uuid.New(), uuid.New(), uuid.New()
	for _, statement := range []struct {
		query string
		args  []any
	}{
		{`INSERT INTO users (id, email, display_name) VALUES ($1, 'owner@example.com', 'Owner')`, []any{ownerID}},
		{`INSERT INTO users (id, email, display_name) VALUES ($1, 'member@example.com', 'Member')`, []any{memberID}},
		{`INSERT INTO organizations (id, name, slug) VALUES ($1, 'Lab', 'lab')`, []any{orgID}},
	} {
		if _, err := db.ExecContext(ctx, statement.query, statement.args...); err != nil {
			t.Fatal(err)
		}
	}
	app := &App{DB: db, Secrets: security.NewSecretBox([]byte("0123456789abcdef0123456789abcdef"))}
	encrypted, _ := app.Secrets.Encrypt("token")
	insert := `INSERT INTO git_connections (organization_id, scope, user_id, provider, base_url, label, account_login, encrypted_token, repositories) VALUES ($1, $2, $3, 'github', 'https://github.com', $4, 'bot', $5, $6) RETURNING id`
	var sharedID, ownersPersonalID uuid.UUID
	if err := db.QueryRowContext(ctx, insert, orgID, "workspace", nil, "Shared", encrypted, pq.Array([]string{"acme/app"})).Scan(&sharedID); err != nil {
		t.Fatal(err)
	}
	if err := db.QueryRowContext(ctx, insert, orgID, "personal", ownerID, "Owner's", encrypted, pq.Array([]string{})).Scan(&ownersPersonalID); err != nil {
		t.Fatal(err)
	}

	// A member cannot share a connection with the workspace; this is refused
	// before the token is sent anywhere.
	c, recorder := gitHandlerContext(http.MethodPost, "/git/connections", `{"scope":"workspace","provider":"github","token":"x","repositories":["acme/app"]}`, memberID, orgID, "member")
	app.createGitConnection(c)
	if recorder.Code != http.StatusForbidden {
		t.Fatalf("member create shared: %d %s", recorder.Code, recorder.Body)
	}
	// Owners must list repositories for a shared connection.
	c, recorder = gitHandlerContext(http.MethodPost, "/git/connections", `{"scope":"workspace","provider":"github","token":"x"}`, ownerID, orgID, "owner")
	app.createGitConnection(c)
	if recorder.Code != http.StatusBadRequest || !strings.Contains(recorder.Body.String(), "git_repositories_required") {
		t.Fatalf("owner create without repositories: %d %s", recorder.Code, recorder.Body)
	}

	// A member cannot change or delete the shared connection.
	c, recorder = gitHandlerContext(http.MethodPatch, "/", `{"repositories":["acme/other"]}`, memberID, orgID, "member", gin.Param{Key: "id", Value: sharedID.String()})
	app.updateGitConnection(c)
	if recorder.Code != http.StatusForbidden {
		t.Fatalf("member update shared: %d %s", recorder.Code, recorder.Body)
	}
	c, recorder = gitHandlerContext(http.MethodDelete, "/", ``, memberID, orgID, "member", gin.Param{Key: "id", Value: sharedID.String()})
	app.deleteGitConnection(c)
	if recorder.Code != http.StatusForbidden {
		t.Fatalf("member delete shared: %d", recorder.Code)
	}
	// Another person's personal connection stays invisible, even to admins.
	c, recorder = gitHandlerContext(http.MethodDelete, "/", ``, memberID, orgID, "admin", gin.Param{Key: "id", Value: ownersPersonalID.String()})
	app.deleteGitConnection(c)
	if recorder.Code != http.StatusNotFound {
		t.Fatalf("delete someone else's personal connection: %d", recorder.Code)
	}
	c, recorder = gitHandlerContext(http.MethodGet, "/", ``, memberID, orgID, "member", gin.Param{Key: "id", Value: sharedID.String()})
	app.listGitConnectionUsage(c)
	if recorder.Code != http.StatusForbidden {
		t.Fatalf("member reads usage: %d", recorder.Code)
	}

	// An owner can narrow the shared repositories but not empty them.
	c, recorder = gitHandlerContext(http.MethodPatch, "/", `{"repositories":[]}`, ownerID, orgID, "owner", gin.Param{Key: "id", Value: sharedID.String()})
	app.updateGitConnection(c)
	if recorder.Code != http.StatusBadRequest {
		t.Fatalf("owner empties shared repositories: %d %s", recorder.Code, recorder.Body)
	}
	c, recorder = gitHandlerContext(http.MethodPatch, "/", `{"repositories":["Acme/App","acme/docs"],"label":"Product"}`, ownerID, orgID, "owner", gin.Param{Key: "id", Value: sharedID.String()})
	app.updateGitConnection(c)
	if recorder.Code != http.StatusOK || !strings.Contains(recorder.Body.String(), `"repositories":["acme/app","acme/docs"]`) || strings.Contains(recorder.Body.String(), "token") {
		t.Fatalf("owner update: %d %s", recorder.Code, recorder.Body)
	}

	// The listing never contains tokens and marks what the viewer may manage.
	c, recorder = gitHandlerContext(http.MethodGet, "/", ``, memberID, orgID, "member")
	app.listGitConnections(c)
	body := recorder.Body.String()
	if recorder.Code != http.StatusOK || strings.Contains(body, "Owner's") || !strings.Contains(body, `"canManage":false`) || !strings.Contains(body, `"canManageWorkspace":false`) || strings.Contains(body, "ncrypted") {
		t.Fatalf("member listing: %s", body)
	}
}
