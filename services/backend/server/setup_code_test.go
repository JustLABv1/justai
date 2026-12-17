package server

import (
	"bytes"
	"context"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/gin-gonic/gin"
)

func TestSetupCodeFormat(t *testing.T) {
	code, err := newSetupCode()
	if err != nil {
		t.Fatal(err)
	}
	if len(code) != 19 || strings.Count(code, "-") != 3 || normalizeSetupCode(code) != code {
		t.Fatalf("unexpected code %q", code)
	}
	typed := strings.ToLower(strings.ReplaceAll(code, "-", " "))
	if normalizeSetupCode(typed) != code || !bytes.Equal(setupCodeHash(typed), setupCodeHash(code)) {
		t.Fatalf("%q does not match %q", typed, code)
	}
	if normalizeSetupCode("0O1I-L000-0000-0000") != "0011-1000-0000-0000" {
		t.Fatal("misread letters are not mapped")
	}
	for _, bad := range []string{"", "ABCD", "ABCD-EFGH-JKMN-PQRS-T", "ABCD-EFGH-JKMN-PQR!"} {
		if normalizeSetupCode(bad) != "" {
			t.Fatalf("%q was accepted", bad)
		}
	}
}

func TestSetupCodeIntegration(t *testing.T) {
	ctx := context.Background()
	db := backupTestDatabase(t, ctx)
	gin.SetMode(gin.TestMode)
	a := &App{DB: db}

	verify := func(code string) (int, string) {
		recorder := httptest.NewRecorder()
		c, _ := gin.CreateTestContext(recorder)
		c.Request = httptest.NewRequest(http.MethodPost, "/api/v1/auth/setup-code", strings.NewReader(`{"code":"`+code+`"}`))
		c.Request.Header.Set("Content-Type", "application/json")
		c.Request.RemoteAddr = "192.0.2.10:1234"
		a.verifySetupCode(c)
		return recorder.Code, recorder.Header().Get("Set-Cookie")
	}

	if err := a.EnsureSetupCode(ctx); err != nil {
		t.Fatal(err)
	}
	// A second replica adds its own code; both work.
	if err := a.EnsureSetupCode(ctx); err != nil {
		t.Fatal(err)
	}
	var codes int
	if err := db.QueryRowContext(ctx, `SELECT COUNT(*) FROM installation_setup_codes`).Scan(&codes); err != nil || codes != 2 {
		t.Fatalf("expected two setup codes, got %d (%v)", codes, err)
	}
	code, _ := newSetupCode()
	if _, err := db.ExecContext(ctx, `INSERT INTO installation_setup_codes (code_hash) VALUES ($1)`, setupCodeHash(code)); err != nil {
		t.Fatal(err)
	}

	if status, _ := verify("AAAA-BBBB-CCCC-DDDD"); status != http.StatusForbidden {
		t.Fatalf("a wrong code was accepted: %d", status)
	}
	status, cookie := verify(strings.ToLower(code))
	if status != http.StatusOK || !strings.Contains(cookie, setupCodeCookie+"="+code) || !strings.Contains(cookie, "HttpOnly") {
		t.Fatalf("the code was not accepted: %d %q", status, cookie)
	}

	if _, err := a.createUserWorkspace(ctx, "intruder@example.org", "Intruder", "hash", ""); !errors.Is(err, errSetupCodeRequired) {
		t.Fatalf("the first account was created without a code: %v", err)
	}
	if _, err := a.upsertOIDCUser(ctx, "https://idp.example", "intruder", "intruder@example.org", "Intruder", "AAAA-BBBB-CCCC-DDDD"); !errors.Is(err, errSetupCodeRequired) {
		t.Fatalf("the first OIDC account was created with a wrong code: %v", err)
	}
	admin, err := a.upsertOIDCUser(ctx, "https://idp.example", "admin", "admin@example.org", "Admin", code)
	if err != nil || !admin.PlatformAdmin {
		t.Fatalf("the first admin was not created: %+v %v", admin, err)
	}
	if err := db.QueryRowContext(ctx, `SELECT COUNT(*) FROM installation_setup_codes`).Scan(&codes); err != nil || codes != 0 {
		t.Fatalf("setup codes were kept after setup: %d (%v)", codes, err)
	}

	// Later accounts need no code and are not admins.
	member, err := a.createUserWorkspace(ctx, "member@example.org", "Member", "hash", "")
	if err != nil || member.PlatformAdmin {
		t.Fatalf("unexpected second account: %+v %v", member, err)
	}
	if status, _ := verify(code); status != http.StatusConflict {
		t.Fatalf("the setup code still works after setup: %d", status)
	}
	if err := a.EnsureSetupCode(ctx); err != nil {
		t.Fatal(err)
	}
	if err := db.QueryRowContext(ctx, `SELECT COUNT(*) FROM installation_setup_codes`).Scan(&codes); err != nil || codes != 0 {
		t.Fatalf("a setup code was created for a set-up installation: %d (%v)", codes, err)
	}
}
