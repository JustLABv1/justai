package server

import (
	"bytes"
	"context"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"os/exec"
	"regexp"
	"strconv"
	"strings"
	"time"
)

// The Bundestag publishes the planned course of each sitting week as a PDF
// ("Geplanter Ablauf der Plenarsitzungen") with a time slot per agenda item.
// Slots are estimates: sittings routinely drift, so they only name the items and
// give a rough order. The real boundaries come from the chair's announcements.

const bundestagAgendaPage = "https://www.bundestag.de/parlament/plenum/tagesordnungen"

// planItem is one agenda item of a sitting.
type planItem struct {
	Key       string    `json:"key"`
	SessionNo int       `json:"sessionNo"`
	Kind      string    `json:"kind"`    // "EPL" (Einzelplan), "TOP" or "ZP"
	Numbers   []int     `json:"numbers"` // 8, 20 for "EPL 08, 20"; Roman TOP numbers are converted
	Label     string    `json:"label"`   // "EPL 08, 20" as published
	Title     string    `json:"title"`
	StartAt   time.Time `json:"startAt"`
	EndAt     time.Time `json:"endAt"`
	Note      string    `json:"note,omitempty"`
}

var (
	planDayHeader = regexp.MustCompile(`^\s*\S+,\s*(\d{1,2})\.\s*([A-Za-zÄÖÜäöü]+)\s+(\d{4})\s*\((\d+)\.\s*Sitzung\)`)
	planItemLine  = regexp.MustCompile(`^\s*(\d{1,2})[:.](\d{2})\s*-\s*(\d{1,2})[:.](\d{2})\s*Uhr\s+\d+\s*Min\.\s+(.*)$`)
	planColumns   = regexp.MustCompile(`\s{2,}`)
	// One token of an item label: a kind, a number (arabic or upper-case Roman) or a
	// separator. Labels combine kinds ("TOP 7, ZP 3") and ranges ("ZP 5 - ZP 11, ZP 31, 32").
	planLabelToken = regexp.MustCompile(`^\s*(?:(EPL|TOP|ZP|Zusatzpunkt)\b|(\d{1,3}|[IVXL]+)\b|(,|-|bis\b|und\b))`)
	// The slot type in the last column: "A", "Ü", "A, Ü", "Ü, Ü/A strittig" or "-".
	planSlotType = regexp.MustCompile(`^(?:-|[AÜ](?:/[AÜ])?(?:\s*,\s*[AÜ](?:/[AÜ])?)*(?:\s+(?:strittig|offen))?)$`)
	planKeyClean = regexp.MustCompile(`[^a-z0-9]+`)
)

// agendaRef is one kind of an item label with its numbers: "TOP 7, ZP 3" holds two.
type agendaRef struct {
	Kind    string
	Numbers []int
}

// splitPlanLabel takes the label tokens off the front of a column. A label must start
// with a kind unless it continues one (a wrapped "11, ZP 31,"). It returns the label
// text and the rest, which is title text.
func splitPlanLabel(col string, continuation bool) (string, string) {
	rest := col
	consumed := 0
	expectNumber := continuation
	started := continuation
	for {
		m := planLabelToken.FindStringSubmatchIndex(rest)
		if m == nil {
			break
		}
		switch {
		case m[2] >= 0: // kind
			started, expectNumber = true, true
		case m[4] >= 0: // number
			if !expectNumber {
				return col[:consumed], col[consumed:]
			}
			expectNumber = false
		default: // separator
			if !started {
				return col[:consumed], col[consumed:]
			}
			expectNumber = true
		}
		if !started {
			break
		}
		consumed += m[1]
		rest = col[consumed:]
	}
	return col[:consumed], col[consumed:]
}

// parseAgendaLabel reads "TOP 7, ZP 3" or "ZP 5 - ZP 11, ZP 31, 32" into its kinds
// with their numbers, in label order. Ranges are expanded.
func parseAgendaLabel(label string) []agendaRef {
	var out []agendaRef
	rest := strings.TrimSpace(strings.ReplaceAll(label, "\u00ad", "-"))
	cur := -1
	prev, pendingRange := 0, false
	for rest != "" {
		m := planLabelToken.FindStringSubmatch(rest)
		if m == nil {
			// Skip whatever does not belong to a label (for example a letter suffix).
			if i := strings.IndexAny(rest, " ,"); i >= 0 {
				rest = rest[i+1:]
				continue
			}
			break
		}
		rest = rest[len(m[0]):]
		switch {
		case m[1] != "":
			kind := strings.ToUpper(m[1])
			if kind == "ZUSATZPUNKT" {
				kind = "ZP"
			}
			if cur >= 0 && out[cur].Kind == kind {
				continue // "ZP 5 - ZP 11" keeps the range open
			}
			pendingRange = false
			cur = -1
			for i := range out {
				if out[i].Kind == kind {
					cur = i
				}
			}
			if cur < 0 {
				out = append(out, agendaRef{Kind: kind})
				cur = len(out) - 1
			}
		case m[2] != "":
			if cur < 0 {
				continue
			}
			n, err := strconv.Atoi(m[2])
			if err != nil {
				var ok bool
				if n, ok = romanToInt(m[2]); !ok {
					continue
				}
			}
			if pendingRange && n > prev && n-prev <= 60 {
				for v := prev + 1; v < n; v++ {
					out[cur].Numbers = append(out[cur].Numbers, v)
				}
			}
			out[cur].Numbers = append(out[cur].Numbers, n)
			prev, pendingRange = n, false
		default:
			pendingRange = m[3] == "-" || m[3] == "bis"
		}
	}
	return out
}

// planKeyLabel is the part of a label that names the item's key: its first kind, so a
// key stays the same when further kinds of the label are read better.
func planKeyLabel(label string) string {
	first := true
	rest := label
	consumed := 0
	for {
		m := planLabelToken.FindStringSubmatchIndex(rest)
		if m == nil {
			break
		}
		if m[2] >= 0 {
			if !first {
				break
			}
			first = false
		}
		consumed += m[1]
		rest = label[consumed:]
	}
	return strings.Trim(strings.TrimSpace(label[:consumed]), ",- ")
}

// trimSlotType drops the slot type column at the end of a row.
func trimSlotType(cols []string) []string {
	if n := len(cols); n > 1 {
		last := strings.TrimSpace(cols[n-1])
		if len([]rune(last)) <= 2 || planSlotType.MatchString(last) {
			return cols[:n-1]
		}
	}
	return cols
}

var germanMonths = map[string]time.Month{
	"januar": 1, "februar": 2, "märz": 3, "april": 4, "mai": 5, "juni": 6, "juli": 7,
	"august": 8, "september": 9, "oktober": 10, "november": 11, "dezember": 12,
}

var romanValues = map[rune]int{'I': 1, 'V': 5, 'X': 10, 'L': 50}

func romanToInt(s string) (int, bool) {
	total, prev := 0, 0
	for i := len(s) - 1; i >= 0; i-- {
		v, ok := romanValues[rune(s[i])]
		if !ok {
			return 0, false
		}
		if v < prev {
			total -= v
		} else {
			total += v
			prev = v
		}
	}
	return total, total > 0
}

// parseAgendaNumbers reads "08, 20", "II, III" or "2 a" style number lists.
func parseAgendaNumbers(raw string) []int {
	var out []int
	for _, part := range strings.FieldsFunc(raw, func(r rune) bool { return r == ',' || r == ' ' || r == ';' }) {
		part = strings.TrimSpace(strings.TrimRight(part, "."))
		if part == "" {
			continue
		}
		if n, err := strconv.Atoi(part); err == nil {
			out = append(out, n)
		} else if n, ok := romanToInt(strings.ToUpper(part)); ok {
			out = append(out, n)
		}
	}
	return out
}

// parseBundestagAblaufplan reads the text of the planned-course PDF (pdftotext -layout).
func parseBundestagAblaufplan(text string) ([]planItem, error) {
	loc, err := time.LoadLocation("Europe/Berlin")
	if err != nil {
		return nil, err
	}
	var items []planItem
	var day time.Time
	var sessionNo int
	var current *planItem
	var label, title string
	flush := func() {
		if current == nil {
			return
		}
		label = strings.Trim(strings.Join(strings.Fields(label), " "), ",- ")
		label = strings.ReplaceAll(label, " ,", ",")
		if refs := parseAgendaLabel(label); len(refs) > 0 {
			current.Kind, current.Numbers = refs[0].Kind, refs[0].Numbers
		}
		current.Label, current.Title = label, strings.Join(strings.Fields(title), " ")
		items = append(items, *current)
		current, label, title = nil, "", ""
	}
	for _, line := range strings.Split(text, "\n") {
		// The plan writes some time ranges and label ranges with a soft hyphen or a dash.
		line = strings.NewReplacer("\u00ad", "-", "\u2013", "-", "\u2011", "-").Replace(strings.TrimRight(line, " \t\r"))
		if m := planDayHeader.FindStringSubmatch(line); m != nil {
			flush()
			dayNum, _ := strconv.Atoi(m[1])
			year, _ := strconv.Atoi(m[3])
			month, ok := germanMonths[strings.ToLower(m[2])]
			if !ok {
				continue
			}
			day = time.Date(year, month, dayNum, 0, 0, 0, 0, loc)
			sessionNo, _ = strconv.Atoi(m[4])
			continue
		}
		if day.IsZero() {
			continue
		}
		if m := planItemLine.FindStringSubmatch(line); m != nil {
			flush()
			h1, _ := strconv.Atoi(m[1])
			m1, _ := strconv.Atoi(m[2])
			h2, _ := strconv.Atoi(m[3])
			m2, _ := strconv.Atoi(m[4])
			cols := trimSlotType(planColumns.Split(strings.TrimSpace(m[5]), -1))
			current = &planItem{SessionNo: sessionNo,
				StartAt: time.Date(day.Year(), day.Month(), day.Day(), h1, m1, 0, 0, loc).UTC(),
				EndAt:   time.Date(day.Year(), day.Month(), day.Day(), h2, m2, 0, 0, loc).UTC()}
			if len(cols) > 0 {
				// "TOP 7, ZP 3 Modernisierung ..." may share one column when the label is long.
				if l, rest := splitPlanLabel(cols[0], false); l != "" {
					label = l
					cols = cols[1:]
					if rest = strings.TrimSpace(rest); rest != "" {
						cols = append([]string{rest}, cols...)
					}
				}
			}
			title = strings.Join(cols, " ")
			continue
		}
		if current == nil {
			continue
		}
		trimmed := strings.TrimSpace(line)
		switch {
		case trimmed == "":
		case strings.HasPrefix(trimmed, "•"):
			note := strings.TrimSpace(strings.TrimPrefix(trimmed, "•"))
			if current.Note == "" {
				current.Note = note
			} else {
				current.Note += " " + note
			}
		default:
			cols := trimSlotType(planColumns.Split(trimmed, -1))
			// A wrapped label column ("03", "11, ZP 31,") continues the label; other text
			// continues the title.
			if len(cols) > 0 && label != "" {
				if l, rest := splitPlanLabel(cols[0], true); l != "" && strings.TrimSpace(rest) == "" {
					label += " " + l
					cols = cols[1:]
				}
			}
			if len(cols) > 0 {
				title += " " + strings.Join(cols, " ")
			}
		}
	}
	flush()
	if len(items) == 0 {
		return nil, fmt.Errorf("no agenda items found in the Bundestag plan")
	}
	seen := map[string]int{}
	for i := range items {
		it := &items[i]
		base := fmt.Sprintf("s%d-%s", it.SessionNo, strings.Trim(planKeyClean.ReplaceAllString(strings.ToLower(planKeyLabel(it.Label)), "-"), "-"))
		if it.Label == "" {
			base = fmt.Sprintf("s%d-%s", it.SessionNo, strings.Trim(planKeyClean.ReplaceAllString(strings.ToLower(it.Title), "-"), "-"))
		}
		seen[base]++
		it.Key = base
		if seen[base] > 1 {
			it.Key = fmt.Sprintf("%s-%d", base, seen[base])
		}
	}
	return items, nil
}

// plenaryItemsForSession returns the items of one sitting, in plan order.
func plenaryItemsForSession(items []planItem, sessionNo int) []planItem {
	var out []planItem
	for _, it := range items {
		if it.SessionNo == sessionNo {
			out = append(out, it)
		}
	}
	return out
}

var ablaufplanLink = regexp.MustCompile(`href="([^"]*Ablaufplan[^"]*\.pdf)"`)

// fetchBundestagAblaufplan downloads the planned-course PDF and extracts its text.
func fetchBundestagAblaufplan(ctx context.Context, client *http.Client) ([]planItem, error) {
	page, err := httpGetLimited(ctx, client, bundestagAgendaPage, 4*1024*1024)
	if err != nil {
		return nil, err
	}
	m := ablaufplanLink.FindSubmatch(page)
	if m == nil {
		return nil, fmt.Errorf("the planned course of the sittings is not published")
	}
	base, _ := url.Parse(bundestagAgendaPage)
	ref, err := url.Parse(string(m[1]))
	if err != nil {
		return nil, fmt.Errorf("the planned course link is invalid")
	}
	pdf, err := httpGetLimited(ctx, client, base.ResolveReference(ref).String(), 8*1024*1024)
	if err != nil {
		return nil, err
	}
	cmd := exec.CommandContext(ctx, "pdftotext", "-layout", "-enc", "UTF-8", "-", "-")
	cmd.Stdin = bytes.NewReader(pdf)
	var out bytes.Buffer
	cmd.Stdout = &out
	if err := cmd.Run(); err != nil {
		return nil, fmt.Errorf("the planned course could not be read")
	}
	return parseBundestagAblaufplan(out.String())
}

func httpGetLimited(ctx context.Context, client *http.Client, target string, limit int64) ([]byte, error) {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, target, nil)
	if err != nil {
		return nil, err
	}
	req.Header.Set("User-Agent", "JustAI livestream resolver")
	resp, err := client.Do(req)
	if err != nil {
		return nil, livestreamConnectionError(err)
	}
	defer resp.Body.Close()
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return nil, fmt.Errorf("the Bundestag returned HTTP %d", resp.StatusCode)
	}
	body, err := io.ReadAll(io.LimitReader(resp.Body, limit+1))
	if err != nil || int64(len(body)) > limit {
		return nil, fmt.Errorf("the Bundestag response could not be read")
	}
	return body, nil
}
