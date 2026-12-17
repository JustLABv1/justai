package server

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"database/sql"
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"os"
	"strings"

	"github.com/gin-gonic/gin"
)

// A new installation has no users. Whoever created the first account used to
// become platform admin, so anyone who reached a fresh instance first could take
// it over. Now the first account needs a setup code that only someone with
// access to the backend log can read.

const (
	setupCodeCookie = "justai_setup"
	setupCodeLength = 16 // 80 bits in Crockford base32
	// Crockford base32 leaves out I, L, O and U, which are easily misread.
	setupCodeAlphabet = "0123456789ABCDEFGHJKMNPQRSTVWXYZ"
)

var errSetupCodeRequired = errors.New("setup code required")

// EnsureSetupCode prints a setup code to the log while the installation has no
// users. Every replica prints its own code; any of them works.
func (a *App) EnsureSetupCode(ctx context.Context) error {
	a.setupCodeRequired = true
	var empty bool
	if err := a.DB.QueryRowContext(ctx, `SELECT NOT EXISTS (SELECT 1 FROM users)`).Scan(&empty); err != nil {
		return err
	}
	if !empty {
		_, err := a.DB.ExecContext(ctx, `DELETE FROM installation_setup_codes`)
		return err
	}
	code, err := newSetupCode()
	if err != nil {
		return err
	}
	if _, err := a.DB.ExecContext(ctx, `INSERT INTO installation_setup_codes (code_hash) VALUES ($1) ON CONFLICT DO NOTHING`, setupCodeHash(code)); err != nil {
		return err
	}
	// Printed as plain text too, so it stands out in a JSON log.
	fmt.Fprintf(os.Stderr, "\n  JustAI has no users yet. Create the first platform admin with this setup code:\n\n      %s\n\n", code)
	slog.Warn("JustAI has no users yet; open JustAI and create the first platform admin with the setup code", "setup_code", code)
	return nil
}

func newSetupCode() (string, error) {
	random := make([]byte, setupCodeLength)
	if _, err := rand.Read(random); err != nil {
		return "", err
	}
	var builder strings.Builder
	for i, b := range random {
		if i > 0 && i%4 == 0 {
			builder.WriteByte('-')
		}
		builder.WriteByte(setupCodeAlphabet[int(b)%len(setupCodeAlphabet)])
	}
	return builder.String(), nil
}

// normalizeSetupCode accepts lower case, spaces and missing dashes, and the
// letters Crockford base32 reads as digits.
func normalizeSetupCode(code string) string {
	code = strings.ToUpper(code)
	code = strings.NewReplacer("-", "", " ", "", "O", "0", "I", "1", "L", "1").Replace(code)
	if len(code) != setupCodeLength {
		return ""
	}
	var builder strings.Builder
	for i, r := range code {
		if !strings.ContainsRune(setupCodeAlphabet, r) {
			return ""
		}
		if i > 0 && i%4 == 0 {
			builder.WriteByte('-')
		}
		builder.WriteRune(r)
	}
	return builder.String()
}

func setupCodeHash(code string) []byte {
	sum := sha256.Sum256([]byte("justai-setup-code:" + normalizeSetupCode(code)))
	return sum[:]
}

type queryer interface {
	QueryRowContext(ctx context.Context, query string, args ...any) *sql.Row
}

func validSetupCode(ctx context.Context, db queryer, code string) (bool, error) {
	if normalizeSetupCode(code) == "" {
		return false, nil
	}
	var ok bool
	err := db.QueryRowContext(ctx, `SELECT EXISTS (SELECT 1 FROM installation_setup_codes WHERE code_hash = $1)`, setupCodeHash(code)).Scan(&ok)
	return ok, err
}

// claimFirstAdmin runs in the transaction that creates the first user, after it
// has locked the users table. It checks the setup code and removes all codes.
func (a *App) claimFirstAdmin(ctx context.Context, tx *sql.Tx, code string) error {
	if !a.setupCodeRequired {
		return nil
	}
	ok, err := validSetupCode(ctx, tx, code)
	if err != nil {
		return err
	}
	if !ok {
		return errSetupCodeRequired
	}
	_, err = tx.ExecContext(ctx, `DELETE FROM installation_setup_codes`)
	return err
}

// setupCodeFromRequest reads the code the browser confirmed with verifySetupCode.
func setupCodeFromRequest(c *gin.Context) string {
	code, _ := c.Cookie(setupCodeCookie)
	return code
}

// verifySetupCode checks a setup code and keeps it in a short-lived cookie, so
// that both password sign-up and the OIDC callback can use it.
func (a *App) verifySetupCode(c *gin.Context) {
	var request struct {
		Code string `json:"code"`
	}
	if !decodeJSON(c, &request) {
		return
	}
	if !a.allowAuthAttempt(c, "setup-code") {
		return
	}
	var empty bool
	if err := a.DB.QueryRowContext(c, `SELECT NOT EXISTS (SELECT 1 FROM users)`).Scan(&empty); err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	if !empty {
		writeError(c, http.StatusConflict, PublicError{Code: "setup_complete", Message: "JustAI is already set up; sign in instead"})
		return
	}
	ok, err := validSetupCode(c, a.DB, request.Code)
	if err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	if !ok {
		writeError(c, http.StatusForbidden, setupCodeError())
		return
	}
	c.SetSameSite(http.SameSiteLaxMode)
	c.SetCookie(setupCodeCookie, normalizeSetupCode(request.Code), 60*60, "/api/v1/auth", a.Config.CookieDomain, a.Config.SecureCookies, true)
	c.JSON(http.StatusOK, gin.H{"ok": true})
}

func setupCodeError() PublicError {
	return PublicError{Code: "setup_code_invalid", Message: "the setup code is missing or wrong; it is printed in the backend log"}
}

func (a *App) clearSetupCodeCookie(c *gin.Context) {
	if _, err := c.Cookie(setupCodeCookie); err == nil {
		c.SetCookie(setupCodeCookie, "", -1, "/api/v1/auth", a.Config.CookieDomain, a.Config.SecureCookies, true)
	}
}
