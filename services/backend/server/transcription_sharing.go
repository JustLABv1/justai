package server

import (
	"fmt"
	"net/http"
	"net/mail"
	"strings"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"

	"justai-backend/middleware"
)

// Sharing a transcription: the owner sets what the workspace may do with it and invites
// people by email, each with a role. Only the owner changes this.

type transcriptionMember struct {
	Email       string     `json:"email"`
	Role        string     `json:"role"`
	UserID      *uuid.UUID `json:"userId,omitempty"`
	Name        string     `json:"name,omitempty"`
	InWorkspace bool       `json:"inWorkspace"`
	// Pending: no account uses this address yet; the invitation applies once one does.
	Pending bool `json:"pending"`
}

type transcriptionSharing struct {
	WorkspaceAccess string                `json:"workspaceAccess"`
	WorkspaceName   string                `json:"workspaceName"`
	Members         []transcriptionMember `json:"members"`
}

func (a *App) loadTranscriptionSharing(c *gin.Context, sessionID uuid.UUID) (transcriptionSharing, error) {
	sharing := transcriptionSharing{Members: []transcriptionMember{}}
	if err := a.DB.QueryRowContext(c, `SELECT s.workspace_access, o.name FROM transcription_sessions s JOIN organizations o ON o.id = s.organization_id WHERE s.id = $1`, sessionID).
		Scan(&sharing.WorkspaceAccess, &sharing.WorkspaceName); err != nil {
		return sharing, err
	}
	rows, err := a.DB.QueryContext(c, `SELECT m.email, m.role, u.id, COALESCE(u.display_name, ''),
			EXISTS (SELECT 1 FROM organization_members om WHERE om.organization_id = s.organization_id AND om.user_id = u.id)
		FROM transcription_members m
		JOIN transcription_sessions s ON s.id = m.session_id
		LEFT JOIN users u ON lower(u.email) = m.email AND u.status = 'active'
		WHERE m.session_id = $1 ORDER BY m.created_at, m.email`, sessionID)
	if err != nil {
		return sharing, err
	}
	defer rows.Close()
	for rows.Next() {
		var member transcriptionMember
		var userID uuid.NullUUID
		if err := rows.Scan(&member.Email, &member.Role, &userID, &member.Name, &member.InWorkspace); err != nil {
			return sharing, err
		}
		if userID.Valid {
			member.UserID = &userID.UUID
		} else {
			member.Pending = true
		}
		sharing.Members = append(sharing.Members, member)
	}
	return sharing, rows.Err()
}

func (a *App) writeTranscriptionSharing(c *gin.Context, sessionID uuid.UUID) {
	sharing, err := a.loadTranscriptionSharing(c, sessionID)
	if err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	c.JSON(http.StatusOK, sharing)
}

// getTranscriptionSharing: GET /transcription/sessions/:id/sharing
func (a *App) getTranscriptionSharing(c *gin.Context) {
	sessionID, ok := a.authorizedSessionParam(c)
	if !ok {
		return
	}
	a.writeTranscriptionSharing(c, sessionID)
}

// updateTranscriptionSharing: PUT /transcription/sessions/:id/sharing {workspaceAccess}
func (a *App) updateTranscriptionSharing(c *gin.Context) {
	sessionID, ok := a.authorizedSessionParam(c)
	if !ok {
		return
	}
	var request struct {
		WorkspaceAccess string `json:"workspaceAccess"`
	}
	if !decodeJSON(c, &request) {
		return
	}
	access, valid := workspaceAccessValue(request.WorkspaceAccess)
	if !valid {
		writeError(c, http.StatusBadRequest, fmt.Errorf("workspaceAccess must be none, view or edit"))
		return
	}
	if _, err := a.DB.ExecContext(c, `UPDATE transcription_sessions SET workspace_access = $2, updated_at = now() WHERE id = $1`, sessionID, access); err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	a.writeTranscriptionSharing(c, sessionID)
}

// memberRole checks a role sent by the client; empty means "view".
func memberRole(value string) (string, bool) {
	switch value {
	case "":
		return accessView, true
	case accessView, accessEdit:
		return value, true
	}
	return "", false
}

// normalizeMemberEmail accepts "Ada <ada@example.com>" and plain addresses.
func normalizeMemberEmail(raw string) (string, bool) {
	address, err := mail.ParseAddress(strings.TrimSpace(raw))
	if err != nil {
		return "", false
	}
	return strings.ToLower(address.Address), true
}

// inviteTranscriptionMembers: POST /transcription/sessions/:id/members {emails, role}.
// Any address can be invited: members of the workspace, people with an account in
// another workspace, and people who have no account yet.
func (a *App) inviteTranscriptionMembers(c *gin.Context) {
	sessionID, ok := a.authorizedSessionParam(c)
	if !ok {
		return
	}
	var request struct {
		Emails []string `json:"emails"`
		Role   string   `json:"role"`
	}
	if !decodeJSON(c, &request) {
		return
	}
	role, valid := memberRole(request.Role)
	if !valid || len(request.Emails) == 0 || len(request.Emails) > 50 {
		writeError(c, http.StatusBadRequest, fmt.Errorf("provide between 1 and 50 addresses and the role view or edit"))
		return
	}
	var ownerEmail string
	if err := a.DB.QueryRowContext(c, `SELECT lower(u.email) FROM transcription_sessions s JOIN users u ON u.id = s.user_id WHERE s.id = $1`, sessionID).Scan(&ownerEmail); err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	emails := make([]string, 0, len(request.Emails))
	for _, raw := range request.Emails {
		email, valid := normalizeMemberEmail(raw)
		if !valid {
			writeError(c, http.StatusBadRequest, fmt.Errorf("%q is not a valid email address", strings.TrimSpace(raw)))
			return
		}
		if email != ownerEmail {
			emails = append(emails, email)
		}
	}
	principal, _ := middleware.GetPrincipal(c)
	tx, err := a.DB.BeginTx(c, nil)
	if err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	defer tx.Rollback()
	for _, email := range emails {
		// Inviting someone again changes their role.
		if _, err := tx.ExecContext(c, `INSERT INTO transcription_members (session_id, email, role, invited_by) VALUES ($1, $2, $3, $4)
			ON CONFLICT (session_id, email) DO UPDATE SET role = EXCLUDED.role`, sessionID, email, role, principal.UserID); err != nil {
			writeError(c, http.StatusInternalServerError, err)
			return
		}
	}
	if err := tx.Commit(); err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	a.writeTranscriptionSharing(c, sessionID)
}

// updateTranscriptionMember: PATCH /transcription/sessions/:id/members/:email {role}
func (a *App) updateTranscriptionMember(c *gin.Context) {
	sessionID, ok := a.authorizedSessionParam(c)
	if !ok {
		return
	}
	var request struct {
		Role string `json:"role"`
	}
	if !decodeJSON(c, &request) {
		return
	}
	role, valid := memberRole(request.Role)
	email, validEmail := normalizeMemberEmail(c.Param("email"))
	if !valid || !validEmail {
		writeError(c, http.StatusBadRequest, fmt.Errorf("a valid address and the role view or edit are required"))
		return
	}
	result, err := a.DB.ExecContext(c, `UPDATE transcription_members SET role = $3 WHERE session_id = $1 AND email = $2`, sessionID, email, role)
	if err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	if n, _ := result.RowsAffected(); n == 0 {
		writeError(c, http.StatusNotFound, fmt.Errorf("this person was not invited"))
		return
	}
	a.writeTranscriptionSharing(c, sessionID)
}

// removeTranscriptionMember: DELETE /transcription/sessions/:id/members/:email
func (a *App) removeTranscriptionMember(c *gin.Context) {
	sessionID, ok := a.authorizedSessionParam(c)
	if !ok {
		return
	}
	email, valid := normalizeMemberEmail(c.Param("email"))
	if !valid {
		writeError(c, http.StatusBadRequest, fmt.Errorf("a valid address is required"))
		return
	}
	if _, err := a.DB.ExecContext(c, `DELETE FROM transcription_members WHERE session_id = $1 AND email = $2`, sessionID, email); err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	a.writeTranscriptionSharing(c, sessionID)
}
