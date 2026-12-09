package server

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"net/http"
	"net/url"
	"sort"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"github.com/lib/pq"

	"justai-backend/gitprovider"
	"justai-backend/middleware"
	"justai-backend/provider"
)

// Git connections give the git_* chat tools read access to GitHub or GitLab.
// A personal connection belongs to one person in one workspace and may be
// limited to some repositories. A workspace connection is managed by the
// workspace's owners and admins and shared with all members, but only for the
// repositories listed on it.

const (
	gitScopePersonal         = "personal"
	gitScopeWorkspace        = "workspace"
	maxPersonalGitConnection = 10
	maxWorkspaceGitConnects  = 25
	maxGitRepositories       = 100
	gitUsageRetentionDays    = 90
)

type gitConnection struct {
	ID           uuid.UUID `json:"id"`
	Scope        string    `json:"scope"`
	Provider     string    `json:"provider"`
	BaseURL      string    `json:"baseUrl"`
	Host         string    `json:"host"`
	Label        string    `json:"label"`
	AccountLogin string    `json:"accountLogin"`
	AccountName  string    `json:"accountName,omitempty"`
	Repositories []string  `json:"repositories"`
	// AllowWrites lets the chat make changes with this personal connection,
	// each one after the owner approves it.
	AllowWrites bool       `json:"allowWrites"`
	LastUsedAt  *time.Time `json:"lastUsedAt,omitempty"`
	CreatedAt   time.Time  `json:"createdAt"`
	UpdatedAt   time.Time  `json:"updatedAt"`
	// CanManage tells the client whether the viewer may edit or remove it.
	CanManage bool `json:"canManage"`

	userID         uuid.UUID
	encryptedToken []byte
}

// covers reports how well a connection matches a repository: 2 when the
// repository is listed on it, 1 when the connection is unrestricted, 0 when
// it may not be used for that repository.
func (connection gitConnection) covers(repository string) int {
	if len(connection.Repositories) == 0 {
		if connection.Scope == gitScopeWorkspace {
			return 0
		}
		return 1
	}
	lower := strings.ToLower(repository)
	for _, allowed := range connection.Repositories {
		if allowed == lower {
			return 2
		}
	}
	return 0
}

type gitConnectionRequest struct {
	Scope        string   `json:"scope"`
	Provider     string   `json:"provider"`
	BaseURL      string   `json:"baseUrl"`
	Token        string   `json:"token"`
	Label        string   `json:"label"`
	Repositories []string `json:"repositories"`
	AllowWrites  bool     `json:"allowWrites"`
}

type updateGitConnectionRequest struct {
	Label        *string   `json:"label"`
	Token        *string   `json:"token"`
	Repositories *[]string `json:"repositories"`
	AllowWrites  *bool     `json:"allowWrites"`
}

func gitHost(baseURL string) string {
	if parsed, err := url.Parse(baseURL); err == nil && parsed.Host != "" {
		return strings.ToLower(parsed.Host) + strings.TrimRight(parsed.EscapedPath(), "/")
	}
	return baseURL
}

// gitHTTPClient applies the deployment's outbound policy. Private addresses
// are allowed only for the connection's own host and only when the operator
// allows private targets, which a GitLab on the company network needs.
func (a *App) gitHTTPClient(baseURL string) *http.Client {
	return provider.SafeHTTPClientForOrigin(30*time.Second, a.Config.AllowPrivate, baseURL)
}

func (a *App) gitClient(connection gitConnection) (*gitprovider.Client, error) {
	token, err := a.Secrets.Decrypt(connection.encryptedToken)
	if err != nil {
		return nil, fmt.Errorf("the stored access token of %q could not be read; it has to be reconnected", connection.Label)
	}
	return gitprovider.New(gitprovider.Connection{
		Provider: gitprovider.Provider(connection.Provider),
		BaseURL:  connection.BaseURL,
		Token:    token,
		Login:    connection.AccountLogin,
	}, a.gitHTTPClient(connection.BaseURL)), nil
}

// normalizeGitRepositories validates, lower-cases, de-duplicates and sorts a
// repository list for a provider.
func normalizeGitRepositories(providerName gitprovider.Provider, values []string) ([]string, error) {
	seen := map[string]bool{}
	result := make([]string, 0, len(values))
	for _, value := range values {
		if strings.TrimSpace(value) == "" {
			continue
		}
		repository, err := gitprovider.ValidateRepository(providerName, value)
		if err != nil {
			return nil, err
		}
		repository = strings.ToLower(repository)
		if !seen[repository] {
			seen[repository] = true
			result = append(result, repository)
		}
	}
	if len(result) > maxGitRepositories {
		return nil, fmt.Errorf("a connection can list at most %d repositories", maxGitRepositories)
	}
	sort.Strings(result)
	return result, nil
}

const gitConnectionColumns = `id, scope, COALESCE(user_id, '00000000-0000-0000-0000-000000000000'::uuid), provider, base_url, label, account_login, account_name, repositories, allow_writes, encrypted_token, last_used_at, created_at, updated_at`

func scanGitConnection(scanner interface{ Scan(...any) error }) (gitConnection, error) {
	var item gitConnection
	var lastUsed sql.NullTime
	if err := scanner.Scan(&item.ID, &item.Scope, &item.userID, &item.Provider, &item.BaseURL, &item.Label, &item.AccountLogin, &item.AccountName, pq.Array(&item.Repositories), &item.AllowWrites, &item.encryptedToken, &lastUsed, &item.CreatedAt, &item.UpdatedAt); err != nil {
		return item, err
	}
	if item.Repositories == nil {
		item.Repositories = []string{}
	}
	item.LastUsedAt = optionalTime(lastUsed)
	item.Host = gitHost(item.BaseURL)
	return item, nil
}

// availableGitConnections returns the person's own connections first, then
// the workspace's shared ones.
func (a *App) availableGitConnections(ctx context.Context, userID, organizationID uuid.UUID) ([]gitConnection, error) {
	if a.DB == nil || userID == uuid.Nil || organizationID == uuid.Nil {
		return nil, nil
	}
	rows, err := a.DB.QueryContext(ctx, `
		SELECT `+gitConnectionColumns+` FROM git_connections
		WHERE organization_id = $2 AND ((scope = 'personal' AND user_id = $1) OR scope = 'workspace')
		ORDER BY CASE scope WHEN 'personal' THEN 0 ELSE 1 END, created_at, id`, userID, organizationID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	result := make([]gitConnection, 0)
	for rows.Next() {
		item, err := scanGitConnection(rows)
		if err != nil {
			return nil, err
		}
		result = append(result, item)
	}
	return result, rows.Err()
}

func canManageWorkspaceGit(c *gin.Context) bool {
	principal, _ := middleware.GetPrincipal(c)
	role := middleware.GetOrganizationRole(c)
	return principal.PlatformAdmin || role == "owner" || role == "admin"
}

func (a *App) canManageGitConnection(c *gin.Context, connection gitConnection) bool {
	principal, _ := middleware.GetPrincipal(c)
	if connection.Scope == gitScopeWorkspace {
		return canManageWorkspaceGit(c)
	}
	return connection.userID == principal.UserID
}

func (a *App) listGitConnections(c *gin.Context) {
	principal, _ := middleware.GetPrincipal(c)
	organizationID, _ := middleware.GetOrganizationID(c)
	connections, err := a.availableGitConnections(c, principal.UserID, organizationID)
	if err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	personal := make([]gitConnection, 0)
	workspace := make([]gitConnection, 0)
	for _, connection := range connections {
		connection.CanManage = a.canManageGitConnection(c, connection)
		if connection.Scope == gitScopeWorkspace {
			workspace = append(workspace, connection)
		} else {
			personal = append(personal, connection)
		}
	}
	c.JSON(http.StatusOK, gin.H{"personal": personal, "workspace": workspace, "canManageWorkspace": canManageWorkspaceGit(c)})
}

type gitCredentialInput struct {
	provider gitprovider.Provider
	baseURL  string
	token    string
}

func parseGitCredential(rawProvider, rawBaseURL, rawToken string) (gitCredentialInput, error) {
	providerName := gitprovider.Provider(strings.ToLower(strings.TrimSpace(rawProvider)))
	baseURL, err := gitprovider.NormalizeBaseURL(providerName, rawBaseURL)
	if err != nil {
		return gitCredentialInput{}, publicError("invalid_git_host", err.Error())
	}
	token := strings.TrimSpace(rawToken)
	if token == "" || len(token) > 1024 || strings.ContainsAny(token, " \r\n\t") {
		return gitCredentialInput{}, publicError("invalid_git_token", "Paste an access token.")
	}
	return gitCredentialInput{provider: providerName, baseURL: baseURL, token: token}, nil
}

func (a *App) verifyGitCredential(ctx context.Context, input gitCredentialInput) (*gitprovider.Client, gitprovider.Account, error) {
	verifyContext, cancel := context.WithTimeout(ctx, 20*time.Second)
	defer cancel()
	client := gitprovider.New(gitprovider.Connection{Provider: input.provider, BaseURL: input.baseURL, Token: input.token}, a.gitHTTPClient(input.baseURL))
	account, err := client.Viewer(verifyContext)
	if err != nil {
		return nil, gitprovider.Account{}, publicError("git_verification_failed", "The token could not be verified: "+err.Error())
	}
	return client, account, nil
}

// discoverGitRepositories lists what a token can see, so a person can pick
// the repositories to allow. It takes either a new token or a stored
// connection the viewer manages.
func (a *App) discoverGitRepositories(c *gin.Context) {
	var request struct {
		ConnectionID string `json:"connectionId"`
		Provider     string `json:"provider"`
		BaseURL      string `json:"baseUrl"`
		Token        string `json:"token"`
	}
	if !decodeJSON(c, &request) {
		return
	}
	var client *gitprovider.Client
	var account gitprovider.Account
	if strings.TrimSpace(request.ConnectionID) != "" {
		connection, ok := a.loadManagedGitConnection(c, request.ConnectionID)
		if !ok {
			return
		}
		var err error
		if client, err = a.gitClient(connection); err != nil {
			writeError(c, http.StatusBadRequest, publicError("git_token_unreadable", err.Error()))
			return
		}
		account = gitprovider.Account{Login: connection.AccountLogin, Name: connection.AccountName}
	} else {
		input, err := parseGitCredential(request.Provider, request.BaseURL, request.Token)
		if err != nil {
			writeError(c, http.StatusBadRequest, err)
			return
		}
		if client, account, err = a.verifyGitCredential(c, input); err != nil {
			writeError(c, http.StatusBadRequest, err)
			return
		}
	}
	listContext, cancel := context.WithTimeout(c, 30*time.Second)
	defer cancel()
	repositories, err := client.ListRepositories(listContext, "", 100)
	if err != nil {
		writeError(c, http.StatusBadRequest, publicError("git_discovery_failed", "The repositories could not be listed: "+err.Error()))
		return
	}
	c.JSON(http.StatusOK, gin.H{"account": account, "repositories": repositories})
}

// createGitConnection verifies the token against the host and stores it.
func (a *App) createGitConnection(c *gin.Context) {
	principal, _ := middleware.GetPrincipal(c)
	organizationID, _ := middleware.GetOrganizationID(c)
	if organizationID == uuid.Nil {
		writeError(c, http.StatusBadRequest, publicError("organization_required", "Open a workspace before connecting a Git account."))
		return
	}
	var request gitConnectionRequest
	if !decodeJSON(c, &request) {
		return
	}
	scope := strings.ToLower(strings.TrimSpace(request.Scope))
	if scope == "" {
		scope = gitScopePersonal
	}
	if scope != gitScopePersonal && scope != gitScopeWorkspace {
		writeError(c, http.StatusBadRequest, publicError("invalid_git_scope", "The scope must be personal or workspace."))
		return
	}
	if scope == gitScopeWorkspace && !canManageWorkspaceGit(c) {
		writeError(c, http.StatusForbidden, publicError("workspace_admin_required", "Only workspace owners and admins can share a Git connection with the workspace."))
		return
	}
	input, err := parseGitCredential(request.Provider, request.BaseURL, request.Token)
	if err != nil {
		writeError(c, http.StatusBadRequest, err)
		return
	}
	repositories, err := normalizeGitRepositories(input.provider, request.Repositories)
	if err != nil {
		writeError(c, http.StatusBadRequest, publicError("invalid_git_repositories", err.Error()))
		return
	}
	if scope == gitScopeWorkspace && len(repositories) == 0 {
		writeError(c, http.StatusBadRequest, publicError("git_repositories_required", "Choose the repositories this connection shares with the workspace."))
		return
	}
	if scope == gitScopeWorkspace && request.AllowWrites {
		writeError(c, http.StatusBadRequest, publicError("git_writes_personal_only", "Shared connections can only read. Changes are made with your own Git account."))
		return
	}
	label := strings.TrimSpace(request.Label)
	if label == "" {
		label = gitHost(input.baseURL)
	}
	if len([]rune(label)) > 80 {
		writeError(c, http.StatusBadRequest, publicError("invalid_git_label", "The name can be at most 80 characters long."))
		return
	}
	var count int
	var limit int
	if scope == gitScopeWorkspace {
		limit = maxWorkspaceGitConnects
		err = a.DB.QueryRowContext(c, `SELECT COUNT(*) FROM git_connections WHERE organization_id = $1 AND scope = 'workspace'`, organizationID).Scan(&count)
	} else {
		limit = maxPersonalGitConnection
		err = a.DB.QueryRowContext(c, `SELECT COUNT(*) FROM git_connections WHERE organization_id = $1 AND scope = 'personal' AND user_id = $2`, organizationID, principal.UserID).Scan(&count)
	}
	if err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	if count >= limit {
		writeError(c, http.StatusConflict, publicError("git_connection_limit", fmt.Sprintf("There can be at most %d connections here. Remove one you no longer need.", limit)))
		return
	}
	_, account, err := a.verifyGitCredential(c, input)
	if err != nil {
		writeError(c, http.StatusBadRequest, err)
		return
	}
	encrypted, err := a.Secrets.Encrypt(input.token)
	if err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	var owner any
	if scope == gitScopePersonal {
		owner = principal.UserID
	}
	item, err := scanGitConnection(a.DB.QueryRowContext(c, `
		INSERT INTO git_connections (organization_id, scope, user_id, created_by, provider, base_url, label, account_login, account_name, encrypted_token, repositories, allow_writes)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
		RETURNING `+gitConnectionColumns,
		organizationID, scope, owner, principal.UserID, string(input.provider), input.baseURL, label, account.Login, account.Name, encrypted, pq.Array(repositories), request.AllowWrites))
	if err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	item.CanManage = true
	a.writePlatformAudit(c, "git_connection.created", "git_connection", &item.ID, gin.H{"scope": scope, "provider": item.Provider, "host": item.Host, "repositories": repositories, "allowWrites": item.AllowWrites})
	c.JSON(http.StatusCreated, gin.H{"connection": item})
}

// loadManagedGitConnection loads a connection in the current workspace that
// the viewer may manage, writing the error response otherwise.
func (a *App) loadManagedGitConnection(c *gin.Context, rawID string) (gitConnection, bool) {
	organizationID, _ := middleware.GetOrganizationID(c)
	connectionID, err := uuid.Parse(strings.TrimSpace(rawID))
	if err != nil {
		writeError(c, http.StatusBadRequest, fmt.Errorf("invalid connection id"))
		return gitConnection{}, false
	}
	connection, err := scanGitConnection(a.DB.QueryRowContext(c, `SELECT `+gitConnectionColumns+` FROM git_connections WHERE id = $1 AND organization_id = $2`, connectionID, organizationID))
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			writeError(c, http.StatusNotFound, errors.New("git connection not found"))
		} else {
			writeError(c, http.StatusInternalServerError, err)
		}
		return gitConnection{}, false
	}
	if !a.canManageGitConnection(c, connection) {
		// Another person's personal connection stays invisible.
		if connection.Scope == gitScopePersonal {
			writeError(c, http.StatusNotFound, errors.New("git connection not found"))
		} else {
			writeError(c, http.StatusForbidden, publicError("workspace_admin_required", "Only workspace owners and admins can change shared Git connections."))
		}
		return gitConnection{}, false
	}
	return connection, true
}

// updateGitConnection renames a connection, changes its repositories or
// replaces its token (which must belong to the same host).
func (a *App) updateGitConnection(c *gin.Context) {
	connection, ok := a.loadManagedGitConnection(c, c.Param("id"))
	if !ok {
		return
	}
	var request updateGitConnectionRequest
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
			writeError(c, http.StatusBadRequest, publicError("invalid_git_label", "The name can be at most 80 characters long."))
			return
		}
	}
	repositories := connection.Repositories
	if request.Repositories != nil {
		normalized, err := normalizeGitRepositories(gitprovider.Provider(connection.Provider), *request.Repositories)
		if err != nil {
			writeError(c, http.StatusBadRequest, publicError("invalid_git_repositories", err.Error()))
			return
		}
		if connection.Scope == gitScopeWorkspace && len(normalized) == 0 {
			writeError(c, http.StatusBadRequest, publicError("git_repositories_required", "A shared connection needs at least one repository. Remove the connection instead."))
			return
		}
		repositories = normalized
	}
	allowWrites := connection.AllowWrites
	if request.AllowWrites != nil {
		if *request.AllowWrites && connection.Scope == gitScopeWorkspace {
			writeError(c, http.StatusBadRequest, publicError("git_writes_personal_only", "Shared connections can only read. Changes are made with your own Git account."))
			return
		}
		allowWrites = *request.AllowWrites
	}
	encrypted := connection.encryptedToken
	accountLogin, accountName := connection.AccountLogin, connection.AccountName
	tokenReplaced := false
	if request.Token != nil && strings.TrimSpace(*request.Token) != "" {
		input, err := parseGitCredential(connection.Provider, connection.BaseURL, *request.Token)
		if err != nil {
			writeError(c, http.StatusBadRequest, err)
			return
		}
		_, account, err := a.verifyGitCredential(c, input)
		if err != nil {
			writeError(c, http.StatusBadRequest, err)
			return
		}
		if encrypted, err = a.Secrets.Encrypt(input.token); err != nil {
			writeError(c, http.StatusInternalServerError, err)
			return
		}
		accountLogin, accountName, tokenReplaced = account.Login, account.Name, true
	}
	item, err := scanGitConnection(a.DB.QueryRowContext(c, `
		UPDATE git_connections
		SET label = $2, repositories = $3, encrypted_token = $4, account_login = $5, account_name = $6, allow_writes = $7, updated_at = now()
		WHERE id = $1
		RETURNING `+gitConnectionColumns,
		connection.ID, label, pq.Array(repositories), encrypted, accountLogin, accountName, allowWrites))
	if err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	item.CanManage = true
	a.writePlatformAudit(c, "git_connection.updated", "git_connection", &item.ID, gin.H{"scope": item.Scope, "host": item.Host, "repositories": repositories, "tokenReplaced": tokenReplaced, "allowWrites": allowWrites})
	c.JSON(http.StatusOK, gin.H{"connection": item})
}

func (a *App) deleteGitConnection(c *gin.Context) {
	connection, ok := a.loadManagedGitConnection(c, c.Param("id"))
	if !ok {
		return
	}
	if _, err := a.DB.ExecContext(c, `DELETE FROM git_connections WHERE id = $1`, connection.ID); err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	a.writePlatformAudit(c, "git_connection.deleted", "git_connection", &connection.ID, gin.H{"scope": connection.Scope, "host": connection.Host})
	c.Status(http.StatusNoContent)
}

type gitConnectionUse struct {
	UserName   string    `json:"userName"`
	Tool       string    `json:"tool"`
	Repository string    `json:"repository,omitempty"`
	UsedAt     time.Time `json:"usedAt"`
}

// listGitConnectionUsage shows who used a shared connection recently.
func (a *App) listGitConnectionUsage(c *gin.Context) {
	connection, ok := a.loadManagedGitConnection(c, c.Param("id"))
	if !ok {
		return
	}
	rows, err := a.DB.QueryContext(c, `
		SELECT COALESCE(NULLIF(u.display_name, ''), u.email, ''), gu.tool, gu.repository, gu.used_at
		FROM git_connection_usage gu
		LEFT JOIN users u ON u.id = gu.user_id
		WHERE gu.connection_id = $1
		ORDER BY gu.used_at DESC, gu.id DESC
		LIMIT 100`, connection.ID)
	if err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	defer rows.Close()
	uses := make([]gitConnectionUse, 0)
	for rows.Next() {
		var use gitConnectionUse
		if err := rows.Scan(&use.UserName, &use.Tool, &use.Repository, &use.UsedAt); err != nil {
			writeError(c, http.StatusInternalServerError, err)
			return
		}
		uses = append(uses, use)
	}
	if err := rows.Err(); err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	c.JSON(http.StatusOK, gin.H{"uses": uses, "retentionDays": gitUsageRetentionDays})
}

// recordGitConnectionUse updates last_used_at and, for shared connections,
// logs who used it. Failures are ignored: they must not break the answer.
func (a *App) recordGitConnectionUse(ctx context.Context, connection gitConnection, userID uuid.UUID, tool, repository string) {
	if a.DB == nil {
		return
	}
	_, _ = a.DB.ExecContext(ctx, `UPDATE git_connections SET last_used_at = now() WHERE id = $1`, connection.ID)
	if connection.Scope != gitScopeWorkspace {
		return
	}
	_, _ = a.DB.ExecContext(ctx, `INSERT INTO git_connection_usage (connection_id, user_id, tool, repository) VALUES ($1, $2, $3, $4)`, connection.ID, userID, tool, repository)
	_, _ = a.DB.ExecContext(ctx, `DELETE FROM git_connection_usage WHERE connection_id = $1 AND used_at < now() - make_interval(days => $2)`, connection.ID, gitUsageRetentionDays)
}

type gitMentionRepository struct {
	Name     string `json:"name"`
	Host     string `json:"host"`
	URL      string `json:"url"`
	Private  bool   `json:"private,omitempty"`
	SharedBy string `json:"sharedBy,omitempty"`
}

// listGitMentionRepositories lists the repositories the chat can read, for
// the composer's "@" menu: the ones listed on connections, plus the most
// recently active ones of unrestricted personal accounts.
func (a *App) listGitMentionRepositories(c *gin.Context) {
	principal, _ := middleware.GetPrincipal(c)
	organizationID, _ := middleware.GetOrganizationID(c)
	connections, err := a.availableGitConnections(c, principal.UserID, organizationID)
	if err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	result := make([]gitMentionRepository, 0)
	seen := map[string]bool{}
	add := func(item gitMentionRepository) {
		key := item.Host + "/" + strings.ToLower(item.Name)
		if !seen[key] {
			seen[key] = true
			result = append(result, item)
		}
	}
	for _, connection := range connections {
		base := strings.TrimRight(connection.BaseURL, "/")
		if len(connection.Repositories) > 0 {
			sharedBy := ""
			if connection.Scope == gitScopeWorkspace {
				sharedBy = connection.Label
			}
			for _, repository := range connection.Repositories {
				add(gitMentionRepository{Name: repository, Host: connection.Host, URL: base + "/" + repository, SharedBy: sharedBy})
			}
			continue
		}
		client, err := a.gitClient(connection)
		if err != nil {
			continue
		}
		listContext, cancel := context.WithTimeout(c, 10*time.Second)
		repositories, err := client.ListRepositories(listContext, "", 50)
		cancel()
		if err != nil {
			continue
		}
		for _, repository := range repositories {
			add(gitMentionRepository{Name: repository.Name, Host: connection.Host, URL: repository.URL, Private: repository.Private})
		}
	}
	c.JSON(http.StatusOK, gin.H{"connected": len(connections) > 0, "repositories": result})
}
