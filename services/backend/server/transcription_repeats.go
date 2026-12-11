package server

import (
	"context"
	"fmt"
	"net/http"
	"strings"
	"unicode"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"github.com/lib/pq"

	"justai-backend/middleware"
)

// Repeated lines: when a capture decoded audio twice, the transcript says the same
// words again a few seconds later. The owner reviews the suspects and hides them.

const (
	repeatWindowMs  = 20000 // how far back a repeated line's words are looked for
	repeatMinWords  = 4     // shorter lines repeat by nature ("Vielen Dank.")
	repeatThreshold = 0.8   // share of a line's word triples already said just before
)

const eventRepeatsHidden = "repeats_hidden" // count, restored

type repeatLine struct {
	ID      uuid.UUID
	Text    string
	StartMs int64
}

type repeatCandidate struct {
	SegmentID  uuid.UUID `json:"segmentId"`
	Text       string    `json:"text"`
	StartMs    int64     `json:"startMs"`
	RepeatOfID uuid.UUID `json:"repeatOfId"`
	RepeatOf   string    `json:"repeatOf"`
	Score      float64   `json:"score"`
}

func repeatWords(text string) []string {
	return strings.FieldsFunc(strings.ToLower(text), func(r rune) bool { return !unicode.IsLetter(r) && !unicode.IsNumber(r) })
}

func wordTriples(words []string) []string {
	if len(words) < 3 {
		return nil
	}
	out := make([]string, 0, len(words)-2)
	for i := 0; i+3 <= len(words); i++ {
		out = append(out, words[i]+" "+words[i+1]+" "+words[i+2])
	}
	return out
}

// findRepeats returns lines (in order) whose words were nearly all said in the lines of
// the window before. A line found as a repeat does not count as the original of a later
// one, so a doubled stretch is reported once.
func findRepeats(lines []repeatLine) []repeatCandidate {
	var out []repeatCandidate
	repeated := map[int]bool{}
	start := 0
	for i, line := range lines {
		words := repeatWords(line.Text)
		if len(words) < repeatMinWords {
			continue
		}
		for start < i && lines[start].StartMs < line.StartMs-repeatWindowMs {
			start++
		}
		said := map[string]int{} // triple -> line it was said in
		var window []string
		var owners []int
		for j := start; j < i; j++ {
			if repeated[j] {
				continue
			}
			for _, w := range repeatWords(lines[j].Text) {
				window = append(window, w)
				owners = append(owners, j)
			}
		}
		for k := 0; k+3 <= len(window); k++ {
			said[window[k]+" "+window[k+1]+" "+window[k+2]] = owners[k]
		}
		triples := wordTriples(words)
		hits := 0
		votes := map[int]int{}
		for _, t := range triples {
			if j, ok := said[t]; ok {
				hits++
				votes[j]++
			}
		}
		score := float64(hits) / float64(len(triples))
		if score < repeatThreshold {
			continue
		}
		best, bestVotes := -1, 0
		for j, v := range votes {
			if v > bestVotes || (v == bestVotes && j < best) {
				best, bestVotes = j, v
			}
		}
		repeated[i] = true
		out = append(out, repeatCandidate{SegmentID: line.ID, Text: line.Text, StartMs: line.StartMs, RepeatOfID: lines[best].ID, RepeatOf: lines[best].Text, Score: score})
	}
	return out
}

func (a *App) authorizeRepeats(c *gin.Context) (uuid.UUID, bool) {
	principal, _ := middleware.GetPrincipal(c)
	sessionID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		writeError(c, http.StatusBadRequest, fmt.Errorf("invalid session id"))
		return uuid.Nil, false
	}
	if err := a.authorizeTranscriptionAccess(c, sessionID, principal.UserID, accessEdit); err != nil {
		writeError(c, http.StatusNotFound, err)
		return uuid.Nil, false
	}
	return sessionID, true
}

// listRepeats: GET /transcription/sessions/:id/repeats lists suspected repeats and how
// many lines are hidden as repeats already.
func (a *App) listRepeats(c *gin.Context) {
	sessionID, ok := a.authorizeRepeats(c)
	if !ok {
		return
	}
	lines, err := a.repeatLines(c, sessionID)
	if err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	var hidden int
	if err := a.DB.QueryRowContext(c, `SELECT COUNT(*) FROM transcription_segments WHERE session_id = $1 AND hidden_reason = 'repeat'`, sessionID).Scan(&hidden); err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	candidates := findRepeats(lines)
	if candidates == nil {
		candidates = []repeatCandidate{}
	}
	c.JSON(http.StatusOK, gin.H{"candidates": candidates, "hidden": hidden, "lines": len(lines)})
}

func (a *App) repeatLines(ctx context.Context, sessionID uuid.UUID) ([]repeatLine, error) {
	rows, err := a.DB.QueryContext(ctx, `SELECT id, COALESCE(NULLIF(edited_text, ''), text), start_offset_ms FROM transcription_segments WHERE session_id = $1 AND canonical ORDER BY start_offset_ms, created_at`, sessionID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var lines []repeatLine
	for rows.Next() {
		var line repeatLine
		if err := rows.Scan(&line.ID, &line.Text, &line.StartMs); err != nil {
			return nil, err
		}
		lines = append(lines, line)
	}
	return lines, rows.Err()
}

// hideRepeats: POST /transcription/sessions/:id/repeats {"segmentIds": [...]} hides the
// chosen lines; {"restore": true} brings every hidden repeat back.
func (a *App) hideRepeats(c *gin.Context) {
	principal, _ := middleware.GetPrincipal(c)
	organizationID, _ := middleware.GetOrganizationID(c)
	sessionID, ok := a.authorizeRepeats(c)
	if !ok {
		return
	}
	var request struct {
		SegmentIDs []uuid.UUID `json:"segmentIds"`
		Restore    bool        `json:"restore"`
	}
	if !decodeJSON(c, &request) {
		return
	}
	var query string
	args := []any{sessionID}
	if request.Restore {
		query = `UPDATE transcription_segments SET canonical = TRUE, hidden_reason = '', updated_at = now() WHERE session_id = $1 AND hidden_reason = 'repeat'`
	} else {
		if len(request.SegmentIDs) == 0 || len(request.SegmentIDs) > 5000 {
			writeError(c, http.StatusBadRequest, fmt.Errorf("choose between 1 and 5000 lines"))
			return
		}
		query = `UPDATE transcription_segments SET canonical = FALSE, hidden_reason = 'repeat', updated_at = now() WHERE session_id = $1 AND canonical AND id = ANY($2::uuid[])`
		args = append(args, pq.Array(request.SegmentIDs))
	}
	result, err := a.DB.ExecContext(c, query, args...)
	if err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	n, _ := result.RowsAffected()
	if n > 0 {
		a.Live.logEventBy(sessionID, principal.UserID, eventRepeatsHidden, ginData{"count": n, "restored": request.Restore})
		a.auditTranscriptionControl(principal.UserID, organizationID, sessionID, "transcription.repeats_hidden", map[string]any{"count": n, "restored": request.Restore})
		a.Live.broadcast(sessionID, "transcription.segments.reloaded", ginData{"sessionId": sessionID})
	}
	c.JSON(http.StatusOK, gin.H{"changed": n})
}
