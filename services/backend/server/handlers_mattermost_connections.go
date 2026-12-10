package server

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"net/http"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"

	"justai-backend/mattermost"
	"justai-backend/middleware"
	"justai-backend/provider"
)

// Mattermost connections let the chat post to Mattermost as the connected
// account. They are personal: each belongs to one person in one workspace,
// and every message waits for that person's approval in the chat.

const maxMattermostConnections = 5

type mattermostConnection struct {
	ID              uuid.UUID  `json:"id"`
	BaseURL         string     `json:"baseUrl"`
	Host            string     `json:"host"`
	Label           string     `json:"label"`
	AccountUsername string     `json:"accountUsername"`
	AccountName     string     `json:"accountName,omitempty"`
	LastUsedAt      *time.Time `json:"lastUsedAt,omitempty"`
	CreatedAt       time.Time  `json:"createdAt"`
	UpdatedAt       time.Time  `json:"updatedAt"`

	accountID      string
	encryptedToken []byte
}

const mattermostConnectionColumns = `id, base_url, label, account_id, account_username, account_name, encrypted_token, last_used_at, created_at, updated_at`

func scanMattermostConnection(scanner interface{ Scan(...any) error }) (mattermostConnection, error) {
	var item mattermostConnection
	var lastUsed sql.NullTime
	if err := scanner.Scan(&item.ID, &item.BaseURL, &item.Label, &item.accountID, &item.AccountUsername, &item.AccountName, &item.encryptedToken, &lastUsed, &item.CreatedAt, &item.UpdatedAt); err != nil {
		return item, err
	}
	item.LastUsedAt = optionalTime(lastUsed)
	item.Host = mattermost.Host(item.BaseURL)
	return item, nil
}

// mattermostConnections returns the person's connections in a workspace.
func (a *App) mattermostConnections(ctx context.Context, userID, organizationID uuid.UUID) ([]mattermostConnection, error) {
	if a.DB == nil || userID == uuid.Nil || organizationID == uuid.Nil {
		return nil, nil
	}
	rows, err := a.DB.QueryContext(ctx, `SELECT `+mattermostConnectionColumns+` FROM mattermost_connections
		WHERE organization_id = $1 AND user_id = $2 ORDER BY created_at, id`, organizationID, userID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	result := make([]mattermostConnection, 0)
	for rows.Next() {
		item, err := scanMattermostConnection(rows)
		if err != nil {
			return nil, err
		}
		result = append(result, item)
	}
	return result, rows.Err()
}

// mattermostHTTPClient applies the deployment's outbound policy. A server on
// the company network is reachable only when the operator allows private
// targets, and then only for the connection's own host.
func (a *App) mattermostHTTPClient(baseURL string) *http.Client {
	return provider.SafeHTTPClientForOrigin(30*time.Second, a.Config.AllowPrivate, baseURL)
}

func (a *App) mattermostClient(connection mattermostConnection) (*mattermost.Client, error) {
	token, err := a.Secrets.Decrypt(connection.encryptedToken)
	if err != nil {
		return nil, fmt.Errorf("the stored access token of %q could not be read; connect it again", connection.Label)
	}
	return mattermost.New(connection.BaseURL, token, a.mattermostHTTPClient(connection.BaseURL)), nil
}

func parseMattermostToken(raw string) (string, error) {
	token := strings.TrimSpace(raw)
	if token == "" || len(token) > 512 || strings.ContainsAny(token, " \r\n\t") {
		return "", publicError("invalid_mattermost_token", "Paste an access token.")
	}
	return token, nil
}

// verifyMattermostCredential checks a token with the server and returns its account.
func (a *App) verifyMattermostCredential(ctx context.Context, baseURL, token string) (mattermost.User, error) {
	if err := provider.ValidateRequestURL(baseURL, a.Config.AllowPrivate); err != nil {
		return mattermost.User{}, publicError("invalid_mattermost_host", "The server address must point to a reachable public host.")
	}
	verifyContext, cancel := context.WithTimeout(ctx, 20*time.Second)
	defer cancel()
	user, err := mattermost.New(baseURL, token, a.mattermostHTTPClient(baseURL)).Me(verifyContext)
	if err != nil {
		return mattermost.User{}, publicError("mattermost_verification_failed", "The token could not be verified: "+err.Error())
	}
	return user, nil
}

func (a *App) listMattermostConnections(c *gin.Context) {
	principal, _ := middleware.GetPrincipal(c)
	organizationID, _ := middleware.GetOrganizationID(c)
	connections, err := a.mattermostConnections(c, principal.UserID, organizationID)
	if err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	c.JSON(http.StatusOK, gin.H{"connections": connections, "max": maxMattermostConnections})
}

func (a *App) createMattermostConnection(c *gin.Context) {
	principal, _ := middleware.GetPrincipal(c)
	organizationID, _ := middleware.GetOrganizationID(c)
	if organizationID == uuid.Nil {
		writeError(c, http.StatusBadRequest, publicError("organization_required", "Open a workspace before connecting Mattermost."))
		return
	}
	var request struct {
		BaseURL string `json:"baseUrl"`
		Token   string `json:"token"`
		Label   string `json:"label"`
	}
	if !decodeJSON(c, &request) {
		return
	}
	baseURL, err := mattermost.NormalizeBaseURL(request.BaseURL)
	if err != nil {
		writeError(c, http.StatusBadRequest, publicError("invalid_mattermost_host", err.Error()))
		return
	}
	token, err := parseMattermostToken(request.Token)
	if err != nil {
		writeError(c, http.StatusBadRequest, err)
		return
	}
	label := strings.TrimSpace(request.Label)
	if label == "" {
		label = mattermost.Host(baseURL)
	}
	if len([]rune(label)) > 80 {
		writeError(c, http.StatusBadRequest, publicError("invalid_mattermost_label", "The name can be at most 80 characters long."))
		return
	}
	var count int
	if err := a.DB.QueryRowContext(c, `SELECT COUNT(*) FROM mattermost_connections WHERE organization_id = $1 AND user_id = $2`, organizationID, principal.UserID).Scan(&count); err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	if count >= maxMattermostConnections {
		writeError(c, http.StatusConflict, publicError("mattermost_connection_limit", fmt.Sprintf("You can connect at most %d Mattermost accounts. Remove one you no longer need.", maxMattermostConnections)))
		return
	}
	if a.Secrets == nil {
		writeError(c, http.StatusInternalServerError, errors.New("the secret store is unavailable"))
		return
	}
	account, err := a.verifyMattermostCredential(c, baseURL, token)
	if err != nil {
		writeError(c, http.StatusBadRequest, err)
		return
	}
	encrypted, err := a.Secrets.Encrypt(token)
	if err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	item, err := scanMattermostConnection(a.DB.QueryRowContext(c, `
		INSERT INTO mattermost_connections (organization_id, user_id, base_url, label, account_id, account_username, account_name, encrypted_token)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
		RETURNING `+mattermostConnectionColumns,
		organizationID, principal.UserID, baseURL, label, account.ID, account.Username, account.DisplayName(), encrypted))
	if err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	a.writePlatformAudit(c, "mattermost_connection.created", "mattermost_connection", &item.ID, gin.H{"host": item.Host, "account": item.AccountUsername})
	c.JSON(http.StatusCreated, gin.H{"connection": item})
}

// loadOwnMattermostConnection loads one of the viewer's connections in the
// current workspace, writing the error response otherwise.
func (a *App) loadOwnMattermostConnection(c *gin.Context) (mattermostConnection, bool) {
	principal, _ := middleware.GetPrincipal(c)
	organizationID, _ := middleware.GetOrganizationID(c)
	id, err := uuid.Parse(strings.TrimSpace(c.Param("id")))
	if err != nil {
		writeError(c, http.StatusBadRequest, errors.New("invalid connection id"))
		return mattermostConnection{}, false
	}
	connection, err := scanMattermostConnection(a.DB.QueryRowContext(c, `SELECT `+mattermostConnectionColumns+` FROM mattermost_connections
		WHERE id = $1 AND organization_id = $2 AND user_id = $3`, id, organizationID, principal.UserID))
	if errors.Is(err, sql.ErrNoRows) {
		writeError(c, http.StatusNotFound, errors.New("Mattermost connection not found"))
		return mattermostConnection{}, false
	}
	if err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return mattermostConnection{}, false
	}
	return connection, true
}

// updateMattermostConnection renames a connection or replaces its token. A
// new token must belong to the same account, so earlier approvals and the
// person's expectations stay valid.
func (a *App) updateMattermostConnection(c *gin.Context) {
	connection, ok := a.loadOwnMattermostConnection(c)
	if !ok {
		return
	}
	var request struct {
		Label *string `json:"label"`
		Token *string `json:"token"`
	}
	if !decodeJSON(c, &request) {
		return
	}
	label := connection.Label
	if request.Label != nil {
		label = strings.TrimSpace(*request.Label)
		if label == "" {
			label = connection.Host
		}
		if len([]rune(label)) > 80 {
			writeError(c, http.StatusBadRequest, publicError("invalid_mattermost_label", "The name can be at most 80 characters long."))
			return
		}
	}
	encrypted := connection.encryptedToken
	accountName := connection.AccountName
	tokenReplaced := false
	if request.Token != nil && strings.TrimSpace(*request.Token) != "" {
		token, err := parseMattermostToken(*request.Token)
		if err != nil {
			writeError(c, http.StatusBadRequest, err)
			return
		}
		account, err := a.verifyMattermostCredential(c, connection.BaseURL, token)
		if err != nil {
			writeError(c, http.StatusBadRequest, err)
			return
		}
		if account.ID != connection.accountID {
			writeError(c, http.StatusBadRequest, publicError("mattermost_account_changed", "The new token belongs to @"+account.Username+", not @"+connection.AccountUsername+". Connect that account separately."))
			return
		}
		if encrypted, err = a.Secrets.Encrypt(token); err != nil {
			writeError(c, http.StatusInternalServerError, err)
			return
		}
		accountName, tokenReplaced = account.DisplayName(), true
	}
	item, err := scanMattermostConnection(a.DB.QueryRowContext(c, `
		UPDATE mattermost_connections SET label = $2, encrypted_token = $3, account_name = $4, updated_at = now()
		WHERE id = $1 RETURNING `+mattermostConnectionColumns, connection.ID, label, encrypted, accountName))
	if err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	a.writePlatformAudit(c, "mattermost_connection.updated", "mattermost_connection", &item.ID, gin.H{"host": item.Host, "tokenReplaced": tokenReplaced})
	c.JSON(http.StatusOK, gin.H{"connection": item})
}

func (a *App) deleteMattermostConnection(c *gin.Context) {
	connection, ok := a.loadOwnMattermostConnection(c)
	if !ok {
		return
	}
	if _, err := a.DB.ExecContext(c, `DELETE FROM mattermost_connections WHERE id = $1`, connection.ID); err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	a.writePlatformAudit(c, "mattermost_connection.deleted", "mattermost_connection", &connection.ID, gin.H{"host": connection.Host})
	c.Status(http.StatusNoContent)
}

// recordMattermostConnectionUse updates last_used_at; failures are ignored.
func (a *App) recordMattermostConnectionUse(ctx context.Context, connection mattermostConnection) {
	if a.DB != nil {
		_, _ = a.DB.ExecContext(ctx, `UPDATE mattermost_connections SET last_used_at = now() WHERE id = $1`, connection.ID)
	}
}
