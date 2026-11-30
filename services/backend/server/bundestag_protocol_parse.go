package server

import (
	"bytes"
	"encoding/xml"
	"errors"
	"fmt"
	"io"
	"regexp"
	"strconv"
	"strings"
	"time"
	"unicode/utf8"
)

// The Bundestag publishes the stenographic record of every plenary sitting as XML
// (dbtplenarprotokoll.dtd, structured since the 19th electoral term). Its
// <sitzungsverlauf> holds the sitting in order: the opening, one block per agenda item
// and the close. Each speech (<rede>) names its speaker; the chair takes the floor with
// a <name> element (or a paragraph of class "N"). Interjections and applause are
// <kommentar> elements. The record has no timestamps, only the sitting's start and end.

// protocolSpeaker is one person speaking in the sitting.
type protocolSpeaker struct {
	Name  string
	Group string // parliamentary group as printed, e.g. "SPD"
	Role  string // office, e.g. "Bundesministerin BMI" or "Vizepräsidentin"
}

func (s protocolSpeaker) displayName() string {
	return announcedSpeaker(s).displayName()
}

// protocolItem is one agenda item ("Tagesordnungspunkt 6", "Zusatzpunkt 3 und 4").
type protocolItem struct {
	Key     string `json:"key"`
	Kind    string `json:"kind"` // "TOP", "ZP" or "" for other items such as "Zur Geschäftsordnung"
	Label   string `json:"label"`
	Numbers []int  `json:"numbers"`
	Title   string `json:"title"`
	// Speakers counts the speeches given under the item.
	Speeches int `json:"speeches"`
}

// protocolLine is one paragraph of the record. Speaker and Item index into the
// protocol's lists and are -1 when unknown (Item: before the first or after the last
// agenda item).
type protocolLine struct {
	Speaker int
	Item    int
	Text    string
	StartMs int64
	EndMs   int64
}

type plenaryProtocol struct {
	SourceURL   string
	Wahlperiode int
	Number      int
	StartAt     time.Time
	EndAt       time.Time
	Speakers    []protocolSpeaker
	Items       []protocolItem
	Lines       []protocolLine
}

// xmlNode is a minimal DOM: element nodes keep their children in document order and
// text nodes (Name "") their character data, so mixed content reads as printed.
type xmlNode struct {
	Name  string
	Attr  map[string]string
	Kids  []*xmlNode
	Value string
}

func (n *xmlNode) child(name string) *xmlNode {
	for _, kid := range n.Kids {
		if kid.Name == name {
			return kid
		}
	}
	return nil
}

func (n *xmlNode) text() string {
	if n == nil {
		return ""
	}
	if n.Name == "" {
		return n.Value
	}
	var b strings.Builder
	for _, kid := range n.Kids {
		b.WriteString(kid.text())
	}
	return b.String()
}

func parseXMLTree(r io.Reader) (*xmlNode, error) {
	decoder := xml.NewDecoder(r)
	decoder.Strict = false
	decoder.Entity = xml.HTMLEntity
	decoder.AutoClose = xml.HTMLAutoClose
	var root *xmlNode
	var stack []*xmlNode
	for {
		token, err := decoder.Token()
		if errors.Is(err, io.EOF) {
			break
		}
		if err != nil {
			return nil, err
		}
		switch t := token.(type) {
		case xml.StartElement:
			node := &xmlNode{Name: t.Name.Local, Attr: map[string]string{}}
			for _, a := range t.Attr {
				node.Attr[a.Name.Local] = a.Value
			}
			if len(stack) > 0 {
				parent := stack[len(stack)-1]
				parent.Kids = append(parent.Kids, node)
			} else if root == nil {
				root = node
			}
			stack = append(stack, node)
		case xml.EndElement:
			if len(stack) > 0 {
				stack = stack[:len(stack)-1]
			}
		case xml.CharData:
			if len(stack) > 0 {
				parent := stack[len(stack)-1]
				parent.Kids = append(parent.Kids, &xmlNode{Value: string(t)})
			}
		}
	}
	if root == nil {
		return nil, fmt.Errorf("the protocol is empty")
	}
	return root, nil
}

var protocolSpace = regexp.MustCompile(`\s+`)

// cleanProtocolText folds the record's tabs, non-breaking spaces and line breaks.
func cleanProtocolText(value string) string {
	return strings.TrimSpace(protocolSpace.ReplaceAllString(strings.ReplaceAll(value, " ", " "), " "))
}

var (
	protocolChairName = regexp.MustCompile(`^((?:Alters|Vize)?[Pp]räsident(?:in)?)\s+(.+?):?$`)
	protocolItemID    = regexp.MustCompile(`^(Tagesordnungspunkte?|Zusatzpunkte?|Einzelpl(?:an|äne))\s*(.*)$`)
	// Agenda texts start with their own marker: "ZP 3 Erste Beratung …", "a) Beratung …",
	// "II Zweite und dritte Beratung …", "hier: Einzelplan 04 …".
	protocolTitleLead = regexp.MustCompile(`^(?:(?:ZP|TOP)\s*\d+[a-z]?\s+|[a-z]\)\s+|[IVX]{1,4}\.?\s+|hier:\s*)+`)
	// "Drucksache 19/32275", "Drucksachen 20/4675, 20/6521"
	protocolDocumentRef = regexp.MustCompile(`^Drucksachen?\s+\d`)
	// A title that ends a sentence or a bracket is complete.
	protocolTitleEnd = regexp.MustCompile(`[.!?)“"]$`)
)

// chairSpeaker reads "Vizepräsidentin Petra Pau:" as the chair's name and office.
func chairSpeaker(raw string) protocolSpeaker {
	text := strings.TrimSuffix(cleanProtocolText(raw), ":")
	if m := protocolChairName.FindStringSubmatch(text); m != nil {
		return protocolSpeaker{Name: strings.TrimSpace(m[2]), Role: m[1]}
	}
	return protocolSpeaker{Name: text}
}

// rednerSpeaker reads a <redner> element: title, first name, name affix, last name,
// and the group or, for members of the government and the Bundesrat, the office.
func rednerSpeaker(redner *xmlNode) protocolSpeaker {
	name := redner.child("name")
	if name == nil {
		return protocolSpeaker{}
	}
	var parts []string
	for _, field := range []string{"titel", "vorname", "namenszusatz", "nachname"} {
		if value := cleanProtocolText(name.child(field).text()); value != "" {
			parts = append(parts, value)
		}
	}
	speaker := protocolSpeaker{Name: strings.Join(parts, " "), Group: cleanProtocolText(name.child("fraktion").text())}
	if role := name.child("rolle"); role != nil {
		speaker.Role = cleanProtocolText(role.child("rolle_kurz").text())
		if speaker.Role == "" {
			speaker.Role = cleanProtocolText(role.child("rolle_lang").text())
		}
	}
	if land := cleanProtocolText(name.child("bdland").text()); land != "" && speaker.Role != "" && !strings.Contains(speaker.Role, land) {
		speaker.Role += " (" + land + ")"
	}
	return speaker
}

// protocolItemFor names an agenda item after its top-id attribute.
func protocolItemFor(topID string) protocolItem {
	id := cleanProtocolText(topID)
	item := protocolItem{Label: id}
	if m := protocolItemID.FindStringSubmatch(id); m != nil {
		switch {
		case strings.HasPrefix(m[1], "Zusatz"):
			item.Kind = "ZP"
		case strings.HasPrefix(m[1], "Einzelpl"):
			item.Kind = "EPL" // a budget week's single plans, as the live plan names them
		default:
			item.Kind = "TOP"
		}
		item.Label = strings.TrimSpace(item.Kind + " " + m[2])
		item.Numbers = listNumbers(m[2])
	}
	if item.Label == "" {
		item.Label = "Tagesordnungspunkt"
	}
	return item
}

// titleRank orders the agenda paragraphs that can name an item: the bold subject
// first, then the kind of reading ("Erste Beratung des … Entwurfs eines Gesetzes …").
func titleRank(class string) int {
	switch class {
	case "T_fett":
		return 1
	case "T_NaS", "T_ZP_NaS", "T_Beratung", "T_NaS_NaS":
		return 2
	}
	return 0
}

func clipProtocolText(value string, limit int) string {
	if utf8.RuneCountInString(value) <= limit {
		return value
	}
	runes := []rune(value)
	return strings.TrimSpace(string(runes[:limit-1])) + "…"
}

// parsePlenaryProtocol reads a dbtplenarprotokoll document.
func parsePlenaryProtocol(data []byte) (plenaryProtocol, error) {
	root, err := parseXMLTree(bytes.NewReader(data))
	if err != nil {
		return plenaryProtocol{}, fmt.Errorf("the protocol could not be read: %w", err)
	}
	if root.Name != "dbtplenarprotokoll" {
		return plenaryProtocol{}, fmt.Errorf("the document is no plenary protocol")
	}
	course := root.child("sitzungsverlauf")
	if course == nil {
		return plenaryProtocol{}, fmt.Errorf("the protocol has no record of the sitting")
	}
	var p plenaryProtocol
	p.Wahlperiode, _ = strconv.Atoi(strings.TrimSpace(root.Attr["wahlperiode"]))
	p.Number, _ = strconv.Atoi(strings.TrimSpace(root.Attr["sitzung-nr"]))
	p.StartAt, p.EndAt = protocolTimes(root.Attr["sitzung-datum"], root.Attr["sitzung-start-uhrzeit"], root.Attr["sitzung-ende-uhrzeit"])
	if p.StartAt.IsZero() {
		return plenaryProtocol{}, fmt.Errorf("the protocol has no date")
	}

	speakerIndex := map[string]int{}
	current := -1
	item := -1
	titleRanks := map[int]int{}
	setSpeaker := func(s protocolSpeaker) {
		if s.Name == "" {
			return
		}
		key := s.displayName()
		index, ok := speakerIndex[key]
		if !ok {
			index = len(p.Speakers)
			speakerIndex[key] = index
			p.Speakers = append(p.Speakers, s)
		}
		current = index
	}
	addLine := func(text string) {
		if text = cleanProtocolText(text); text != "" {
			p.Lines = append(p.Lines, protocolLine{Speaker: current, Item: item, Text: text})
		}
	}
	// The agenda paragraphs under an item name it. A subject printed over several
	// paragraphs of the same class ("Beschlussfassung über die" / "– Geschäftsordnung …")
	// continues the title; references to printed papers never are one.
	titleFrom, titleOpen := "", false
	considerTitle := func(class, text string) {
		rank := titleRank(class)
		title := cleanProtocolText(protocolTitleLead.ReplaceAllString(cleanProtocolText(text), ""))
		if item < 0 || rank == 0 || title == "" || protocolDocumentRef.MatchString(title) {
			titleOpen = false
			return
		}
		if titleOpen && class == titleFrom && !protocolTitleEnd.MatchString(p.Items[item].Title) {
			p.Items[item].Title = clipProtocolText(p.Items[item].Title+" "+title, 300)
			return
		}
		titleOpen = false
		if best, ok := titleRanks[item]; !ok || rank < best {
			p.Items[item].Title = clipProtocolText(title, 300)
			titleRanks[item] = rank
			titleFrom, titleOpen = class, true
		}
	}
	var walk func(block *xmlNode)
	walk = func(block *xmlNode) {
		for _, kid := range block.Kids {
			switch kid.Name {
			case "":
				continue // whitespace between elements
			case "name":
				setSpeaker(chairSpeaker(kid.text()))
			case "rede":
				if item >= 0 {
					p.Items[item].Speeches++
				}
				walk(kid)
			case "kommentar":
				// Applause and interjections belong to the passage they interrupt.
				text := cleanProtocolText(kid.text())
				if text == "" {
					continue
				}
				if n := len(p.Lines); n > 0 && p.Lines[n-1].Item == item {
					p.Lines[n-1].Text += " " + text
				} else {
					addLine(text)
				}
			case "p":
				class := kid.Attr["klasse"]
				switch {
				case class == "redner":
					if redner := kid.child("redner"); redner != nil {
						setSpeaker(rednerSpeaker(redner))
					}
				case class == "N":
					setSpeaker(chairSpeaker(kid.text()))
				case strings.HasPrefix(class, "AL_"):
					// Name lists of a recorded vote are an annex, not speech.
				default:
					text := kid.text()
					considerTitle(class, text)
					addLine(text)
					continue
				}
			}
			titleOpen = false
		}
	}
	keys := map[string]int{}
	for _, block := range course.Kids {
		switch block.Name {
		case "sitzungsbeginn":
			item = -1
			walk(block)
		case "tagesordnungspunkt":
			next := protocolItemFor(block.Attr["top-id"])
			base := strings.Trim(planKeyClean.ReplaceAllString(strings.ToLower(next.Label), "-"), "-")
			if base == "" {
				base = "item"
			}
			keys[base]++
			next.Key = base
			if keys[base] > 1 {
				next.Key = fmt.Sprintf("%s-%d", base, keys[base])
			}
			p.Items = append(p.Items, next)
			item = len(p.Items) - 1
			walk(block)
		case "sitzungsende":
			item = -1
			walk(block)
		}
	}
	for i := range p.Items {
		if p.Items[i].Title == "" {
			p.Items[i].Title = p.Items[i].Label
		}
		if p.Items[i].Numbers == nil {
			p.Items[i].Numbers = []int{}
		}
	}
	if len(p.Lines) == 0 {
		return plenaryProtocol{}, fmt.Errorf("the protocol has no text")
	}
	p.EndAt = estimateProtocolOffsets(p.Lines, p.StartAt, p.EndAt)
	return p, nil
}

var protocolLocation = func() *time.Location {
	location, err := time.LoadLocation("Europe/Berlin")
	if err != nil {
		return time.UTC
	}
	return location
}()

// protocolTimes reads "27.04.2023", "9:00" and "21:16". A sitting that ends after
// midnight ends on the next day; a missing end stays zero.
func protocolTimes(date, start, end string) (time.Time, time.Time) {
	day, err := time.ParseInLocation("02.01.2006", strings.TrimSpace(date), protocolLocation)
	if err != nil {
		return time.Time{}, time.Time{}
	}
	clock := func(value string) (time.Duration, bool) {
		value = strings.TrimSpace(strings.TrimSuffix(strings.TrimSpace(value), "Uhr"))
		parts := strings.FieldsFunc(value, func(r rune) bool { return r == ':' || r == '.' })
		if len(parts) == 0 || len(parts) > 2 {
			return 0, false
		}
		hours, err := strconv.Atoi(parts[0])
		if err != nil || hours < 0 || hours > 23 {
			return 0, false
		}
		minutes := 0
		if len(parts) == 2 {
			if minutes, err = strconv.Atoi(parts[1]); err != nil || minutes < 0 || minutes > 59 {
				return 0, false
			}
		}
		return time.Duration(hours)*time.Hour + time.Duration(minutes)*time.Minute, true
	}
	startClock, ok := clock(start)
	if !ok {
		startClock = 9 * time.Hour
	}
	startAt := time.Date(day.Year(), day.Month(), day.Day(), 0, 0, 0, 0, protocolLocation).Add(startClock)
	endClock, ok := clock(end)
	if !ok {
		return startAt, time.Time{}
	}
	endAt := time.Date(day.Year(), day.Month(), day.Day(), 0, 0, 0, 0, protocolLocation).Add(endClock)
	if !endAt.After(startAt) {
		endAt = endAt.Add(24 * time.Hour)
	}
	return startAt, endAt
}

const (
	// About 130 words a minute is a usual pace in the plenary.
	protocolDefaultMsPerWord = 460
	protocolMinMsPerWord     = 250
	protocolMaxMsPerWord     = 900
	protocolMinLineMs        = 1000
)

// estimateProtocolOffsets spreads the lines over the sitting by their length, since
// the record has no timestamps. With a known end the pace is fitted to the sitting's
// duration (within plausible bounds, as breaks are not marked). It returns the end.
func estimateProtocolOffsets(lines []protocolLine, startAt, endAt time.Time) time.Time {
	words := make([]int64, len(lines))
	var total int64
	for i, line := range lines {
		words[i] = int64(len(strings.Fields(line.Text)))
		total += words[i]
	}
	msPerWord := int64(protocolDefaultMsPerWord)
	if !endAt.IsZero() && total > 0 {
		msPerWord = min(max(endAt.Sub(startAt).Milliseconds()/total, protocolMinMsPerWord), protocolMaxMsPerWord)
	}
	var offset int64
	for i := range lines {
		lines[i].StartMs = offset
		offset += max(words[i]*msPerWord, protocolMinLineMs)
		lines[i].EndMs = offset
	}
	if endAt.IsZero() || endAt.Before(startAt.Add(time.Duration(offset)*time.Millisecond)) {
		endAt = startAt.Add(time.Duration(offset) * time.Millisecond)
	}
	return endAt
}

// itemBounds returns the offsets an agenda item spans, from its first line to the
// first line after it; ok is false for an item without lines.
func (p plenaryProtocol) itemBounds(item int) (start, end int64, ok bool) {
	first, last := -1, -1
	for i, line := range p.Lines {
		if line.Item == item {
			if first < 0 {
				first = i
			}
			last = i
		}
	}
	if first < 0 {
		return 0, 0, false
	}
	return p.Lines[first].StartMs, p.Lines[last].EndMs, true
}
