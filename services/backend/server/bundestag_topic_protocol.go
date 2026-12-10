package server

import (
	"context"
	"database/sql"
	"errors"
	"net/http"
	"slices"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"github.com/lib/pq"
)

// protocolTopicKey resolves a recorded agenda item against the published text.
func protocolTopicKey(p plenaryProtocol, topic protocolItem) string {
	var matches, titles, labels []string
	normalize := func(value string) string {
		return strings.ToLower(strings.Join(strings.Fields(value), " "))
	}
	for i, item := range p.Items {
		if _, _, ok := p.itemBounds(i); !ok {
			continue
		}
		sameKind := topic.Kind == item.Kind
		overlap := 0
		if sameKind {
			for _, number := range topic.Numbers {
				if slices.Contains(item.Numbers, number) {
					overlap++
				}
			}
		}
		sameNumbers := overlap > 0 && overlap == len(topic.Numbers) && overlap == len(item.Numbers)
		sameTitle := topic.Title != "" && normalize(topic.Title) == normalize(item.Title)
		if sameTitle && (overlap > 0 || len(topic.Numbers) == 0) {
			titles = append(titles, item.Key)
		}
		if sameNumbers {
			matches = append(matches, item.Key)
			if topic.Label != "" && normalize(topic.Label) == normalize(item.Label) {
				labels = append(labels, item.Key)
			}
		}
	}
	if len(titles) == 1 {
		return titles[0]
	}
	if len(labels) == 1 {
		return labels[0]
	}
	if len(matches) == 1 {
		return matches[0]
	}
	return ""
}

// getTopicProtocol resolves the official counterpart of a derived topic transcript.
func (a *App) getTopicProtocol(c *gin.Context) {
	sessionID, ok := a.authorizedProtocolSession(c, accessView)
	if !ok {
		return
	}
	var parentID uuid.UUID
	var topic protocolItem
	var numbers pq.Int64Array
	err := a.DB.QueryRowContext(c, `SELECT t.session_id, t.kind, t.label, t.numbers, t.title
		FROM transcription_topics t WHERE t.transcript_session_id = $1
		AND NOT EXISTS (SELECT 1 FROM transcription_protocol_imports p WHERE p.session_id = t.session_id)
		LIMIT 1`, sessionID).Scan(&parentID, &topic.Kind, &topic.Label, &numbers, &topic.Title)
	if errors.Is(err, sql.ErrNoRows) {
		c.JSON(http.StatusOK, gin.H{"available": false})
		return
	}
	if err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	for _, number := range numbers {
		topic.Numbers = append(topic.Numbers, int(number))
	}
	term, number, err := a.recordedSitting(c, parentID)
	if errors.Is(err, errNoSitting) {
		c.JSON(http.StatusOK, gin.H{"available": false})
		return
	}
	if err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	ctx, cancel := context.WithTimeout(c, 45*time.Second)
	defer cancel()
	p, err := a.loadPlenaryProtocol(ctx, term, number)
	if errors.Is(err, errProtocolNotPublished) {
		c.JSON(http.StatusOK, gin.H{"available": false})
		return
	}
	if err != nil {
		writeProtocolError(c, err)
		return
	}
	if p.Wahlperiode != term || p.Number != number {
		writeError(c, http.StatusBadGateway, publicError("protocol_mismatch", "the Bundestag returned the protocol of another sitting"))
		return
	}
	key := protocolTopicKey(p, topic)
	if key == "" {
		c.JSON(http.StatusOK, gin.H{"available": false})
		return
	}
	c.JSON(http.StatusOK, gin.H{"available": true, "wahlperiode": term, "number": number, "topicKey": key})
}
