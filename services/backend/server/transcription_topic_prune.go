package server

import (
	"context"
	"database/sql"
	"fmt"
	"strings"
	"time"
	"unicode"

	"github.com/google/uuid"
)

// topicSyncResult is what a sync with the published plan changed.
type topicSyncResult struct {
	Moved    []uuid.UUID // planned slot changed
	Moves    []topicMove // … with the slot before and after
	Removed  []uuid.UUID // no longer on the plan, deleted
	Selected []uuid.UUID // took over the selection of a removed topic
	// RemovedTopics names the removed topics for the session's log.
	RemovedTopics []staleTopic
}

// topicMove is a planned item whose slot the published plan changed.
type topicMove struct {
	ID                 uuid.UUID
	Label, Title       string
	FromStart, FromEnd *time.Time
	ToStart, ToEnd     time.Time
}

// staleTopic is a planned topic as stored, for pruneStaleTopics.
type staleTopic struct {
	ID      uuid.UUID
	Key     string
	Label   string
	Title   string
	StartAt *time.Time
	Starred bool
}

// pruneStaleTopics deletes planned topics of the sitting that the published plan no
// longer lists, because the Bundestag renumbered the item or an older reading of the
// plan keyed it wrongly. A selection first moves to the current item with the same
// title, so it is not lost silently; a selected topic without such an item is kept.
func pruneStaleTopics(ctx context.Context, db *sql.DB, sessionID uuid.UUID, items []planItem) (removed []staleTopic, selected []uuid.UUID, err error) {
	if len(items) == 0 {
		return nil, nil, nil // an empty plan is no reason to drop the agenda
	}
	listed := map[string]bool{}
	for _, it := range items {
		listed[it.Key] = true
	}
	rows, err := db.QueryContext(ctx, `SELECT id, topic_key, label, title, planned_start_at, starred FROM transcription_topics
		WHERE session_id = $1 AND status = 'planned' AND topic_key LIKE $2 ORDER BY sort_order`,
		sessionID, fmt.Sprintf("s%d-%%", items[0].SessionNo))
	if err != nil {
		return nil, nil, err
	}
	var current, stale []staleTopic
	for rows.Next() {
		var t staleTopic
		if err := rows.Scan(&t.ID, &t.Key, &t.Label, &t.Title, &t.StartAt, &t.Starred); err != nil {
			_ = rows.Close()
			return nil, nil, err
		}
		if listed[t.Key] {
			current = append(current, t)
		} else {
			stale = append(stale, t)
		}
	}
	_ = rows.Close()
	if err := rows.Err(); err != nil {
		return nil, nil, err
	}
	for _, old := range stale {
		if old.Starred {
			i := sameTopicByTitle(old, current)
			if i < 0 {
				continue
			}
			if !current[i].Starred {
				if _, err := db.ExecContext(ctx, `UPDATE transcription_topics SET starred = TRUE, updated_at = now() WHERE id = $1`, current[i].ID); err != nil {
					return removed, selected, err
				}
				current[i].Starred = true
				selected = append(selected, current[i].ID)
			}
		}
		result, err := db.ExecContext(ctx, `DELETE FROM transcription_topics WHERE id = $1 AND status = 'planned'`, old.ID)
		if err != nil {
			return removed, selected, err
		}
		if n, _ := result.RowsAffected(); n > 0 {
			removed = append(removed, old)
		}
	}
	return removed, selected, nil
}

// sameTopicByTitle finds the current item a stale topic stood for: one title contains
// the other (older readings carried label fragments such as "ZP 4 …" into the title).
// Among several, the one planned closest to the stale slot wins.
func sameTopicByTitle(old staleTopic, current []staleTopic) int {
	want := normalizeTopicTitle(old.Title)
	best := -1
	var bestGap time.Duration
	for i, c := range current {
		have := normalizeTopicTitle(c.Title)
		if len(have) < 8 || len(want) < 8 || !(strings.Contains(want, have) || strings.Contains(have, want)) {
			continue
		}
		var gap time.Duration
		if old.StartAt != nil && c.StartAt != nil {
			gap = absDuration(old.StartAt.Sub(*c.StartAt))
		}
		if best < 0 || gap < bestGap {
			best, bestGap = i, gap
		}
	}
	return best
}

func normalizeTopicTitle(title string) string {
	return strings.Join(strings.FieldsFunc(strings.ToLower(title), func(r rune) bool {
		return !unicode.IsLetter(r) && !unicode.IsDigit(r)
	}), " ")
}
