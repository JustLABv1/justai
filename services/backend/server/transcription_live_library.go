package server

import (
	"database/sql"
	"fmt"
	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"github.com/lib/pq"
	"justai-backend/middleware"
	"net/http"
	"regexp"
	"strings"
	"unicode/utf8"
)

func (a *App) listLiveTranscriptionLibrary(c *gin.Context) {
	principal, _ := middleware.GetPrincipal(c)
	org, _ := middleware.GetOrganizationID(c)
	page, size, err := videoLibraryPageValues(c)
	if err != nil {
		writeError(c, http.StatusBadRequest, err)
		return
	}
	query := strings.TrimSpace(c.Query("query"))
	if utf8.RuneCountInString(query) > 200 {
		writeError(c, http.StatusBadRequest, fmt.Errorf("search is limited to 200 characters"))
		return
	}
	filter := c.DefaultQuery("status", "all")
	conditions := map[string]string{"all": "", "pending": " AND state IN ('waiting','live','paused','processing')", "completed": " AND state='completed'", "failed": " AND state='failed'", "open": " AND done_at IS NULL", "done": " AND done_at IS NOT NULL"}
	condition, ok := conditions[filter]
	if !ok {
		writeError(c, http.StatusBadRequest, fmt.Errorf("invalid status filter"))
		return
	}
	// Meetings and livestreams differ a lot; the list can show either. Sittings imported
	// from a plenary protocol count as livestreams, like the sittings captured live.
	// While the Bundestag module is on, its sittings live on its own page instead.
	bundestagApart := a.platformCapabilityEnabled(c, "bundestag")
	notBundestag := ""
	if bundestagApart {
		notBundestag = " AND NOT bundestag"
	}
	meetingsFilter := "source_kind NOT IN ('stream','protocol')" + notBundestag
	streamsFilter := "source_kind IN ('stream','protocol')" + notBundestag
	sourceFilters := map[string]string{"all": "TRUE" + notBundestag, "meetings": meetingsFilter, "streams": streamsFilter, "bundestag": "bundestag"}
	sourceFilter, ok := sourceFilters[c.DefaultQuery("source", "all")]
	if !ok {
		writeError(c, http.StatusBadRequest, fmt.Errorf("invalid source filter"))
		return
	}
	// Processing can continue after capture has ended; expose its state rather than
	// calling an unfinished or failed final transcript ready.
	base := ` WITH recordings AS (
 SELECT s.*, CASE WHEN s.status='completed' AND p.status='failed' THEN 'failed'
 WHEN s.status='completed' AND p.status IN ('queued','processing') THEN 'processing'
 ELSE s.status END state, COALESCE(p.stage,'') stage,
 COALESCE((SELECT src.kind FROM transcription_sources src WHERE src.session_id=s.id ORDER BY src.created_at LIMIT 1),'') source_kind,
 ` + bundestagSessionColumn + ` bundestag,
 topic.session_id parent_id, COALESCE(topic.sort_order,0) topic_order, COALESCE(topic.label,'') topic_label,
 ` + librarySittingColumn + ` sitting_no
 FROM transcription_sessions s
 LEFT JOIN LATERAL (SELECT t.session_id, t.sort_order, t.label FROM transcription_topics t WHERE t.transcript_session_id=s.id LIMIT 1) topic ON TRUE LEFT JOIN transcription_live_processing p ON p.session_id=s.id
 WHERE s.id IN (SELECT id FROM transcription_listed($1, $2)) AND s.archived_at IS NULL
 AND NOT EXISTS(SELECT 1 FROM transcription_video_uploads v WHERE v.session_id=s.id)
 AND ($3='' OR s.title ILIKE $3)) `
	pattern := literalVideoLibraryPattern(query)
	// A topic's transcript is listed inside its sitting, not beside it, and follows the
	// sitting through the filters. It stands alone when its sitting is gone (archived,
	// deleted) and when a search lists the matches flat.
	top := "TRUE"
	nest := query == ""
	if nest {
		top = `(parent_id IS NULL OR NOT EXISTS(SELECT 1 FROM recordings parent WHERE parent.id=recordings.parent_id))`
	}
	var all, pending, completed, failed, open, done, meetings, streams, bundestag int
	// Status counts follow the chosen source; the source counts follow the status.
	err = a.DB.QueryRowContext(c, base+`SELECT COUNT(*) FILTER(WHERE `+sourceFilter+`),
 COUNT(*) FILTER(WHERE `+sourceFilter+` AND state IN ('waiting','live','paused','processing')),COUNT(*) FILTER(WHERE `+sourceFilter+` AND state='completed'),
 COUNT(*) FILTER(WHERE `+sourceFilter+` AND state='failed'),COUNT(*) FILTER(WHERE `+sourceFilter+` AND done_at IS NULL),COUNT(*) FILTER(WHERE `+sourceFilter+` AND done_at IS NOT NULL),
 COUNT(*) FILTER(WHERE `+meetingsFilter+condition+`),COUNT(*) FILTER(WHERE `+streamsFilter+condition+`),COUNT(*) FILTER(WHERE bundestag`+condition+`) FROM recordings WHERE `+top, principal.UserID, org, pattern).Scan(&all, &pending, &completed, &failed, &open, &done, &meetings, &streams, &bundestag)
	if err != nil {
		writeError(c, 500, err)
		return
	}
	counts := map[string]int{"all": all, "pending": pending, "completed": completed, "failed": failed, "cancelled": 0, "open": open, "done": done, "meetings": meetings, "streams": streams, "bundestag": bundestag}
	total := counts[filter]
	page = min(page, max(1, (total+size-1)/size))
	items := make([]videoTranscriptionLibraryItem, 0)
	// Sittings are listed as one entry each, so the versions of one sitting (a live
	// capture, the protocol) are kept next to each other.
	order := "COALESCE(started_at,created_at) DESC,id DESC"
	if c.Query("source") == "bundestag" {
		order = "sitting_no DESC NULLS LAST," + order
	}
	if total > 0 {
		rows, e := a.DB.QueryContext(c, base+liveLibraryItemSelect+` WHERE `+top+` AND `+sourceFilter+condition+` ORDER BY `+order+` LIMIT $4 OFFSET $5`, principal.UserID, org, pattern, size, (page-1)*size)
		if e != nil {
			writeError(c, 500, e)
			return
		}
		items, e = scanLiveLibraryItems(rows)
		if e != nil {
			writeError(c, 500, e)
			return
		}
	}
	if nest && len(items) > 0 {
		// Every topic transcript of the listed sittings, in agenda order.
		ids := make([]string, len(items))
		for i, item := range items {
			ids[i] = item.ID.String()
		}
		rows, e := a.DB.QueryContext(c, base+liveLibraryItemSelect+` WHERE parent_id = ANY($4::uuid[]) ORDER BY topic_order, created_at`, principal.UserID, org, pattern, pq.Array(ids))
		if e != nil {
			writeError(c, 500, e)
			return
		}
		children, e := scanLiveLibraryItems(rows)
		if e != nil {
			writeError(c, 500, e)
			return
		}
		for _, child := range children {
			for i := range items {
				if child.ParentID != nil && *child.ParentID == items[i].ID {
					items[i].Children = append(items[i].Children, child)
				}
			}
		}
	}
	c.JSON(200, gin.H{"items": items, "total": total, "page": page, "pageSize": size, "counts": counts})
}

var (
	libraryMarkdownPrefix = regexp.MustCompile(`^(?:[#>*+\-]+|\d+[.)])\s*`)
	libraryMarkdownMarks  = regexp.MustCompile(`\*\*|__|[*_` + "`" + `]`)
	libraryLabelOnly      = regexp.MustCompile(`^[^.!?]{0,40}:$`)
)

// libraryExcerptRunes bounds the line a list shows under a session's title.
const libraryExcerptRunes = 200

// libraryExcerpt is one line that says what a session was about: the first sentence
// of its summary (Markdown stripped, headings and bare labels skipped), otherwise
// the transcript's first words.
func libraryExcerpt(summary, opening string) string {
	for _, line := range strings.Split(summary, "\n") {
		line = strings.TrimSpace(line)
		if line == "" || strings.HasPrefix(line, "#") || strings.HasPrefix(line, "|") || strings.HasPrefix(line, "---") {
			continue
		}
		line = strings.TrimSpace(libraryMarkdownMarks.ReplaceAllString(libraryMarkdownPrefix.ReplaceAllString(line, ""), ""))
		if line == "" || libraryLabelOnly.MatchString(line) {
			continue
		}
		return clipExcerpt(line)
	}
	return clipExcerpt(strings.Join(strings.Fields(opening), " "))
}

func clipExcerpt(value string) string {
	if utf8.RuneCountInString(value) <= libraryExcerptRunes {
		return value
	}
	runes := []rune(value)[:libraryExcerptRunes]
	if cut := strings.LastIndex(string(runes), " "); cut > libraryExcerptRunes/2 {
		return strings.TrimRight(string(runes)[:cut], " ,;:") + "…"
	}
	return string(runes) + "…"
}

// librarySittingColumn is the Bundestag sitting a session belongs to: the imported or
// linked protocol's number, the sitting its capture follows, or its agenda items' keys.
const librarySittingColumn = `COALESCE(
 (SELECT imp.sitting_no FROM transcription_protocol_imports imp WHERE imp.session_id = s.id),
 (SELECT link.sitting_no FROM transcription_protocol_links link WHERE link.session_id = s.id),
 (SELECT substring(st.plan_key FROM '^bundestag-sitzung-([0-9]+)$')::int FROM transcription_stream_sources st JOIN transcription_sources src ON src.id = st.source_id
   WHERE src.session_id = s.id AND st.plan_key ~ '^bundestag-sitzung-[0-9]+$' LIMIT 1),
 (SELECT substring(tp.topic_key FROM '^s([0-9]+)-')::int FROM transcription_topics tp WHERE tp.session_id = s.id AND tp.topic_key ~ '^s[0-9]+-' LIMIT 1))`

// liveLibraryItemSelect reads a list row from the recordings of listLiveTranscriptionLibrary.
const liveLibraryItemSelect = `SELECT id,title,state,stage,language,
 CASE WHEN started_at IS NOT NULL AND ended_at IS NOT NULL THEN GREATEST(0,EXTRACT(EPOCH FROM (ended_at-started_at))*1000)::bigint ELSE 0 END,
 EXISTS(SELECT 1 FROM transcription_insights i WHERE i.session_id=recordings.id AND i.status='completed'),created_at,updated_at,started_at,done_at,
 COALESCE(src.kind,''),COALESCE(src.name,''),COALESCE(src.stream_status,''),COALESCE(src.end_reason,''),COALESCE(src.outage_count,0),
 (SELECT MIN(st.scheduled_start_at) FROM transcription_stream_sources st JOIN transcription_sources ss ON ss.id=st.source_id WHERE ss.session_id=recordings.id AND st.status IN ('scheduled','watching')),
 (SELECT COUNT(*) FROM transcription_topics tp WHERE tp.session_id=recordings.id AND (st_scope.scope<>'topics' OR tp.starred)),
 (SELECT COUNT(*) FROM transcription_topics tp WHERE tp.session_id=recordings.id AND tp.status='done' AND tp.detected_by<>'missed' AND (st_scope.scope<>'topics' OR tp.starred)),
 COALESCE((SELECT i.summary FROM transcription_insights i WHERE i.session_id=recordings.id AND i.status='completed'),''),
 COALESCE((SELECT string_agg(first.line,' ' ORDER BY first.start_offset_ms) FROM (SELECT COALESCE(NULLIF(seg.edited_text,''),NULLIF(seg.polished_text,''),seg.text) line,seg.start_offset_ms
   FROM transcription_segments seg WHERE seg.session_id=recordings.id AND seg.canonical ORDER BY seg.start_offset_ms LIMIT 8) first),''),
 (SELECT COUNT(DISTINCT COALESCE(sp.merged_into,sp.id)) FROM transcription_segments seg JOIN transcription_speakers sp ON sp.id=seg.speaker_id WHERE seg.session_id=recordings.id AND seg.canonical),
 parent_id, COALESCE((SELECT ps.title FROM transcription_sessions ps WHERE ps.id=recordings.parent_id),''), topic_label, sitting_no,
 CASE WHEN recordings.user_id<>$1 THEN (SELECT COALESCE(NULLIF(u.display_name,''),u.email) FROM users u WHERE u.id=recordings.user_id) ELSE '' END
 FROM recordings
 LEFT JOIN LATERAL (SELECT s2.kind,s2.name,st.status stream_status,st.end_reason,st.outage_count FROM transcription_sources s2 LEFT JOIN transcription_stream_sources st ON st.source_id=s2.id WHERE s2.session_id=recordings.id ORDER BY s2.created_at LIMIT 1) src ON TRUE
 LEFT JOIN LATERAL (SELECT COALESCE(MAX(st.capture_scope),'all') scope FROM transcription_stream_sources st JOIN transcription_sources ss ON ss.id=st.source_id WHERE ss.session_id=recordings.id) st_scope ON TRUE`

func scanLiveLibraryItems(rows *sql.Rows) ([]videoTranscriptionLibraryItem, error) {
	defer rows.Close()
	items := make([]videoTranscriptionLibraryItem, 0)
	for rows.Next() {
		var item videoTranscriptionLibraryItem
		var summary, opening string
		var parent uuid.NullUUID
		if err := rows.Scan(&item.ID, &item.Title, &item.Status, &item.Stage, &item.Language, &item.DurationMs, &item.HasSummary, &item.CreatedAt, &item.UpdatedAt, &item.StartedAt, &item.DoneAt, &item.SourceKind, &item.SourceName, &item.StreamStatus, &item.StreamEndReason, &item.OutageCount, &item.ScheduledStartAt, &item.TopicsTotal, &item.TopicsDone, &summary, &opening, &item.SpeakerCount, &parent, &item.ParentTitle, &item.TopicLabel, &item.SittingNo, &item.SharedBy); err != nil {
			return nil, err
		}
		if parent.Valid {
			item.ParentID = &parent.UUID
		}
		item.Excerpt = libraryExcerpt(summary, opening)
		items = append(items, item)
	}
	return items, rows.Err()
}
