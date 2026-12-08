package server

import (
	"context"
	"crypto/sha256"
	"database/sql"
	"encoding/base64"
	"errors"
	"fmt"
	"net/http"
	"net/url"
	"strings"
	"time"

	"github.com/coreos/go-oidc/v3/oidc"
	"github.com/gin-gonic/gin"
	"github.com/google/uuid"

	"justai-backend/auth"
	"justai-backend/middleware"
	"justai-backend/provider"
)

// "Sign in with ChatGPT" for personal endpoints.
//
// OpenAI accepts only a 127.0.0.1 loopback redirect for self-hosted apps, so
// the redirect lands on the computer running the browser, not on this server.
// The person approves the sign-in, copies the address the browser ends up on,
// and pastes it back here; the server then exchanges the code itself. A sign-in
// created by another tool can be imported instead.
//
// Until the endpoint is saved, the encrypted sign-in waits in
// chatgpt_auth_flows. The endpoint form carries only a "chatgpt-flow:<id>"
// handle, never a token.
const (
	chatGPTFlowPrefix   = "chatgpt-flow:"
	chatGPTRedirectURI  = "http://127.0.0.1:1455/auth/callback"
	chatGPTFlowLifetime = time.Hour
)

var errChatGPTDisabled = publicError("feature_disabled", "The ChatGPT plan integration is not enabled on this platform")

func chatGPTFlowHandle(id uuid.UUID) string {
	return chatGPTFlowPrefix + id.String()
}

func parseChatGPTFlowHandle(value string) (uuid.UUID, bool) {
	value = strings.TrimSpace(value)
	if !strings.HasPrefix(value, chatGPTFlowPrefix) {
		return uuid.Nil, false
	}
	id, err := uuid.Parse(strings.TrimPrefix(value, chatGPTFlowPrefix))
	return id, err == nil
}

// chatGPTHostID is this installation's stable ext_agent_host_id. The migration
// creates it; the fallback covers a settings row that predates it.
func (a *App) chatGPTHostID(ctx context.Context) (string, error) {
	var hostID sql.NullString
	if err := a.DB.QueryRowContext(ctx, `SELECT chatgpt_host_id FROM platform_settings WHERE id = TRUE`).Scan(&hostID); err != nil {
		return "", err
	}
	if hostID.Valid && strings.TrimSpace(hostID.String) != "" {
		return hostID.String, nil
	}
	generated := "urn:uuid:" + uuid.NewString()
	if err := a.DB.QueryRowContext(ctx, `UPDATE platform_settings SET chatgpt_host_id = COALESCE(chatgpt_host_id, $1) WHERE id = TRUE RETURNING chatgpt_host_id`, generated).Scan(&hostID); err != nil {
		return "", err
	}
	return hostID.String, nil
}

// startChatGPTSignIn returns the authorization link. Re-signing an existing
// endpoint reuses the client id OpenAI issued for that account.
func (a *App) startChatGPTSignIn(c *gin.Context) {
	var request struct {
		EndpointID string `json:"endpointId"`
	}
	if c.Request.ContentLength > 0 && !decodeJSON(c, &request) {
		return
	}
	principal, _ := middleware.GetPrincipal(c)
	clientID, loginHint := "", ""
	if strings.TrimSpace(request.EndpointID) != "" {
		id, err := uuid.Parse(request.EndpointID)
		if err != nil {
			writeError(c, http.StatusBadRequest, fmt.Errorf("invalid endpointId"))
			return
		}
		current, err := a.getEndpoint(c, id)
		if err != nil || current.ProviderType != provider.ChatGPTProviderType || current.ScopeType != "user" || current.ScopeID == nil || *current.ScopeID != principal.UserID {
			writeError(c, http.StatusNotFound, fmt.Errorf("endpoint not found"))
			return
		}
		if stored, err := a.endpointCredential(c, id); err == nil && stored != "" {
			if record, err := provider.ParseChatGPTCredential(stored); err == nil {
				clientID, loginHint = record.ClientID, record.Email
			}
		}
	}
	hostID, err := a.chatGPTHostID(c)
	if err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	state, _, err := auth.NewOpaqueToken()
	if err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	nonce, _, err := auth.NewOpaqueToken()
	if err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	verifier, _, err := auth.NewOpaqueToken()
	if err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	_, _ = a.DB.ExecContext(c, `DELETE FROM chatgpt_auth_flows WHERE expires_at < now()`)
	var flowID uuid.UUID
	if err := a.DB.QueryRowContext(c, `INSERT INTO chatgpt_auth_flows (user_id, state, code_verifier, nonce, redirect_uri, client_id, expires_at) VALUES ($1, $2, $3, $4, $5, NULLIF($6, ''), $7) RETURNING id`,
		principal.UserID, state, verifier, nonce, chatGPTRedirectURI, clientID, time.Now().Add(chatGPTFlowLifetime)).Scan(&flowID); err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	challenge := sha256.Sum256([]byte(verifier))
	query := url.Values{}
	if clientID == "" {
		query.Set("client_id", provider.ChatGPTRegistrationID)
		query.Set("agent_name_hint", provider.ChatGPTAgentName)
	} else {
		query.Set("client_id", clientID)
		if loginHint != "" {
			query.Set("login_hint", loginHint)
		}
	}
	query.Set("ext_agent_host_id", hostID)
	query.Set("response_type", "code")
	query.Set("redirect_uri", chatGPTRedirectURI)
	query.Set("scope", provider.ChatGPTScopes)
	query.Set("resource", provider.ChatGPTResource)
	query.Set("state", state)
	query.Set("nonce", nonce)
	query.Set("code_challenge_method", "S256")
	query.Set("code_challenge", base64.RawURLEncoding.EncodeToString(challenge[:]))
	c.Header("Cache-Control", "no-store")
	c.JSON(http.StatusOK, gin.H{
		"flowId":           flowID,
		"authorizationUrl": provider.ChatGPTAuthorizeURL + "?" + query.Encode(),
		"redirectUri":      chatGPTRedirectURI,
		"expiresAt":        time.Now().Add(chatGPTFlowLifetime),
	})
}

// completeChatGPTSignIn takes the pasted loopback address and exchanges its
// authorization code.
func (a *App) completeChatGPTSignIn(c *gin.Context) {
	var request struct {
		FlowID      string `json:"flowId"`
		CallbackURL string `json:"callbackUrl"`
	}
	if !decodeJSON(c, &request) {
		return
	}
	principal, _ := middleware.GetPrincipal(c)
	flowID, err := uuid.Parse(strings.TrimSpace(request.FlowID))
	if err != nil {
		writeError(c, http.StatusBadRequest, fmt.Errorf("invalid flowId"))
		return
	}
	params, err := chatGPTCallbackParams(request.CallbackURL)
	if err != nil {
		writeError(c, http.StatusBadRequest, err)
		return
	}
	if denied := params.Get("error"); denied != "" {
		_, _ = a.DB.ExecContext(c, `DELETE FROM chatgpt_auth_flows WHERE id = $1 AND user_id = $2`, flowID, principal.UserID)
		if denied == "access_denied" {
			writeError(c, http.StatusBadRequest, publicError("chatgpt_access_denied", "The ChatGPT sign-in was cancelled."))
			return
		}
		writeError(c, http.StatusBadRequest, publicError("chatgpt_sign_in_failed", "ChatGPT sign-in failed: "+firstNonEmptyString(params.Get("error_description"), denied)))
		return
	}
	code, state := params.Get("code"), params.Get("state")
	if code == "" || state == "" {
		writeError(c, http.StatusBadRequest, publicError("chatgpt_callback_invalid", "Paste the complete address from the browser; it contains code= and state=."))
		return
	}
	var verifier, nonce, redirectURI string
	var storedClientID sql.NullString
	var completed bool
	err = a.DB.QueryRowContext(c, `SELECT code_verifier, nonce, redirect_uri, client_id, credential_ciphertext IS NOT NULL FROM chatgpt_auth_flows WHERE id = $1 AND user_id = $2 AND state = $3 AND expires_at > now()`, flowID, principal.UserID, state).Scan(&verifier, &nonce, &redirectURI, &storedClientID, &completed)
	if errors.Is(err, sql.ErrNoRows) {
		writeError(c, http.StatusBadRequest, publicError("chatgpt_flow_expired", "This sign-in link has expired or belongs to another attempt. Start the ChatGPT sign-in again."))
		return
	}
	if err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	if completed {
		writeError(c, http.StatusConflict, publicError("chatgpt_flow_used", "This sign-in was already completed."))
		return
	}
	clientID := strings.TrimSpace(params.Get("client_id"))
	if clientID == "" || clientID == provider.ChatGPTRegistrationID {
		clientID = storedClientID.String
	}
	if clientID == "" {
		writeError(c, http.StatusBadRequest, publicError("chatgpt_callback_invalid", "The pasted address has no client_id. Paste the complete address from the browser."))
		return
	}
	exchangeContext, cancel := context.WithTimeout(c, 45*time.Second)
	defer cancel()
	token, err := provider.ExchangeChatGPTCode(exchangeContext, clientID, code, verifier, redirectURI)
	if err != nil {
		_, _ = a.DB.ExecContext(c, `DELETE FROM chatgpt_auth_flows WHERE id = $1`, flowID)
		writeError(c, http.StatusBadRequest, publicError("chatgpt_sign_in_failed", "ChatGPT sign-in failed: "+err.Error()+". Start the sign-in again."))
		return
	}
	hostID, err := a.chatGPTHostID(c)
	if err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	record := provider.ChatGPTCredential{Issuer: provider.ChatGPTIssuer, ClientID: clientID, ExtAgentHostID: hostID}
	record.Apply(token, time.Now())
	if !containsScope(record.Scopes, provider.ChatGPTPlanScope) {
		_, _ = a.DB.ExecContext(c, `DELETE FROM chatgpt_auth_flows WHERE id = $1`, flowID)
		writeError(c, http.StatusBadRequest, publicError("chatgpt_plan_not_granted", "ChatGPT did not grant plan usage for this sign-in. Approve plan usage when signing in."))
		return
	}
	if record.IDToken != "" {
		subject, email, err := verifyChatGPTIDToken(exchangeContext, record.IDToken, clientID, nonce)
		if err != nil {
			_, _ = a.DB.ExecContext(c, `DELETE FROM chatgpt_auth_flows WHERE id = $1`, flowID)
			writeError(c, http.StatusBadRequest, publicError("chatgpt_id_token_invalid", "The ChatGPT sign-in could not be verified. Start the sign-in again."))
			return
		}
		record.Subject, record.Email = subject, email
	}
	if err := a.storeChatGPTFlowRecord(c, flowID, record); err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	c.Header("Cache-Control", "no-store")
	c.JSON(http.StatusOK, chatGPTSignInResult(flowID, record))
}

// importChatGPTSignIn accepts a sign-in record created by another tool for the
// same account, as described for self-hosted VMs. It is refreshed at once, so
// this installation owns the rotating refresh token from now on.
func (a *App) importChatGPTSignIn(c *gin.Context) {
	var request struct {
		Record string `json:"record"`
	}
	if !decodeJSON(c, &request) {
		return
	}
	principal, _ := middleware.GetPrincipal(c)
	record, err := provider.ParseChatGPTCredential(request.Record)
	if err != nil {
		writeError(c, http.StatusBadRequest, publicError("chatgpt_record_invalid", err.Error()))
		return
	}
	hostID, err := a.chatGPTHostID(c)
	if err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	// Keep this installation's host id; a copied laptop id must not overwrite it.
	record.ExtAgentHostID = hostID
	refreshContext, cancel := context.WithTimeout(c, 45*time.Second)
	defer cancel()
	record, err = provider.RefreshChatGPTCredential(refreshContext, record, time.Now())
	if err != nil {
		writeError(c, http.StatusBadRequest, publicError("chatgpt_record_invalid", "The ChatGPT sign-in could not be refreshed: "+err.Error()))
		return
	}
	state, _, err := auth.NewOpaqueToken()
	if err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	var flowID uuid.UUID
	if err := a.DB.QueryRowContext(c, `INSERT INTO chatgpt_auth_flows (user_id, state, code_verifier, nonce, redirect_uri, client_id, expires_at) VALUES ($1, $2, '', '', '', $3, $4) RETURNING id`,
		principal.UserID, state, record.ClientID, time.Now().Add(chatGPTFlowLifetime)).Scan(&flowID); err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	if err := a.storeChatGPTFlowRecord(c, flowID, record); err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	c.Header("Cache-Control", "no-store")
	c.JSON(http.StatusOK, chatGPTSignInResult(flowID, record))
}

func chatGPTSignInResult(flowID uuid.UUID, record provider.ChatGPTCredential) gin.H {
	return gin.H{
		"credential": chatGPTFlowHandle(flowID),
		"email":      record.Email,
		"scopes":     record.Scopes,
	}
}

func (a *App) storeChatGPTFlowRecord(ctx context.Context, flowID uuid.UUID, record provider.ChatGPTCredential) error {
	encoded, err := record.Encode()
	if err != nil {
		return err
	}
	sealed, err := a.Secrets.Encrypt(encoded)
	if err != nil {
		return err
	}
	_, err = a.DB.ExecContext(ctx, `UPDATE chatgpt_auth_flows SET credential_ciphertext = $2, expires_at = $3 WHERE id = $1`, flowID, sealed, time.Now().Add(chatGPTFlowLifetime))
	return err
}

func chatGPTCallbackParams(raw string) (url.Values, error) {
	raw = strings.TrimSpace(raw)
	if raw == "" {
		return nil, publicError("chatgpt_callback_invalid", "Paste the address the browser shows after approving the ChatGPT sign-in.")
	}
	if index := strings.Index(raw, "?"); index >= 0 {
		raw = raw[index+1:]
	}
	if index := strings.Index(raw, "#"); index >= 0 {
		raw = raw[:index]
	}
	params, err := url.ParseQuery(raw)
	if err != nil {
		return nil, publicError("chatgpt_callback_invalid", "The pasted address could not be read.")
	}
	return params, nil
}

func verifyChatGPTIDToken(ctx context.Context, idToken, clientID, nonce string) (string, string, error) {
	ctx = oidc.ClientContext(ctx, provider.ChatGPTHTTPClient())
	discovered, err := oidc.NewProvider(ctx, provider.ChatGPTIssuer)
	if err != nil {
		return "", "", err
	}
	token, err := discovered.Verifier(&oidc.Config{ClientID: clientID}).Verify(ctx, idToken)
	if err != nil {
		return "", "", err
	}
	if nonce != "" && token.Nonce != nonce {
		return "", "", fmt.Errorf("ID token nonce does not match")
	}
	var claims struct {
		Email string `json:"email"`
	}
	_ = token.Claims(&claims)
	return token.Subject, claims.Email, nil
}

// chatGPTFlowCredential returns the encrypted sign-in waiting in a flow that
// belongs to userID.
func (a *App) chatGPTFlowCredential(ctx context.Context, userID uuid.UUID, handle string) (uuid.UUID, []byte, error) {
	flowID, ok := parseChatGPTFlowHandle(handle)
	if !ok {
		return uuid.Nil, nil, publicError("chatgpt_sign_in_required", "Sign in with ChatGPT before saving this endpoint.")
	}
	var sealed []byte
	err := a.DB.QueryRowContext(ctx, `SELECT credential_ciphertext FROM chatgpt_auth_flows WHERE id = $1 AND user_id = $2 AND expires_at > now() AND credential_ciphertext IS NOT NULL`, flowID, userID).Scan(&sealed)
	if errors.Is(err, sql.ErrNoRows) {
		return uuid.Nil, nil, publicError("chatgpt_flow_expired", "The ChatGPT sign-in has expired. Sign in with ChatGPT again.")
	}
	if err != nil {
		return uuid.Nil, nil, err
	}
	return flowID, sealed, nil
}

// chatGPTFlowAccessToken resolves a pending sign-in for the endpoint check,
// refreshing it in place when needed.
func (a *App) chatGPTFlowAccessToken(ctx context.Context, userID uuid.UUID, handle string) (string, error) {
	flowID, _, err := a.chatGPTFlowCredential(ctx, userID, handle)
	if err != nil {
		return "", err
	}
	return a.refreshedChatGPTToken(ctx, `SELECT credential_ciphertext FROM chatgpt_auth_flows WHERE id = $1 FOR UPDATE`, `UPDATE chatgpt_auth_flows SET credential_ciphertext = $2 WHERE id = $1`, flowID)
}

// chatGPTEndpointAccessToken returns a valid access token for a saved
// endpoint. Refresh tokens rotate and may be used only once, so the refresh
// runs under a row lock: replicas serialize on it and the second one finds the
// token the first one stored.
func (a *App) chatGPTEndpointAccessToken(ctx context.Context, id uuid.UUID) (string, error) {
	return a.refreshedChatGPTToken(ctx, `SELECT credential_ciphertext FROM endpoint_settings WHERE id = $1 FOR UPDATE`, `UPDATE endpoint_settings SET credential_ciphertext = $2, updated_at = updated_at WHERE id = $1`, id)
}

func (a *App) refreshedChatGPTToken(ctx context.Context, selectForUpdate, update string, id uuid.UUID) (string, error) {
	read := func(row interface{ Scan(...any) error }) (provider.ChatGPTCredential, error) {
		var sealed []byte
		if err := row.Scan(&sealed); err != nil {
			return provider.ChatGPTCredential{}, err
		}
		if len(sealed) == 0 {
			return provider.ChatGPTCredential{}, publicError("chatgpt_sign_in_required", "This ChatGPT endpoint is not signed in. Sign in with ChatGPT again.")
		}
		plain, err := a.Secrets.Decrypt(sealed)
		if err != nil {
			return provider.ChatGPTCredential{}, fmt.Errorf("could not decrypt endpoint credential")
		}
		record, err := provider.ParseChatGPTCredential(plain)
		if err != nil {
			return record, publicError("chatgpt_sign_in_required", "This endpoint has no usable ChatGPT sign-in. Sign in with ChatGPT again.")
		}
		return record, nil
	}
	unlocked := strings.TrimSuffix(selectForUpdate, " FOR UPDATE")
	record, err := read(a.DB.QueryRowContext(ctx, unlocked, id))
	if err != nil {
		return "", err
	}
	if !record.NeedsRefresh(time.Now()) {
		return record.AccessToken, nil
	}
	transaction, err := a.DB.BeginTx(ctx, nil)
	if err != nil {
		return "", err
	}
	defer transaction.Rollback()
	record, err = read(transaction.QueryRowContext(ctx, selectForUpdate, id))
	if err != nil {
		return "", err
	}
	if !record.NeedsRefresh(time.Now()) {
		return record.AccessToken, transaction.Commit()
	}
	refreshContext, cancel := context.WithTimeout(ctx, 30*time.Second)
	defer cancel()
	record, err = provider.RefreshChatGPTCredential(refreshContext, record, time.Now())
	if err != nil {
		var authErr *provider.ChatGPTAuthError
		if errors.As(err, &authErr) && authErr.Reauthenticate {
			return "", publicError("chatgpt_sign_in_expired", authErr.Error())
		}
		return "", err
	}
	encoded, err := record.Encode()
	if err != nil {
		return "", err
	}
	sealed, err := a.Secrets.Encrypt(encoded)
	if err != nil {
		return "", err
	}
	if _, err := transaction.ExecContext(ctx, update, id, sealed); err != nil {
		return "", err
	}
	if err := transaction.Commit(); err != nil {
		return "", err
	}
	return record.AccessToken, nil
}

func containsScope(scopes []string, wanted string) bool {
	for _, scope := range scopes {
		if scope == wanted {
			return true
		}
	}
	return false
}

// authorizeChatGPTEndpoint allows ChatGPT endpoints only as the signed-in
// person's own endpoint: a ChatGPT plan belongs to one person and is not shared
// with a workspace or the whole platform.
func (a *App) authorizeChatGPTEndpoint(c *gin.Context, scopeType string, scopeID any, principal middleware.Principal) (int, error) {
	if !a.platformCapabilityEnabled(c, "chatgpt") {
		return http.StatusForbidden, errChatGPTDisabled
	}
	owner := scopeIDUUID(scopeID)
	if scopeType != "user" || owner == nil || *owner != principal.UserID {
		return http.StatusBadRequest, publicError("chatgpt_personal_only", "A ChatGPT plan can only be connected as your own personal endpoint.")
	}
	return http.StatusOK, nil
}

func chatGPTErrorStatus(err error) int {
	var exposed PublicError
	if errors.As(err, &exposed) {
		return http.StatusBadRequest
	}
	return http.StatusInternalServerError
}

// discardChatGPTFlow removes a finished sign-in once its record is saved on an
// endpoint.
func (a *App) discardChatGPTFlow(ctx context.Context, flowID uuid.UUID) {
	if flowID == uuid.Nil {
		return
	}
	_, _ = a.DB.ExecContext(ctx, `DELETE FROM chatgpt_auth_flows WHERE id = $1`, flowID)
}
