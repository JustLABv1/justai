package server

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"html"
	"io"
	"net/http"
	"regexp"
	"sort"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"github.com/lib/pq"

	"justai-backend/middleware"
	"justai-backend/provider"
)

// Past sittings are imported from the published plenary protocols instead of being
// captured: dserver.bundestag.de serves each protocol at a stable address, and the
// open-data page lists the protocols of an electoral term with their dates.

const (
	protocolXMLPattern  = "https://dserver.bundestag.de/btp/%d/%d%03d.xml"
	protocolListPattern = "https://www.bundestag.de/ajax/filterlist/de/services/opendata/%s-%s?limit=%d&noFilterSet=true&offset=%d"
	protocolListPage    = 10 // the list serves ten protocols a page, whatever limit asks for
	protocolMaxSitting  = 999
	protocolMaxBytes    = 16 * 1024 * 1024
	protocolSourceKind  = "protocol"
)

// protocolLists names the open-data list of each electoral term whose protocols are
// structured (since the 19th). Other terms can still be imported by number.
var protocolLists = map[int]string{21: "1058442", 20: "866354", 19: "543410"}

func protocolTerms() []int {
	terms := make([]int, 0, len(protocolLists))
	for term := range protocolLists {
		terms = append(terms, term)
	}
	sort.Sort(sort.Reverse(sort.IntSlice(terms)))
	return terms
}

func protocolURL(term, number int) string {
	return fmt.Sprintf(protocolXMLPattern, term, term, number)
}

// protocolSitting is one published protocol in the list of an electoral term.
type protocolSitting struct {
	Wahlperiode int        `json:"wahlperiode"`
	Number      int        `json:"number"`
	Date        string     `json:"date"` // YYYY-MM-DD
	SessionID   *uuid.UUID `json:"sessionId,omitempty"`
	// URL is the list's download link; new protocols appear there before dserver has them.
	URL string `json:"-"`
}

var (
	protocolListLink  = regexp.MustCompile(`href="(https://www\.bundestag\.de/resource/blob/\d+/(\d{2})(\d{3})\.xml)"`)
	protocolListTitle = regexp.MustCompile(`Plenarprotokoll der\s+\d+\s*\.\s*Sitzung\s+vo[nm]\s+([^<]+?)\s*</span>`)
	// "27. November 2026"; the list sometimes prints "27 . November" or "Mai2022".
	protocolListDate = regexp.MustCompile(`(\d{1,2})\s*\.\s*([A-Za-zÄÖÜäöü]+)\s*(\d{4})`)
)

// parseProtocolList reads one page of the open-data list ("Plenarprotokoll der 113.
// Sitzung von Freitag, dem 27. November 2026"). The file name (21113.xml) names the
// sitting; the printed number is occasionally wrong.
func parseProtocolList(page string, term int) []protocolSitting {
	var out []protocolSitting
	links := protocolListLink.FindAllStringSubmatchIndex(page, -1)
	for i, m := range links {
		fileTerm, _ := strconv.Atoi(page[m[4]:m[5]])
		number, _ := strconv.Atoi(page[m[6]:m[7]])
		if fileTerm != term || number <= 0 {
			continue
		}
		sitting := protocolSitting{Wahlperiode: term, Number: number, URL: page[m[2]:m[3]]}
		// Only the text up to the next link describes this one; some links have none.
		end := len(page)
		if i+1 < len(links) {
			end = links[i+1][0]
		}
		if title := protocolListTitle.FindStringSubmatch(page[m[1]:end]); title != nil {
			if d := protocolListDate.FindStringSubmatch(html.UnescapeString(title[1])); d != nil {
				day, _ := strconv.Atoi(d[1])
				year, _ := strconv.Atoi(d[3])
				if month, ok := germanMonths[strings.ToLower(d[2])]; ok {
					sitting.Date = time.Date(year, month, day, 0, 0, 0, 0, time.UTC).Format("2006-01-02")
				}
			}
		}
		out = append(out, sitting)
	}
	return out
}

type protocolListCacheEntry struct {
	sittings []protocolSitting
	at       time.Time
}

type protocolCacheEntry struct {
	protocol plenaryProtocol
	at       time.Time
}

var protocolCache = struct {
	sync.Mutex
	lists     map[int]protocolListCacheEntry
	protocols map[string]protocolCacheEntry
}{lists: map[int]protocolListCacheEntry{}, protocols: map[string]protocolCacheEntry{}}

const (
	protocolListTTL      = time.Hour
	protocolOldListTTL   = 24 * time.Hour
	protocolTTL          = 30 * time.Minute
	protocolCacheEntries = 8
)

func (a *App) protocolHTTPClient() *http.Client {
	return provider.SafeHTTPClient(30*time.Second, a.Config.AllowPrivate)
}

// listProtocolSittings returns the published protocols of an electoral term, newest first.
func (a *App) listProtocolSittings(ctx context.Context, term int) ([]protocolSitting, error) {
	listID, ok := protocolLists[term]
	if !ok {
		return nil, publicError("protocol_term_unknown", "protocols of this electoral term cannot be listed")
	}
	ttl := protocolOldListTTL
	if term == protocolTerms()[0] {
		ttl = protocolListTTL
	}
	protocolCache.Lock()
	cached, hit := protocolCache.lists[term]
	protocolCache.Unlock()
	if hit && time.Since(cached.at) < ttl {
		return cached.sittings, nil
	}
	client := a.protocolHTTPClient()
	seen := map[int]bool{}
	var sittings []protocolSitting
	for offset := 0; offset <= protocolMaxSitting; offset += protocolListPage {
		page, err := httpGetLimited(ctx, client, fmt.Sprintf(protocolListPattern, listID, listID, protocolListPage, offset), 4*1024*1024)
		if err != nil {
			if hit {
				return cached.sittings, nil
			}
			return nil, err
		}
		found := parseProtocolList(string(page), term)
		fresh := 0
		for _, sitting := range found {
			if !seen[sitting.Number] {
				seen[sitting.Number] = true
				sittings = append(sittings, sitting)
				fresh++
			}
		}
		if fresh == 0 {
			break
		}
	}
	sort.Slice(sittings, func(i, j int) bool { return sittings[i].Number > sittings[j].Number })
	protocolCache.Lock()
	protocolCache.lists[term] = protocolListCacheEntry{sittings: sittings, at: time.Now()}
	protocolCache.Unlock()
	return sittings, nil
}

func (a *App) downloadProtocol(ctx context.Context, target string) ([]byte, error) {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, target, nil)
	if err != nil {
		return nil, err
	}
	req.Header.Set("User-Agent", "JustAI protocol import")
	resp, err := a.protocolHTTPClient().Do(req)
	if err != nil {
		return nil, livestreamConnectionError(err)
	}
	defer resp.Body.Close()
	if resp.StatusCode == http.StatusNotFound {
		return nil, errProtocolNotPublished
	}
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return nil, fmt.Errorf("the Bundestag returned HTTP %d", resp.StatusCode)
	}
	data, err := io.ReadAll(io.LimitReader(resp.Body, protocolMaxBytes+1))
	if err != nil || len(data) > protocolMaxBytes {
		return nil, fmt.Errorf("the protocol could not be downloaded")
	}
	return data, nil
}

var errProtocolNotPublished = publicError("protocol_not_found", "no protocol has been published for this sitting yet")

// loadPlenaryProtocol downloads and reads one protocol, keeping a few recent ones so a
// preview followed by an import fetches once.
func (a *App) loadPlenaryProtocol(ctx context.Context, term, number int) (plenaryProtocol, error) {
	target := protocolURL(term, number)
	protocolCache.Lock()
	cached, hit := protocolCache.protocols[target]
	protocolCache.Unlock()
	if hit && time.Since(cached.at) < protocolTTL {
		return cached.protocol, nil
	}
	source := target
	data, err := a.downloadProtocol(ctx, target)
	if errors.Is(err, errProtocolNotPublished) {
		// A protocol published in the last days is listed before dserver serves it.
		if _, listed := protocolLists[term]; listed {
			if sittings, listErr := a.listProtocolSittings(ctx, term); listErr == nil {
				for _, sitting := range sittings {
					if sitting.Number == number && sitting.URL != "" {
						source = sitting.URL
						data, err = a.downloadProtocol(ctx, source)
						break
					}
				}
			}
		}
	}
	if err != nil {
		return plenaryProtocol{}, err
	}
	protocol, err := parsePlenaryProtocol(data)
	if err != nil {
		return plenaryProtocol{}, publicError("protocol_unreadable", "the protocol of this sitting could not be read")
	}
	if protocol.Wahlperiode == 0 {
		protocol.Wahlperiode = term
	}
	if protocol.Number == 0 {
		protocol.Number = number
	}
	protocol.SourceURL = source
	protocolCache.Lock()
	if len(protocolCache.protocols) >= protocolCacheEntries {
		var oldest string
		for key, entry := range protocolCache.protocols {
			if oldest == "" || entry.at.Before(protocolCache.protocols[oldest].at) {
				oldest = key
			}
		}
		delete(protocolCache.protocols, oldest)
	}
	protocolCache.protocols[target] = protocolCacheEntry{protocol: protocol, at: time.Now()}
	protocolCache.Unlock()
	a.indexProtocolQuietly(ctx, protocol)
	return protocol, nil
}

// protocolSessionTitle names an imported sitting like "100. Sitzung des Bundestages · 27.04.2023".
func protocolSessionTitle(p plenaryProtocol) string {
	return fmt.Sprintf("%d. Sitzung des Bundestages · %s", p.Number, p.StartAt.In(protocolLocation).Format("02.01.2006"))
}

func (p plenaryProtocol) sourceURL() string {
	if p.SourceURL != "" {
		return p.SourceURL
	}
	return protocolURL(p.Wahlperiode, p.Number)
}

func protocolSourceName(p plenaryProtocol) string {
	return fmt.Sprintf("Plenarprotokoll %d/%d", p.Wahlperiode, p.Number)
}

// importedProtocolTopic is an agenda item of an imported sitting.
type importedProtocolTopic struct {
	ID  uuid.UUID `json:"id"`
	Key string    `json:"key"`
}

// existingProtocolImport returns the session a user already imported for a sitting.
func (a *App) existingProtocolImport(ctx context.Context, userID, organizationID uuid.UUID, term, number int) (uuid.UUID, bool, error) {
	var id uuid.UUID
	err := a.DB.QueryRowContext(ctx, `SELECT session_id FROM transcription_protocol_imports WHERE user_id = $1 AND organization_id = $2 AND wahlperiode = $3 AND sitting_no = $4`,
		userID, organizationID, term, number).Scan(&id)
	if errors.Is(err, sql.ErrNoRows) {
		return uuid.Nil, false, nil
	}
	return id, err == nil, err
}

// importPlenaryProtocol stores a sitting as a completed session: the speakers by name,
// one line per paragraph with estimated offsets, and the agenda items as finished
// topics. It returns the existing session when the sitting was imported before.
func (a *App) importPlenaryProtocol(ctx context.Context, userID, organizationID uuid.UUID, p plenaryProtocol) (uuid.UUID, bool, error) {
	tx, err := a.DB.BeginTx(ctx, nil)
	if err != nil {
		return uuid.Nil, false, err
	}
	defer tx.Rollback()

	var sessionID uuid.UUID
	if err := tx.QueryRowContext(ctx, `INSERT INTO transcription_sessions (user_id, organization_id, title, status, language, record_audio, polish_status, started_at, ended_at, done_notified_at)
		VALUES ($1, $2, $3, 'completed', 'de', FALSE, 'not_requested', $4, $5, now()) RETURNING id`,
		userID, organizationID, protocolSessionTitle(p), p.StartAt, p.EndAt).Scan(&sessionID); err != nil {
		return uuid.Nil, false, err
	}
	// Claim the sitting first, so two imports at once end with one session.
	result, err := tx.ExecContext(ctx, `INSERT INTO transcription_protocol_imports (session_id, user_id, organization_id, wahlperiode, sitting_no, source_url)
		VALUES ($1, $2, $3, $4, $5, $6) ON CONFLICT (user_id, organization_id, wahlperiode, sitting_no) DO NOTHING`,
		sessionID, userID, organizationID, p.Wahlperiode, p.Number, p.sourceURL())
	if err != nil {
		return uuid.Nil, false, err
	}
	if claimed, _ := result.RowsAffected(); claimed == 0 {
		_ = tx.Rollback()
		existing, ok, err := a.existingProtocolImport(ctx, userID, organizationID, p.Wahlperiode, p.Number)
		if err != nil || !ok {
			return uuid.Nil, false, fmt.Errorf("the sitting is being imported already")
		}
		return existing, false, nil
	}

	var sourceID uuid.UUID
	if err := tx.QueryRowContext(ctx, `INSERT INTO transcription_sources (session_id, name, kind, device_label, status) VALUES ($1, $2, $3, $4, 'stopped') RETURNING id`,
		sessionID, protocolSourceName(p), protocolSourceKind, p.sourceURL()).Scan(&sourceID); err != nil {
		return uuid.Nil, false, err
	}

	speakerIDs := make([]string, len(p.Speakers))
	for i, speaker := range p.Speakers {
		name := speaker.displayName()
		label := parliamentSpeakerPrefix + name
		if err := tx.QueryRowContext(ctx, `INSERT INTO transcription_speakers (session_id, label, display_name, color, name_source) VALUES ($1, $2, $3, $4, 'manual')
			ON CONFLICT (session_id, label) DO UPDATE SET label = EXCLUDED.label RETURNING id`,
			sessionID, label, name, speakerColor(label)).Scan(&speakerIDs[i]); err != nil {
			return uuid.Nil, false, err
		}
	}

	// Lines go in as arrays; speaker index 0 (no speaker) reads as NULL from the
	// 1-based speaker array.
	speakerRefs := make([]int64, len(p.Lines))
	texts := make([]string, len(p.Lines))
	starts := make([]int64, len(p.Lines))
	ends := make([]int64, len(p.Lines))
	for i, line := range p.Lines {
		speakerRefs[i] = int64(line.Speaker + 1)
		texts[i] = line.Text
		starts[i] = line.StartMs
		ends[i] = line.EndMs
	}
	if _, err := tx.ExecContext(ctx, `INSERT INTO transcription_segments (session_id, source_id, speaker_id, text, raw_text, start_offset_ms, end_offset_ms, canonical)
		SELECT $1, $2, ($3::uuid[])[line.speaker], line.text, line.text, line.start_ms, line.end_ms, TRUE
		FROM unnest($4::bigint[], $5::text[], $6::bigint[], $7::bigint[]) AS line(speaker, text, start_ms, end_ms)`,
		sessionID, sourceID, pq.Array(speakerIDs), pq.Array(speakerRefs), pq.Array(texts), pq.Array(starts), pq.Array(ends)); err != nil {
		return uuid.Nil, false, err
	}

	order := 0
	for i, item := range p.Items {
		start, end, ok := p.itemBounds(i)
		if !ok {
			continue
		}
		numbers := make([]int64, len(item.Numbers))
		for n, v := range item.Numbers {
			numbers[n] = int64(v)
		}
		// Finished items are announced once they settle; an import has nothing new to announce.
		if _, err := tx.ExecContext(ctx, `INSERT INTO transcription_topics (session_id, source_id, topic_key, sort_order, kind, label, numbers, title, status, started_offset_ms, ended_offset_ms, detected_by, notified_at)
			VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'done', $9, $10, 'protocol', now())`,
			sessionID, sourceID, item.Key, order, item.Kind, item.Label, pq.Array(numbers), item.Title, start, end); err != nil {
			return uuid.Nil, false, err
		}
		order++
	}
	if err := tx.Commit(); err != nil {
		return uuid.Nil, false, err
	}
	a.Live.logEventBy(sessionID, userID, eventSessionCreated, ginData{"origin": "protocol", "sittingNo": p.Number})
	return sessionID, true, nil
}

func protocolParams(c *gin.Context) (int, int, bool) {
	term, err := strconv.Atoi(c.Param("wahlperiode"))
	if err != nil || term < 19 || term > 99 {
		writeError(c, http.StatusBadRequest, publicError("invalid_term", "protocols can be imported from the 19th electoral term on"))
		return 0, 0, false
	}
	number, err := strconv.Atoi(c.Param("sitting"))
	if err != nil || number < 1 || number > protocolMaxSitting {
		writeError(c, http.StatusBadRequest, publicError("invalid_sitting", "the sitting number is invalid"))
		return 0, 0, false
	}
	return term, number, true
}

// writeProtocolError keeps the reasons a user can act on readable; failures to reach
// the Bundestag are logged and reported as a bad gateway.
func writeProtocolError(c *gin.Context, err error) {
	var exposed PublicError
	switch {
	case errors.Is(err, errProtocolNotPublished):
		writeError(c, http.StatusNotFound, err)
	case errors.As(err, &exposed):
		writeError(c, http.StatusUnprocessableEntity, err)
	default:
		writeError(c, http.StatusBadGateway, err)
	}
}

// listBundestagProtocols: GET /transcription/bundestag/protocols?wahlperiode=21 lists
// the published protocols of a term and which of them the user imported already.
func (a *App) listBundestagProtocols(c *gin.Context) {
	principal, _ := middleware.GetPrincipal(c)
	organizationID, _ := middleware.GetOrganizationID(c)
	terms := protocolTerms()
	term := terms[0]
	if raw := strings.TrimSpace(c.Query("wahlperiode")); raw != "" {
		parsed, err := strconv.Atoi(raw)
		if _, known := protocolLists[parsed]; err != nil || !known {
			writeError(c, http.StatusBadRequest, publicError("invalid_term", "protocols of this electoral term cannot be listed"))
			return
		}
		term = parsed
	}
	ctx, cancel := context.WithTimeout(c, 45*time.Second)
	defer cancel()
	sittings, err := a.listProtocolSittings(ctx, term)
	if err != nil {
		writeProtocolError(c, err)
		return
	}
	imported := map[int]uuid.UUID{}
	rows, err := a.DB.QueryContext(c, `SELECT sitting_no, session_id FROM transcription_protocol_imports WHERE user_id = $1 AND organization_id = $2 AND wahlperiode = $3`, principal.UserID, organizationID, term)
	if err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	for rows.Next() {
		var number int
		var id uuid.UUID
		if rows.Scan(&number, &id) == nil {
			imported[number] = id
		}
	}
	rows.Close()
	out := make([]protocolSitting, len(sittings))
	for i, sitting := range sittings {
		out[i] = sitting
		if id, ok := imported[sitting.Number]; ok {
			out[i].SessionID = &id
		}
	}
	c.JSON(http.StatusOK, gin.H{"wahlperiode": term, "wahlperioden": terms, "sittings": out})
}

// previewBundestagProtocol: GET /transcription/bundestag/protocols/:wahlperiode/:sitting
// shows a sitting's agenda before it is imported.
func (a *App) previewBundestagProtocol(c *gin.Context) {
	term, number, ok := protocolParams(c)
	if !ok {
		return
	}
	principal, _ := middleware.GetPrincipal(c)
	organizationID, _ := middleware.GetOrganizationID(c)
	ctx, cancel := context.WithTimeout(c, 45*time.Second)
	defer cancel()
	p, err := a.loadPlenaryProtocol(ctx, term, number)
	if err != nil {
		writeProtocolError(c, err)
		return
	}
	existing, found, err := a.existingProtocolImport(c, principal.UserID, organizationID, term, number)
	if err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	items := make([]protocolItem, 0, len(p.Items))
	for i, item := range p.Items {
		if _, _, ok := p.itemBounds(i); ok {
			items = append(items, item)
		}
	}
	response := gin.H{
		"wahlperiode":  p.Wahlperiode,
		"number":       p.Number,
		"title":        protocolSessionTitle(p),
		"startAt":      p.StartAt,
		"endAt":        p.EndAt,
		"speakerCount": len(p.Speakers),
		"items":        items,
		"sourceUrl":    p.sourceURL(),
	}
	if found {
		response["sessionId"] = existing
	}
	c.JSON(http.StatusOK, response)
}

// importBundestagProtocol: POST /transcription/bundestag/protocols/:wahlperiode/:sitting/import
// turns a published protocol into a session, or returns the one imported before.
func (a *App) importBundestagProtocol(c *gin.Context) {
	term, number, ok := protocolParams(c)
	if !ok {
		return
	}
	principal, _ := middleware.GetPrincipal(c)
	organizationID, _ := middleware.GetOrganizationID(c)
	existing, found, err := a.existingProtocolImport(c, principal.UserID, organizationID, term, number)
	if err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	sessionID, created := existing, false
	if !found {
		ctx, cancel := context.WithTimeout(c, 45*time.Second)
		defer cancel()
		p, err := a.loadPlenaryProtocol(ctx, term, number)
		if err != nil {
			writeProtocolError(c, err)
			return
		}
		if p.Wahlperiode != term || p.Number != number {
			writeError(c, http.StatusBadGateway, publicError("protocol_mismatch", "the Bundestag returned the protocol of another sitting"))
			return
		}
		sessionID, created, err = a.importPlenaryProtocol(c, principal.UserID, organizationID, p)
		if err != nil {
			writeError(c, http.StatusInternalServerError, err)
			return
		}
	}
	topics := []importedProtocolTopic{}
	rows, err := a.DB.QueryContext(c, `SELECT id, topic_key FROM transcription_topics WHERE session_id = $1 ORDER BY sort_order`, sessionID)
	if err != nil {
		writeError(c, http.StatusInternalServerError, err)
		return
	}
	for rows.Next() {
		var topic importedProtocolTopic
		if rows.Scan(&topic.ID, &topic.Key) == nil {
			topics = append(topics, topic)
		}
	}
	rows.Close()
	status := http.StatusOK
	if created {
		status = http.StatusCreated
	}
	c.JSON(status, gin.H{"sessionId": sessionID, "created": created, "topics": topics})
}
