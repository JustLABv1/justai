package server

import (
	"crypto/rand"
	"crypto/sha256"
	"database/sql"
	"encoding/base64"
	"encoding/hex"
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"

	"justai-backend/middleware"
)

// Personal API tokens authenticate the OpenAI-compatible API as the person who
// created them, inside one workspace. The secret is shown once; only its
// SHA-256 hash is stored. A token carries 256 random bits, so a fast hash is
// sufficient and lets every request look the token up by its hash.
const (
	apiTokenPrefix         = "jai_"
	apiTokenVisiblePrefix  = 8
	apiTokenNameMaxLength  = 80
	maxActiveAPITokens     = 25
	apiTokenMaxExpiryDays  = 365
	apiTokenUsageThrottle  = time.Minute
	apiTokenRateLimitScope = "openai-api"
)

type apiToken struct {
	ID               uuid.UUID  `json:"id"`
	Name             string     `json:"name"`
	Prefix           string     `json:"prefix"`
	OrganizationID   uuid.UUID  `json:"organizationId"`
	OrganizationName string     `json:"organizationName"`
	ExpiresAt        *time.Time `json:"expiresAt,omitempty"`
	LastUsedAt       *time.Time `json:"lastUsedAt,omitempty"`
	CreatedAt        time.Time  `json:"createdAt"`
	Expired          bool       `json:"expired"`
	RevokedAt        *time.Time `json:"revokedAt,omitempty"`
	// RevokedByAdmin is true when someone other than the owner (a platform
	// administrator) revoked the token.
	RevokedByAdmin bool                 `json:"revokedByAdmin"`
	Usage          apiTokenUsageSummary `json:"usage"`
}

// apiTokenRevokedVisibleDays is how long a revoked token stays in its owner's
// list, so its usage can still be reviewed.
const apiTokenRevokedVisibleDays = 90

type createAPITokenRequest struct {
	Name string `json:"name"`
	// ExpiresInDays is the lifetime in days; 0 creates a token without expiry.
	ExpiresInDays int `json:"expiresInDays"`
}

// newAPITokenSecret returns a new secret and the hash stored for it.
func newAPITokenSecret() (string, string, error) {
	buffer := make([]byte, 32)
	if _, err := rand.Read(buffer); err != nil {
		return "", "", err
	}
	secret := apiTokenPrefix + base64.RawURLEncoding.EncodeToString(buffer)
	return secret, hashAPIToken(secret), nil
}

func hashAPIToken(secret string) string {
	sum := sha256.Sum256([]byte(secret))
	return hex.EncodeToString(sum[:])
}

// apiTokenDisplayPrefix is the part of a secret that lists show, for example
// "jai_Ab3dE9xY".
func apiTokenDisplayPrefix(secret string) string {
	visible := len(apiTokenPrefix) + apiTokenVisiblePrefix
	if len(secret) < visible {
		return secret
	}
	return secret[:visible]
}

func validateAPITokenRequest(request *createAPITokenRequest) error {
	request.Name = strings.TrimSpace(request.Name)
	if request.Name == "" {
		return publicError("invalid_name", "Give the token a name.")
	}
	if utf8.RuneCountInString(request.Name) > apiTokenNameMaxLength {
		return publicError("invalid_name", fmt.Sprintf("The name can be at most %d characters.", apiTokenNameMaxLength))
	}
	if request.ExpiresInDays < 0 || request.ExpiresInDays > apiTokenMaxExpiryDays {
		return publicError("invalid_expiry", fmt.Sprintf("Tokens can expire after at most %d days.", apiTokenMaxExpiryDays))
	}
	return nil
}

// listAPITokens returns the signed-in person's tokens in every workspace with
// their usage, revoked ones for 90 days, and whether the platform allows API
// access at all.
func (a *App) listAPITokens(c *gin.Context) {
	principal, _ := middleware.GetPrincipal(c)
	settings, err := a.readPlatformSettings(c)
	if err != nil {
		writeError(c, http.StatusServiceUnavailable, publicError("platform_controls_unavailable", "Platform controls are temporarily unavailable"))
		return
	}
	rows, err := a.DB.QueryContext(c, `
		SELECT t.id, t.name, t.token_prefix, t.organization_id, COALESCE(o.name, ''),
		       t.expires_at, t.last_used_at, t.created_at, (t.expires_at IS NOT NULL AND t.expires_at <= now()),
		       t.revoked_at, (t.revoked_by IS NOT NULL AND t.revoked_by <> t.user_id)
		FROM personal_api_tokens t
		JOIN organizations o ON o.id = t.organization_id
		WHERE t.user_id = $1 AND (t.revoked_at IS NULL OR t.revoked_at > now() - make_interval(days => $2))
		ORDER BY (t.revoked_at IS NULL) DESC, t.created_at DESC`, principal.UserID, apiTokenRevokedVisibleDays)
	if err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	defer rows.Close()
	tokens := make([]apiToken, 0)
	for rows.Next() {
		var item apiToken
		var expiresAt, lastUsedAt, revokedAt sql.NullTime
		if err := rows.Scan(&item.ID, &item.Name, &item.Prefix, &item.OrganizationID, &item.OrganizationName, &expiresAt, &lastUsedAt, &item.CreatedAt, &item.Expired, &revokedAt, &item.RevokedByAdmin); err != nil {
			writeError(c, http.StatusInternalServerError, err)
			return
		}
		item.ExpiresAt = optionalTime(expiresAt)
		item.LastUsedAt = optionalTime(lastUsedAt)
		item.RevokedAt = optionalTime(revokedAt)
		tokens = append(tokens, item)
	}
	if err := rows.Err(); err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	rows.Close()
	if err := a.attachAPITokenUsage(c, tokens); err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	c.JSON(http.StatusOK, gin.H{"enabled": settings.APIAccessEnabled, "tokens": tokens})
}

// createAPIToken creates a token for the active workspace and returns its
// secret. This is the only response that ever contains the secret.
func (a *App) createAPIToken(c *gin.Context) {
	principal, _ := middleware.GetPrincipal(c)
	organizationID, _ := middleware.GetOrganizationID(c)
	if organizationID == uuid.Nil {
		writeError(c, http.StatusBadRequest, publicError("organization_required", "Open a workspace before creating an API token."))
		return
	}
	var request createAPITokenRequest
	if !decodeJSON(c, &request) {
		return
	}
	if err := validateAPITokenRequest(&request); err != nil {
		writeError(c, http.StatusBadRequest, err)
		return
	}
	var active int
	if err := a.DB.QueryRowContext(c, `SELECT COUNT(*) FROM personal_api_tokens WHERE user_id = $1 AND revoked_at IS NULL AND (expires_at IS NULL OR expires_at > now())`, principal.UserID).Scan(&active); err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	if active >= maxActiveAPITokens {
		writeError(c, http.StatusConflict, publicError("token_limit_reached", fmt.Sprintf("You can have at most %d active API tokens. Revoke one you no longer need.", maxActiveAPITokens)))
		return
	}
	secret, hash, err := newAPITokenSecret()
	if err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	var expiresAt any
	if request.ExpiresInDays > 0 {
		expiresAt = time.Now().UTC().AddDate(0, 0, request.ExpiresInDays)
	}
	item := apiToken{Name: request.Name, Prefix: apiTokenDisplayPrefix(secret), OrganizationID: organizationID}
	var storedExpiry sql.NullTime
	if err := a.DB.QueryRowContext(c, `
		WITH inserted AS (
			INSERT INTO personal_api_tokens (user_id, organization_id, name, token_prefix, token_hash, expires_at)
			VALUES ($1, $2, $3, $4, $5, $6)
			RETURNING id, organization_id, expires_at, created_at
		)
		SELECT inserted.id, inserted.expires_at, inserted.created_at, COALESCE(o.name, '')
		FROM inserted JOIN organizations o ON o.id = inserted.organization_id`,
		principal.UserID, organizationID, item.Name, item.Prefix, hash, expiresAt,
	).Scan(&item.ID, &storedExpiry, &item.CreatedAt, &item.OrganizationName); err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	item.ExpiresAt = optionalTime(storedExpiry)
	a.writePlatformAudit(c, "api_token.created", "api_token", &item.ID, gin.H{"name": item.Name, "expiresInDays": request.ExpiresInDays})
	c.JSON(http.StatusCreated, gin.H{"token": item, "secret": secret})
}

// revokeAPIToken ends one of the signed-in person's tokens immediately.
func (a *App) revokeAPIToken(c *gin.Context) {
	principal, _ := middleware.GetPrincipal(c)
	tokenID, err := uuid.Parse(strings.TrimSpace(c.Param("id")))
	if err != nil {
		writeError(c, http.StatusBadRequest, fmt.Errorf("invalid token id"))
		return
	}
	result, err := a.DB.ExecContext(c, `UPDATE personal_api_tokens SET revoked_at = now(), revoked_by = $2 WHERE id = $1 AND user_id = $2 AND revoked_at IS NULL`, tokenID, principal.UserID)
	if err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	if affected, _ := result.RowsAffected(); affected == 0 {
		writeError(c, http.StatusNotFound, fmt.Errorf("token not found"))
		return
	}
	a.writePlatformAudit(c, "api_token.revoked", "api_token", &tokenID, nil)
	c.JSON(http.StatusOK, gin.H{"ok": true})
}

// apiTokenPrincipal is what a valid token resolves to.
type apiTokenPrincipal struct {
	TokenID        uuid.UUID
	UserID         uuid.UUID
	Email          string
	PlatformAdmin  bool
	OrganizationID uuid.UUID
	Role           string
}

var errAPITokenInvalid = errors.New("invalid API token")

// lookupAPIToken resolves a presented secret. A token stops working as soon as
// it is revoked or expires, its owner is suspended or deleted, or its owner
// leaves the workspace or the workspace is disabled.
func (a *App) lookupAPIToken(c *gin.Context, secret string) (apiTokenPrincipal, error) {
	var result apiTokenPrincipal
	if !strings.HasPrefix(secret, apiTokenPrefix) || len(secret) > 128 {
		return result, errAPITokenInvalid
	}
	var userStatus, organizationStatus string
	err := a.DB.QueryRowContext(c, `
		SELECT t.id, t.user_id, u.email, u.is_platform_admin, COALESCE(u.status, 'active'),
		       t.organization_id, COALESCE(m.role, ''), COALESCE(o.status, 'active')
		FROM personal_api_tokens t
		JOIN users u ON u.id = t.user_id
		JOIN organizations o ON o.id = t.organization_id
		LEFT JOIN organization_members m ON m.organization_id = t.organization_id AND m.user_id = t.user_id
		WHERE t.token_hash = $1 AND t.revoked_at IS NULL AND (t.expires_at IS NULL OR t.expires_at > now())`,
		hashAPIToken(secret),
	).Scan(&result.TokenID, &result.UserID, &result.Email, &result.PlatformAdmin, &userStatus, &result.OrganizationID, &result.Role, &organizationStatus)
	if errors.Is(err, sql.ErrNoRows) {
		return result, errAPITokenInvalid
	}
	if err != nil {
		return result, err
	}
	if userStatus == "suspended" {
		return result, publicError("user_suspended", "This account is suspended.")
	}
	if result.Role == "" && !result.PlatformAdmin {
		return result, publicError("organization_access_required", "The token's owner is no longer a member of its workspace.")
	}
	if result.Role == "" {
		result.Role = "owner"
	}
	if organizationStatus != "active" && !result.PlatformAdmin {
		return result, publicError("organization_unavailable", "This workspace is currently unavailable.")
	}
	return result, nil
}

// touchAPIToken records when and from where a token was last used, at most
// once a minute so busy integrations do not write on every request.
func (a *App) touchAPIToken(c *gin.Context, tokenID uuid.UUID) {
	ip := strings.TrimSpace(c.ClientIP())
	if _, err := a.DB.ExecContext(c, `UPDATE personal_api_tokens SET last_used_at = now(), last_used_ip = NULLIF($2, '') WHERE id = $1 AND (last_used_at IS NULL OR last_used_at < now() - $3::interval)`, tokenID, ip, fmt.Sprintf("%d seconds", int(apiTokenUsageThrottle.Seconds()))); err != nil {
		// Not worth failing the request for.
		slog.Warn("could not record API token use", "tokenId", tokenID, "error", err)
	}
}

// revokeUserAPITokens ends every token of a user, for example when a platform
// administrator signs the user out everywhere. It returns how many tokens it
// ended.
func (a *App) revokeUserAPITokens(c *gin.Context, userID, revokedBy uuid.UUID) (int64, error) {
	rows, err := a.DB.QueryContext(c, `UPDATE personal_api_tokens SET revoked_at = now(), revoked_by = $2 WHERE user_id = $1 AND revoked_at IS NULL RETURNING id, name`, userID, revokedBy)
	if err != nil {
		return 0, err
	}
	type revoked struct {
		id   uuid.UUID
		name string
	}
	ended := []revoked{}
	for rows.Next() {
		var item revoked
		if err := rows.Scan(&item.id, &item.name); err != nil {
			rows.Close()
			return 0, err
		}
		ended = append(ended, item)
	}
	rows.Close()
	if err := rows.Err(); err != nil {
		return 0, err
	}
	// One audit event per token keeps each token's history complete.
	for _, item := range ended {
		id := item.id
		a.writePlatformAudit(c, "api_token.revoked", "api_token", &id, gin.H{"name": item.name, "ownerId": userID, "byAdmin": revokedBy != userID, "reason": "sessions_revoked"})
	}
	return int64(len(ended)), nil
}

func optionalTime(value sql.NullTime) *time.Time {
	if !value.Valid {
		return nil
	}
	result := value.Time
	return &result
}
