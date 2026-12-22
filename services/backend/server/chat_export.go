package server

import (
	"context"
	"encoding/json"
	"fmt"
	"mime"
	"net/http"
	"regexp"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"

	"justai-backend/middleware"
)

const maxChatExportBytes = 4 * 1024 * 1024

type chatExportEntry struct {
	Role        string
	Text        string
	Attachments []string
	Sources     []chatExportSource
	// Document is the canvas content this answer shows in the chat.
	Document string
}

type chatExportSource struct{ Title, URL string }

type chatExportLabels struct{ user, exported, attachments, sources, document string }

func chatExportLabelsFor(language string) chatExportLabels {
	if strings.HasPrefix(strings.ToLower(language), "de") {
		return chatExportLabels{"Du", "Exportiert am", "Anhänge", "Quellen", "Canvas"}
	}
	return chatExportLabels{"You", "Exported on", "Attachments", "Sources", "Canvas"}
}

// exportConversation returns the whole chat, not only the part a browser
// loads. Of a chat with several branches it writes the newest one, which is
// also the one the chat opens with.
func (a *App) exportConversation(c *gin.Context) {
	conversationID, err := a.authorizeConversation(c, c.Param("id"))
	if err != nil {
		writeError(c, http.StatusNotFound, fmt.Errorf("conversation not found"))
		return
	}
	format := c.DefaultQuery("format", "md")
	if format != "md" && format != "pdf" {
		writeError(c, http.StatusBadRequest, fmt.Errorf("format must be md or pdf"))
		return
	}
	principal, _ := middleware.GetPrincipal(c)
	organizationID, _ := middleware.GetOrganizationID(c)
	var title string
	if err := a.DB.QueryRowContext(c, `SELECT title FROM conversations WHERE id = $1`, conversationID).Scan(&title); err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	entries, err := a.chatExportEntries(c, conversationID, organizationID, principal.UserID)
	if err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	if len(entries) == 0 {
		writeError(c, http.StatusBadRequest, fmt.Errorf("the conversation has no messages yet"))
		return
	}
	date := time.Now().In(a.userTimeZone(c, principal.UserID)).Format("02.01.2006, 15:04")
	body := chatExportMarkdown(entries, chatExportLabelsFor(c.Query("lang")), date)
	if len(body) > maxChatExportBytes {
		writeError(c, http.StatusRequestEntityTooLarge, fmt.Errorf("the conversation is too long to export"))
		return
	}
	data, contentType := []byte("# "+title+"\n\n"+body), "text/markdown; charset=utf-8"
	if format == "pdf" {
		contentType = generatedPDFMimeType
		if data, err = renderGeneratedPDF(title, body); err != nil {
			writeError(c, http.StatusInternalServerError, err)
			return
		}
	}
	c.Header("Cache-Control", "no-store")
	c.Header("Content-Disposition", mime.FormatMediaType("attachment", map[string]string{"filename": "chat." + format}))
	c.Data(http.StatusOK, contentType, data)
}

func (a *App) chatExportEntries(ctx context.Context, conversationID, organizationID, userID uuid.UUID) ([]chatExportEntry, error) {
	head, err := a.conversationHead(ctx, conversationID)
	if err != nil {
		return nil, err
	}
	headID, _ := assistantUIParentUUID(head)
	stored, err := a.conversationBranchMessages(ctx, conversationID, headID)
	if err != nil {
		return nil, err
	}
	allowed := a.authorizedAssistantUICitationKeys(ctx, organizationID, userID)
	entries := make([]chatExportEntry, 0, len(stored))
	shownIn := map[string]int{}
	for _, item := range stored {
		entry, canvasID, ok := chatExportEntryFrom(item, allowed)
		if !ok {
			continue
		}
		entries = append(entries, entry)
		if canvasID != "" {
			shownIn[canvasID] = len(entries) - 1
		}
	}
	// Like the chat, the newest answer about a document shows it.
	for id, index := range shownIn {
		if document, err := a.readCanvas(ctx, conversationID, userID, id); err == nil && len(document.History) > 0 {
			entries[index].Document = document.History[len(document.History)-1].Text
		}
	}
	return entries, nil
}

var chatMentionPattern = regexp.MustCompile(`:(?:mcp|git|knowledge|transcription|note)(?:\[([^\]]*)\](?:\{[^}]*\})?|\{label="?([^"}]*)"?[^}]*\})`)

func chatExportEntryFrom(item storedChatMessage, allowed map[string]struct{}) (chatExportEntry, string, bool) {
	if item.Role != "user" && item.Role != "assistant" {
		return chatExportEntry{}, "", false
	}
	entry := chatExportEntry{Role: item.Role, Text: strings.TrimSpace(item.Content)}
	if item.Role == "user" {
		entry.Text = chatMentionPattern.ReplaceAllString(entry.Text, "@$1$2")
	}
	canvasID := ""
	var message map[string]any
	if json.Unmarshal(item.UIMessage, &message) == nil {
		filterAssistantUISourceParts(message, allowed)
		if metadata, ok := message["metadata"].(map[string]any); ok {
			canvasID, _ = metadata["canvasId"].(string)
		}
		parts, _ := message["parts"].([]any)
		seen := map[string]bool{}
		for _, raw := range parts {
			part, _ := raw.(map[string]any)
			switch part["type"] {
			case "file":
				if name, _ := part["filename"].(string); name != "" {
					entry.Attachments = append(entry.Attachments, name)
				}
			case "source-url", "source-document":
				source := chatExportSource{}
				source.Title, _ = part["title"].(string)
				source.URL, _ = part["url"].(string)
				if !strings.HasPrefix(source.URL, "http") {
					source.URL = ""
				}
				if source.Title == "" {
					source.Title = source.URL
				}
				if key := source.Title + source.URL; key != "" && !seen[key] {
					seen[key] = true
					entry.Sources = append(entry.Sources, source)
				}
			}
		}
	}
	return entry, canvasID, entry.Text != "" || canvasID != "" || len(entry.Attachments) > 0
}

func chatExportMarkdown(entries []chatExportEntry, labels chatExportLabels, date string) string {
	var out strings.Builder
	fmt.Fprintf(&out, "%s %s\n", labels.exported, date)
	for _, entry := range entries {
		name := "JustAI"
		if entry.Role == "user" {
			name = labels.user
		}
		fmt.Fprintf(&out, "\n## %s\n", name)
		if entry.Text != "" {
			fmt.Fprintf(&out, "\n%s\n", closeOpenFence(entry.Text))
		}
		if entry.Document != "" {
			fmt.Fprintf(&out, "\n**%s**\n\n%s\n", labels.document, closeOpenFence(entry.Document))
		}
		if len(entry.Attachments) > 0 {
			fmt.Fprintf(&out, "\n%s: %s\n", labels.attachments, strings.Join(entry.Attachments, ", "))
		}
		if len(entry.Sources) > 0 {
			fmt.Fprintf(&out, "\n%s:\n\n", labels.sources)
			for _, source := range entry.Sources {
				line := strings.Join(strings.Fields(source.Title), " ")
				if source.URL != "" && source.URL != source.Title {
					line += " – " + source.URL
				}
				fmt.Fprintf(&out, "- %s\n", line)
			}
		}
	}
	return out.String()
}

// closeOpenFence ends a code block that a cut-off answer left open, so it does
// not swallow the messages after it.
func closeOpenFence(text string) string {
	text = strings.TrimSpace(text)
	if canvasFenceOpen(text) {
		text += "\n```"
	}
	return text
}
