package server

import (
	"database/sql"
	"fmt"
	"net/http"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
)

// Saved prompts ("prompt library"): reusable text that people insert into the
// chat composer. A prompt is private to its owner or shared with the whole
// workspace. Shared prompts can also be edited or removed by workspace admins,
// so a team can curate a common set.

const (
	maxPromptTitle       = 120
	maxPromptDescription = 300
	maxPromptContent     = 20000
)

type savedPrompt struct {
	ID          uuid.UUID `json:"id"`
	Title       string    `json:"title"`
	Description string    `json:"description"`
	Content     string    `json:"content"`
	Visibility  string    `json:"visibility"`
	OwnerID     uuid.UUID `json:"ownerId"`
	OwnerName   string    `json:"ownerName"`
	IsOwner     bool      `json:"isOwner"`
	CanEdit     bool      `json:"canEdit"`
	CreatedAt   time.Time `json:"createdAt"`
	UpdatedAt   time.Time `json:"updatedAt"`
}

type savedPromptInput struct {
	Title       string `json:"title"`
	Description string `json:"description"`
	Content     string `json:"content"`
	Visibility  string `json:"visibility"`
	// The updatedAt the editor started from; a save is refused once the
	// prompt changed in the meantime.
	Revision string `json:"revision"`
}

func (input *savedPromptInput) normalize() error {
	input.Title = strings.TrimSpace(input.Title)
	input.Description = strings.TrimSpace(input.Description)
	input.Content = strings.TrimSpace(input.Content)
	input.Visibility = strings.TrimSpace(input.Visibility)
	if input.Visibility == "" {
		input.Visibility = "private"
	}
	if input.Title == "" || utf8.RuneCountInString(input.Title) > maxPromptTitle {
		return fmt.Errorf("give the prompt a name of up to %d characters", maxPromptTitle)
	}
	if utf8.RuneCountInString(input.Description) > maxPromptDescription {
		return fmt.Errorf("keep the description under %d characters", maxPromptDescription)
	}
	if input.Content == "" || utf8.RuneCountInString(input.Content) > maxPromptContent {
		return fmt.Errorf("the prompt text must contain 1 to %d characters", maxPromptContent)
	}
	if input.Visibility != "private" && input.Visibility != "workspace" {
		return fmt.Errorf("visibility must be private or workspace")
	}
	return nil
}

const savedPromptColumns = `p.id, p.title, p.description, p.content, p.visibility, p.user_id, COALESCE(u.display_name, ''), p.created_at, p.updated_at`

type promptRowScanner interface {
	Scan(dest ...any) error
}

func scanSavedPrompt(row promptRowScanner, userID uuid.UUID, admin bool) (savedPrompt, error) {
	var item savedPrompt
	err := row.Scan(&item.ID, &item.Title, &item.Description, &item.Content, &item.Visibility, &item.OwnerID, &item.OwnerName, &item.CreatedAt, &item.UpdatedAt)
	item.IsOwner = item.OwnerID == userID
	item.CanEdit = item.IsOwner || (admin && item.Visibility == "workspace")
	return item, err
}

func (a *App) loadSavedPrompt(c *gin.Context, id, userID, orgID uuid.UUID) (savedPrompt, error) {
	row := a.DB.QueryRowContext(c, `SELECT `+savedPromptColumns+` FROM prompts p LEFT JOIN users u ON u.id = p.user_id WHERE p.id = $1 AND p.organization_id = $2 AND (p.user_id = $3 OR p.visibility = 'workspace')`, id, orgID, userID)
	return scanSavedPrompt(row, userID, summaryTemplateAdmin(c))
}

func (a *App) listPrompts(c *gin.Context) {
	principal, organizationID, err := workspaceScope(c)
	if err != nil {
		writeError(c, http.StatusBadRequest, err)
		return
	}
	rows, err := a.DB.QueryContext(c, `SELECT `+savedPromptColumns+` FROM prompts p LEFT JOIN users u ON u.id = p.user_id WHERE p.organization_id = $1 AND (p.user_id = $2 OR p.visibility = 'workspace') ORDER BY lower(p.title), p.id LIMIT 500`, organizationID, principal.UserID)
	if err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	defer rows.Close()
	admin := summaryTemplateAdmin(c)
	items := []savedPrompt{}
	for rows.Next() {
		item, err := scanSavedPrompt(rows, principal.UserID, admin)
		if err != nil {
			writeError(c, http.StatusInternalServerError, err)
			return
		}
		items = append(items, item)
	}
	if err = rows.Err(); err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	c.JSON(http.StatusOK, gin.H{"prompts": items})
}

func (a *App) createPrompt(c *gin.Context) {
	principal, organizationID, err := workspaceScope(c)
	if err != nil {
		writeError(c, http.StatusBadRequest, err)
		return
	}
	var input savedPromptInput
	if !decodeJSON(c, &input) {
		return
	}
	if err = input.normalize(); err != nil {
		writeError(c, http.StatusBadRequest, err)
		return
	}
	item := savedPrompt{Title: input.Title, Description: input.Description, Content: input.Content, Visibility: input.Visibility, OwnerID: principal.UserID, IsOwner: true, CanEdit: true}
	err = a.DB.QueryRowContext(c, `INSERT INTO prompts (organization_id, user_id, visibility, title, description, content) VALUES ($1, $2, $3, $4, $5, $6) RETURNING id, created_at, updated_at`, organizationID, principal.UserID, input.Visibility, input.Title, input.Description, input.Content).Scan(&item.ID, &item.CreatedAt, &item.UpdatedAt)
	if err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	c.JSON(http.StatusCreated, gin.H{"prompt": item})
}

func (a *App) updatePrompt(c *gin.Context) {
	principal, organizationID, err := workspaceScope(c)
	if err != nil {
		writeError(c, http.StatusBadRequest, err)
		return
	}
	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		writeError(c, http.StatusBadRequest, fmt.Errorf("invalid prompt id"))
		return
	}
	var input savedPromptInput
	if !decodeJSON(c, &input) {
		return
	}
	if err = input.normalize(); err != nil {
		writeError(c, http.StatusBadRequest, err)
		return
	}
	revision, err := time.Parse(time.RFC3339Nano, input.Revision)
	if err != nil {
		writeError(c, http.StatusBadRequest, fmt.Errorf("reopen the prompt before saving changes"))
		return
	}
	current, err := a.loadSavedPrompt(c, id, principal.UserID, organizationID)
	if err == sql.ErrNoRows {
		writeError(c, http.StatusNotFound, fmt.Errorf("prompt not found"))
		return
	}
	if err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	if !current.CanEdit {
		writeError(c, http.StatusForbidden, fmt.Errorf("only the owner or a workspace admin can change this prompt"))
		return
	}
	if !current.IsOwner && input.Visibility != current.Visibility {
		writeError(c, http.StatusForbidden, fmt.Errorf("only the owner can change who sees this prompt"))
		return
	}
	// The permission rules are repeated in the statement, so a prompt that
	// stopped being shared between the read and the write is not changed.
	err = a.DB.QueryRowContext(c, `UPDATE prompts SET title = $5, description = $6, content = $7, visibility = $8, updated_at = now() WHERE id = $1 AND organization_id = $2 AND (user_id = $3 OR ($4 AND visibility = 'workspace')) AND updated_at = $9 RETURNING updated_at`, id, organizationID, principal.UserID, summaryTemplateAdmin(c), input.Title, input.Description, input.Content, input.Visibility, revision).Scan(&current.UpdatedAt)
	if err == sql.ErrNoRows {
		writeError(c, http.StatusConflict, fmt.Errorf("this prompt was changed elsewhere; reload and try again"))
		return
	}
	if err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	current.Title, current.Description, current.Content, current.Visibility = input.Title, input.Description, input.Content, input.Visibility
	c.JSON(http.StatusOK, gin.H{"prompt": current})
}

func (a *App) deletePrompt(c *gin.Context) {
	principal, organizationID, err := workspaceScope(c)
	if err != nil {
		writeError(c, http.StatusBadRequest, err)
		return
	}
	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		writeError(c, http.StatusBadRequest, fmt.Errorf("invalid prompt id"))
		return
	}
	result, err := a.DB.ExecContext(c, `DELETE FROM prompts WHERE id = $1 AND organization_id = $2 AND (user_id = $3 OR ($4 AND visibility = 'workspace'))`, id, organizationID, principal.UserID, summaryTemplateAdmin(c))
	if err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	if count, _ := result.RowsAffected(); count == 0 {
		writeError(c, http.StatusNotFound, fmt.Errorf("prompt not found or you cannot delete it"))
		return
	}
	c.Status(http.StatusNoContent)
}
