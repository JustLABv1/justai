package server

import (
	"context"
	"fmt"
	"log/slog"
	"net/http"
	"sort"
	"strings"
	"sync"
	"sync/atomic"
	"time"
	"unicode/utf8"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"github.com/lib/pq"

	"justai-backend/middleware"
)

// The agenda index makes past debates findable by topic or speaker. Every protocol
// read anywhere is indexed on the way; a background pass fills in the rest, newest
// sittings first, a few protocols at a time so the Bundestag servers are not hammered.

const (
	protocolIndexInterval  = 30 * time.Minute
	protocolIndexBatch     = 25
	protocolIndexPause     = time.Second
	protocolIndexRetry     = 24 * time.Hour // a protocol that failed to read is tried again after a day
	protocolSearchLimit    = 60
	protocolSearchMinRunes = 3
	// protocolParserVersion goes up when the reader of the protocol format changes in
	// a way the index shows; older entries are indexed again.
	protocolParserVersion = 2
)

// protocolItemSpeakers lists the people who spoke under each agenda item, without the
// chair, who presides over every item.
func protocolItemSpeakers(p plenaryProtocol) [][]string {
	out := make([][]string, len(p.Items))
	seen := make([]map[int]bool, len(p.Items))
	for _, line := range p.Lines {
		if line.Item < 0 || line.Speaker < 0 {
			continue
		}
		speaker := p.Speakers[line.Speaker]
		if protocolChairName.MatchString(speaker.Role + " " + speaker.Name) {
			continue
		}
		if seen[line.Item] == nil {
			seen[line.Item] = map[int]bool{}
		}
		if !seen[line.Item][line.Speaker] {
			seen[line.Item][line.Speaker] = true
			out[line.Item] = append(out[line.Item], speaker.displayName())
		}
	}
	return out
}

// indexPlenaryProtocol stores a protocol's agenda items in the index.
func (a *App) indexPlenaryProtocol(ctx context.Context, p plenaryProtocol) error {
	if a.DB == nil || p.Wahlperiode == 0 || p.Number == 0 {
		return nil
	}
	tx, err := a.DB.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	if _, err := tx.ExecContext(ctx, `INSERT INTO bundestag_protocol_index (wahlperiode, sitting_no, sitting_date, source_url, status, indexed_at, parser_version) VALUES ($1, $2, $3, $4, 'indexed', now(), $5)
		ON CONFLICT (wahlperiode, sitting_no) DO UPDATE SET sitting_date = EXCLUDED.sitting_date, source_url = EXCLUDED.source_url, status = 'indexed', indexed_at = now(), parser_version = EXCLUDED.parser_version`,
		p.Wahlperiode, p.Number, p.StartAt.In(protocolLocation).Format("2006-01-02"), p.sourceURL(), protocolParserVersion); err != nil {
		return err
	}
	if _, err := tx.ExecContext(ctx, `DELETE FROM bundestag_protocol_items WHERE wahlperiode = $1 AND sitting_no = $2`, p.Wahlperiode, p.Number); err != nil {
		return err
	}
	speakers := protocolItemSpeakers(p)
	for i, item := range p.Items {
		if _, _, ok := p.itemBounds(i); !ok {
			continue
		}
		names := speakers[i]
		if names == nil {
			names = []string{}
		}
		search := foldKeyword(item.Label + " " + item.Title + " " + strings.Join(names, " "))
		if _, err := tx.ExecContext(ctx, `INSERT INTO bundestag_protocol_items (wahlperiode, sitting_no, item_key, sort_order, kind, label, title, speeches, speakers, search_text) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
			p.Wahlperiode, p.Number, item.Key, i, item.Kind, item.Label, item.Title, item.Speeches, pq.Array(names), search); err != nil {
			return err
		}
	}
	return tx.Commit()
}

// indexProtocolQuietly indexes a protocol that was read for another purpose.
func (a *App) indexProtocolQuietly(ctx context.Context, p plenaryProtocol) {
	if err := a.indexPlenaryProtocol(ctx, p); err != nil {
		slog.Warn("protocol index failed", "wahlperiode", p.Wahlperiode, "sitting", p.Number, "error", err)
	}
}

// ---- background ----

var (
	protocolIndexRunning atomic.Bool
	protocolIndexLast    struct {
		sync.Mutex
		at time.Time
	}
)

// runProtocolIndexSoon fills the index every half hour, in the background.
func (a *App) runProtocolIndexSoon() {
	protocolIndexLast.Lock()
	due := time.Since(protocolIndexLast.at) >= protocolIndexInterval
	if due {
		protocolIndexLast.at = time.Now()
	}
	protocolIndexLast.Unlock()
	if !due || !protocolIndexRunning.CompareAndSwap(false, true) {
		return
	}
	go func() {
		defer protocolIndexRunning.Store(false)
		ctx, cancel := context.WithTimeout(context.Background(), 15*time.Minute)
		defer cancel()
		// While the Bundestag features are off nothing is fetched from bundestag.de.
		if !a.platformCapabilityEnabled(ctx, "bundestag") {
			return
		}
		a.runProtocolIndex(ctx)
		a.runProtocolLinks(ctx)
	}()
}

// runProtocolIndex indexes the next batch of listed protocols that are not indexed yet.
func (a *App) runProtocolIndex(ctx context.Context) {
	if a.DB == nil {
		return
	}
	known := map[[2]int]bool{}
	rows, err := a.DB.QueryContext(ctx, `SELECT wahlperiode, sitting_no FROM bundestag_protocol_index WHERE (status = 'indexed' AND parser_version >= $2) OR (status = 'failed' AND indexed_at > now() - $1 * interval '1 second')`, protocolIndexRetry.Seconds(), protocolParserVersion)
	if err != nil {
		return
	}
	for rows.Next() {
		var term, number int
		if rows.Scan(&term, &number) == nil {
			known[[2]int{term, number}] = true
		}
	}
	rows.Close()
	budget := protocolIndexBatch
	for _, term := range protocolTerms() {
		sittings, err := a.listProtocolSittings(ctx, term)
		if err != nil {
			continue
		}
		for _, sitting := range sittings {
			if budget == 0 || ctx.Err() != nil {
				return
			}
			if known[[2]int{term, sitting.Number}] {
				continue
			}
			budget--
			p, err := a.loadPlenaryProtocol(ctx, term, sitting.Number)
			if err == nil {
				// A fresh download is indexed on the way; one served from the cache is not.
				a.indexProtocolQuietly(ctx, p)
			} else {
				// Remember the failure so the next pass moves on; it is retried later.
				_, _ = a.DB.ExecContext(ctx, `INSERT INTO bundestag_protocol_index (wahlperiode, sitting_no, sitting_date, source_url, status, indexed_at) VALUES ($1, $2, NULLIF($3, '')::date, $4, 'failed', now())
					ON CONFLICT (wahlperiode, sitting_no) DO UPDATE SET status = 'failed', indexed_at = now()`, term, sitting.Number, sitting.Date, sitting.URL)
			}
			select {
			case <-ctx.Done():
				return
			case <-time.After(protocolIndexPause):
			}
		}
	}
}

// ---- search ----

// protocolSearchHit is an agenda item of a past sitting that matches a search.
type protocolSearchHit struct {
	Wahlperiode int        `json:"wahlperiode"`
	Number      int        `json:"number"`
	Date        string     `json:"date"`
	Key         string     `json:"key"`
	Kind        string     `json:"kind"`
	Label       string     `json:"label"`
	Title       string     `json:"title"`
	Speeches    int        `json:"speeches"`
	Speakers    []string   `json:"speakers"`
	SessionID   *uuid.UUID `json:"sessionId,omitempty"`
}

// protocolSearchTerms turns a search into alternatives of words that must all occur:
// a query is one alternative of its words; each keyword of a subscription is one
// alternative of its own, matched as a phrase.
func protocolSearchTerms(query string, keywords []string) [][]string {
	var out [][]string
	if words := strings.Fields(foldKeyword(query)); len(words) > 0 {
		out = append(out, words)
	}
	for _, keyword := range keywords {
		if phrase := strings.Join(strings.Fields(foldKeyword(keyword)), " "); phrase != "" {
			out = append(out, []string{phrase})
		}
	}
	return out
}

// escapeLike quotes the LIKE wildcards in a search word.
func escapeLike(value string) string {
	return strings.NewReplacer(`\`, `\\`, `%`, `\%`, `_`, `\_`).Replace(value)
}

// searchProtocolItems finds indexed agenda items, newest sittings first, and marks the
// sittings the user imported.
// protocolDateRange limits a search to sittings between two days (either may be zero).
type protocolDateRange struct{ From, To time.Time }

func (a *App) searchProtocolItems(ctx context.Context, userID, organizationID uuid.UUID, alternatives [][]string, limit int) ([]protocolSearchHit, error) {
	return a.searchProtocolItemsIn(ctx, userID, organizationID, alternatives, protocolDateRange{}, limit)
}

// searchProtocolItemsIn finds items matching the words, within the date range. With a
// range alone it lists the items of the sittings in it.
func (a *App) searchProtocolItemsIn(ctx context.Context, userID, organizationID uuid.UUID, alternatives [][]string, dates protocolDateRange, limit int) ([]protocolSearchHit, error) {
	var clauses []string
	args := []any{userID, organizationID}
	for _, words := range alternatives {
		var all []string
		for _, word := range words {
			args = append(args, "%"+escapeLike(word)+"%")
			all = append(all, fmt.Sprintf("i.search_text LIKE $%d", len(args)))
		}
		if len(all) > 0 {
			clauses = append(clauses, "("+strings.Join(all, " AND ")+")")
		}
	}
	if len(clauses) == 0 && dates.From.IsZero() && dates.To.IsZero() {
		return []protocolSearchHit{}, nil
	}
	where := []string{"TRUE"}
	if len(clauses) > 0 {
		where = append(where, "("+strings.Join(clauses, " OR ")+")")
	}
	if !dates.From.IsZero() {
		args = append(args, dates.From.Format("2006-01-02"))
		where = append(where, fmt.Sprintf("x.sitting_date >= $%d::date", len(args)))
	}
	if !dates.To.IsZero() {
		args = append(args, dates.To.Format("2006-01-02"))
		where = append(where, fmt.Sprintf("x.sitting_date <= $%d::date", len(args)))
	}
	args = append(args, limit)
	rows, err := a.DB.QueryContext(ctx, `SELECT i.wahlperiode, i.sitting_no, COALESCE(to_char(x.sitting_date, 'YYYY-MM-DD'), ''), i.item_key, i.kind, i.label, i.title, i.speeches, i.speakers, imp.session_id
		FROM bundestag_protocol_items i
		JOIN bundestag_protocol_index x ON x.wahlperiode = i.wahlperiode AND x.sitting_no = i.sitting_no
		LEFT JOIN transcription_protocol_imports imp ON imp.wahlperiode = i.wahlperiode AND imp.sitting_no = i.sitting_no AND imp.user_id = $1 AND imp.organization_id = $2
		WHERE `+strings.Join(where, " AND ")+`
		ORDER BY x.sitting_date DESC NULLS LAST, i.wahlperiode DESC, i.sitting_no DESC, i.sort_order
		LIMIT $`+fmt.Sprint(len(args)), args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	hits := []protocolSearchHit{}
	for rows.Next() {
		var hit protocolSearchHit
		var session uuid.NullUUID
		if err := rows.Scan(&hit.Wahlperiode, &hit.Number, &hit.Date, &hit.Key, &hit.Kind, &hit.Label, &hit.Title, &hit.Speeches, pq.Array(&hit.Speakers), &session); err != nil {
			return nil, err
		}
		if session.Valid {
			hit.SessionID = &session.UUID
		}
		if hit.Speakers == nil {
			hit.Speakers = []string{}
		}
		hits = append(hits, hit)
	}
	return hits, rows.Err()
}

// protocolIndexProgress says how many listed sittings are searchable.
func (a *App) protocolIndexProgress(ctx context.Context) (indexed, listed int) {
	_ = a.DB.QueryRowContext(ctx, `SELECT COUNT(*) FROM bundestag_protocol_index WHERE status = 'indexed'`).Scan(&indexed)
	protocolCache.Lock()
	for _, entry := range protocolCache.lists {
		listed += len(entry.sittings)
	}
	protocolCache.Unlock()
	return indexed, max(listed, indexed)
}

// searchBundestagProtocols: GET /transcription/bundestag/protocols/search?q=… finds
// agenda items of past sittings by topic or speaker; keyword=… (repeatable) matches
// any of the keywords, as a topic subscription does.
func (a *App) searchBundestagProtocols(c *gin.Context) {
	principal, _ := middleware.GetPrincipal(c)
	organizationID, _ := middleware.GetOrganizationID(c)
	query := strings.TrimSpace(c.Query("q"))
	keywords := c.QueryArray("keyword")
	if utf8.RuneCountInString(query) > 200 || len(keywords) > 20 {
		writeError(c, http.StatusBadRequest, publicError("invalid_search", "the search is too long"))
		return
	}
	if query != "" && utf8.RuneCountInString(query) < protocolSearchMinRunes {
		writeError(c, http.StatusBadRequest, publicError("invalid_search", "search for at least three characters"))
		return
	}
	for _, keyword := range keywords {
		if utf8.RuneCountInString(strings.TrimSpace(keyword)) < protocolSearchMinRunes {
			writeError(c, http.StatusBadRequest, publicError("invalid_search", "keywords must have at least three characters"))
			return
		}
	}
	hits, err := a.searchProtocolItems(c, principal.UserID, organizationID, protocolSearchTerms(query, keywords), protocolSearchLimit)
	if err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	// The first search after a restart also starts filling the index.
	a.runProtocolIndexSoon()
	indexed, listed := a.protocolIndexProgress(c)
	c.JSON(http.StatusOK, gin.H{"items": hits, "indexedSittings": indexed, "listedSittings": listed})
}

// upcomingSitting is a sitting of the published plan that has not ended yet.
type upcomingSitting struct {
	Number  int        `json:"number"`
	StartAt time.Time  `json:"startAt"`
	EndAt   time.Time  `json:"endAt"`
	Items   []planItem `json:"items"`
	// For the viewer: their sessions that capture this sitting, and per agenda item key
	// the names of their topic subscriptions that match it.
	Recordings    []upcomingRecording `json:"recordings"`
	Subscriptions map[string][]string `json:"subscriptions"`
}

// upcomingRecording is a session of the viewer that captures a coming sitting.
type upcomingRecording struct {
	SessionID uuid.UUID `json:"sessionId"`
	Title     string    `json:"title"`
	Status    string    `json:"status"`
	Scope     string    `json:"scope"`     // "all" or "topics"
	TopicKeys []string  `json:"topicKeys"` // the selected items when scope is "topics"
}

// upcomingSittings groups the planned items by sitting, keeping sittings that have
// not ended, soonest first.
func upcomingSittings(items []planItem, now time.Time) []upcomingSitting {
	bySitting := map[int]*upcomingSitting{}
	var order []int
	for _, item := range items {
		sitting, ok := bySitting[item.SessionNo]
		if !ok {
			sitting = &upcomingSitting{Number: item.SessionNo, StartAt: item.StartAt, EndAt: item.EndAt}
			bySitting[item.SessionNo] = sitting
			order = append(order, item.SessionNo)
		}
		if item.StartAt.Before(sitting.StartAt) {
			sitting.StartAt = item.StartAt
		}
		if item.EndAt.After(sitting.EndAt) {
			sitting.EndAt = item.EndAt
		}
		sitting.Items = append(sitting.Items, item)
	}
	out := []upcomingSitting{}
	for _, number := range order {
		if sitting := bySitting[number]; sitting.EndAt.After(now) {
			out = append(out, *sitting)
		}
	}
	sort.Slice(out, func(i, j int) bool { return out[i].StartAt.Before(out[j].StartAt) })
	return out
}

// upcomingBundestagSittings: GET /transcription/bundestag/upcoming lists the sittings
// of the published plan that are still to come, with their agenda items.
func (a *App) upcomingBundestagSittings(c *gin.Context) {
	items, err := a.cachedAblaufplan(c)
	if err != nil {
		writeError(c, http.StatusBadGateway, err)
		return
	}
	sittings := upcomingSittings(items, time.Now())
	principal, _ := middleware.GetPrincipal(c)
	organizationID, _ := middleware.GetOrganizationID(c)
	// Best effort: the plan is useful without the viewer's own marks.
	if err := a.markUpcomingForViewer(c, sittings, principal.UserID, organizationID); err != nil {
		slog.Warn("coming sittings could not be matched to the viewer", "error", err)
	}
	c.JSON(http.StatusOK, gin.H{"sittings": sittings})
}

// markUpcomingForViewer adds the viewer's sessions and subscription matches.
func (a *App) markUpcomingForViewer(ctx context.Context, sittings []upcomingSitting, userID, organizationID uuid.UUID) error {
	numbers := make([]int64, len(sittings))
	index := map[int]int{}
	for i := range sittings {
		numbers[i] = int64(sittings[i].Number)
		index[sittings[i].Number] = i
		sittings[i].Recordings = []upcomingRecording{}
		sittings[i].Subscriptions = map[string][]string{}
	}
	if len(sittings) == 0 {
		return nil
	}
	subscriptions, err := a.loadTopicSubscriptions(ctx, userID, organizationID)
	if err != nil {
		return err
	}
	for _, subscription := range subscriptions {
		if !subscription.Enabled {
			continue
		}
		for i := range sittings {
			for _, item := range matchSubscriptionItems(sittings[i].Items, subscription.Keywords) {
				sittings[i].Subscriptions[item.Key] = append(sittings[i].Subscriptions[item.Key], subscription.Name)
			}
		}
	}
	// A session captures a sitting when its agenda items carry the sitting's keys.
	rows, err := a.DB.QueryContext(ctx, `
		SELECT s.id, s.title, s.status, COALESCE(scope.capture_scope, 'all'), t.sitting,
			COALESCE(array_agg(t.topic_key ORDER BY t.sort_order) FILTER (WHERE t.starred), '{}')
		FROM (SELECT session_id, topic_key, starred, sort_order, substring(topic_key FROM '^s([0-9]+)-')::int AS sitting FROM transcription_topics) t
		JOIN transcription_sessions s ON s.id = t.session_id
		LEFT JOIN LATERAL (SELECT stream.capture_scope FROM transcription_stream_sources stream JOIN transcription_sources source ON source.id = stream.source_id
			WHERE source.session_id = s.id ORDER BY source.created_at LIMIT 1) scope ON TRUE
		WHERE s.user_id = $1 AND s.organization_id = $2 AND s.archived_at IS NULL AND t.sitting = ANY($3)
		GROUP BY s.id, s.title, s.status, scope.capture_scope, t.sitting
		ORDER BY s.created_at DESC`, userID, organizationID, pq.Array(numbers))
	if err != nil {
		return err
	}
	defer rows.Close()
	for rows.Next() {
		var recording upcomingRecording
		var sitting int
		if err := rows.Scan(&recording.SessionID, &recording.Title, &recording.Status, &recording.Scope, &sitting, pq.Array(&recording.TopicKeys)); err != nil {
			return err
		}
		if recording.Scope != "topics" {
			recording.TopicKeys = []string{}
		}
		if i, ok := index[sitting]; ok {
			sittings[i].Recordings = append(sittings[i].Recordings, recording)
		}
	}
	return rows.Err()
}
