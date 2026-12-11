package server

import (
	"regexp"
	"slices"
	"strconv"
	"strings"

	"github.com/google/uuid"
)

// topicRef is what the detector needs to know about an agenda item.
type topicRef struct {
	ID      uuid.UUID
	Kind    string // EPL, TOP or ZP
	Numbers []int
	Label   string // "TOP 7, ZP 3": an item may hold numbers of several kinds
	Title   string
	Status  string // planned, active, done
	Order   int    // place in the plan
}

// numbersOf returns the item's numbers of one kind, from its kind and its label.
func (t topicRef) numbersOf(kind string) []int {
	var out []int
	if t.Kind == kind {
		out = append(out, t.Numbers...)
	}
	for _, ref := range parseAgendaLabel(t.Label) {
		if ref.Kind == kind {
			out = append(out, ref.Numbers...)
		}
	}
	return out
}

// Number words the recognizer may write instead of digits ("Tagesordnungspunkt sieben").
const germanUnitWords = `ein|zwei|drei|vier|fünf|sechs|sieben|acht|neun`
const germanTensWords = `zwanzig|dreißig|dreissig|vierzig|fünfzig|sechzig|siebzig|achtzig|neunzig`
const topicNumberWord = `(?:(?:` + germanUnitWords + `)und(?:` + germanTensWords + `)|` + germanTensWords + `|dreizehn|vierzehn|fünfzehn|sechzehn|siebzehn|achtzehn|neunzehn|zehn|elf|zwölf|eins|zwei|drei|vier|fünf|sechs|sieben|acht|neun)`

var germanNumberWords = map[string]int{
	"eins": 1, "ein": 1, "zwei": 2, "drei": 3, "vier": 4, "fünf": 5, "sechs": 6, "sieben": 7, "acht": 8, "neun": 9,
	"zehn": 10, "elf": 11, "zwölf": 12, "dreizehn": 13, "vierzehn": 14, "fünfzehn": 15, "sechzehn": 16,
	"siebzehn": 17, "achtzehn": 18, "neunzehn": 19, "zwanzig": 20, "dreißig": 30, "dreissig": 30,
	"vierzig": 40, "fünfzig": 50, "sechzig": 60, "siebzig": 70, "achtzig": 80, "neunzig": 90,
}

var compoundNumberWord = regexp.MustCompile(`^(` + germanUnitWords + `)und(` + germanTensWords + `)$`)

func germanNumberWord(word string) (int, bool) {
	if m := compoundNumberWord.FindStringSubmatch(word); m != nil {
		return germanNumberWords[m[1]] + germanNumberWords[m[2]], true
	}
	if word == "ein" {
		return 0, false // only inside a compound
	}
	n, ok := germanNumberWords[word]
	return n, ok
}

// What may stand between an item keyword and its number. The recognizer sometimes ends
// a sentence after the keyword ("Wir kommen jetzt zum Tagesordnungspunkt. 3 a bis 3 d.").
const topicKeywordGap = `\s*[.:,]?\s+`

// Words the chair puts between "wir kommen" and "zu".
// "Ich komme jetzt auf zu ..." (sitting 115) and "Ich komme zurück zum ..." count too.
const topicCallFillers = `(?:(?:nun|jetzt|damit|dann|nunmehr|zunächst|abschließend|als\s+nächstes|auf|zurück)\s+)*`

var (
	// The chair calls an item up with "Ich rufe ... auf" or "Wir kommen zu ...". Word
	// boundaries keep "Zwischenrufe" and "rufen" from counting.
	// "Wir kommen jetzt zum Einzelplan 17" and "Kommen wir damit zur ..." count too.
	// Go's \b knows only ASCII letters, so "zur" would end inside "zurück" ("Ich komme
	// zurück auf ..." is no call); the end of "zu/zum/zur" is checked against all letters.
	topicTrigger = regexp.MustCompile(`(?i)\b(?:((?:ich\s+)?rufe|rufen\s+wir|treten\s+wir\s+ein)\b|(?:kommen\s+wir|wir\s+kommen|ich\s+komme)\s+` + topicCallFillers + `(?:zu|zum|zur)(?:$|[^\p{L}\p{N}_]))`)
	// A vote on an item ("Wir kommen zur Abstimmung über den Einzelplan 10") ends it.
	topicVote = regexp.MustCompile(`^[[:punct:]\s]*abstimmung\b`)
	topicEPL  = regexp.MustCompile(`\beinzelpl(?:an|ans|äne|änen)` + topicKeywordGap + `((?:\d{1,2}(?:\s*(?:,|und|bis)\s*)?)+)`)
	// The chair reads Roman item numbers out as "Römisch 2", and the recognizer writes them that way.
	// The recognizer may join a sub-item letter to its number ("28a"), and the chair may say
	// "Zusatztagesordnungspunkt" for "Zusatzpunkt".
	topicTOP = regexp.MustCompile(`\b(?:tagesordnungspunkt(?:e|en)?|top)` + topicKeywordGap + `((?:römisch\s+)?(?:\d+[a-z]?|[ivx]+|` + topicNumberWord + `)\b(?:\s*[a-z]\b)?(?:\s*(?:,|und|bis)\s*(?:(?:dem|den|der)\s+)?(?:(?:tagesordnungspunkt(?:e|en)?|top)\s+)?(?:römisch\s+)?(?:\d+[a-z]?|[ivx]+|` + topicNumberWord + `)\b(?:\s*[a-z]\b)?)*)`)
	topicZP  = regexp.MustCompile(`\bzusatz(?:tagesordnungs)?punkt(?:e|en)?` + topicKeywordGap + `((?:\d+[a-z]?|` + topicNumberWord + `)\b(?:\s*[a-z]\b)?(?:\s*(?:,|und|bis)\s*(?:(?:dem|den|der)\s+)?(?:zusatz(?:tagesordnungs)?punkt(?:e|en)?\s+)?(?:\d+[a-z]?|` + topicNumberWord + `)\b(?:\s*[a-z]\b)?)*)`)
	// The chair closes the sitting ("Ich schließe die Sitzung"), says the agenda is done
	// ("Wir sind nun am Ende unserer heutigen Tagesordnung") or calls the next sitting
	// ("Ich berufe die nächste Sitzung ... ein"). Speech recognition often writes
	// "Tagesordnungspunkt" for "Tagesordnung" and "rufe" for "berufe".
	topicClose = regexp.MustCompile(`\b(ich\s+schließe\s+die\s+sitzung|die\s+sitzung\s+ist\s+geschlossen|schließe\s+ich\s+die\s+sitzung|(?:wir\s+sind|sind\s+wir)\s+(?:(?:nun|jetzt|damit|somit)\s+)*am\s+(?:ende|schluss)\s+(?:unserer|der)\s+(?:heutigen\s+)?tagesordnung\w*|(?:die\s+)?tagesordnung\s+ist\s+(?:(?:damit|somit|nun)\s+)*(?:erschöpft|abgearbeitet|erledigt)|(?:be)?rufe\s+(?:ich\s+)?(?:die\s+)?nächste\s+sitzung|nächste\s+sitzung\s+(?:des\s+deutschen\s+bundestages\s+)?berufe\s+ich)`)
	topicWords = regexp.MustCompile(`[a-zäöüß]{5,}`)
	// The live recognizer finalizes about two seconds at a time and can drop the start
	// of "Ich rufe auf den Tagesordnungspunkt 27a" (sitting 116: "es zu übermitteln. Auf
	// den Tagesordnungspunkt 27a"). "Auf den" or "auf die" opening a sentence right before
	// an item keyword is that call. The span is group 1, so the keyword stays after it.
	orphanTopicCall = regexp.MustCompile(`(?i)(?:^|[.!?:;]\s*)(auf\s+(?:den|die)\s+)(?:zusatz(?:tagesordnungs)?punkt|tagesordnungspunkt|top\b|einzelpl)`)
)

// topicCallSpans returns where the chair calls an item up in text, in order: the
// trigger phrases, and calls whose "Ich rufe" the recognizer dropped.
func topicCallSpans(text string) [][]int {
	spans := topicTrigger.FindAllStringIndex(text, -1)
	orphans := orphanTopicCall.FindAllStringSubmatchIndex(text, -1)
	if len(orphans) == 0 {
		return spans
	}
	for _, m := range orphans {
		spans = append(spans, []int{m[2], m[3]})
	}
	slices.SortFunc(spans, func(a, b []int) int { return a[0] - b[0] })
	return spans
}

// hasTopicCall reports whether text holds a call of an item.
func hasTopicCall(text string) bool {
	return topicTrigger.MatchString(text) || orphanTopicCall.MatchString(text)
}

// isOrphanCall: the call is one whose "Ich rufe" was lost, so only a number counts.
func isOrphanCall(span string) bool {
	return strings.HasPrefix(strings.ToLower(span), "auf")
}

// Common words that carry no topic meaning in an agenda title.
var topicStopwords = map[string]bool{
	"nukleare": true, "sicherheit": false, "bundesministeriums": true, "bundesministerium": true,
	"geschäftsbereich": true, "beratung": true, "entwurf": true, "gesetz": false, "deutschen": true,
	"bundestag": false, "bundestages": false, "unabhängiger": false, "sowie": true, "dritte": true, "zweite": true,
}

func intersects(a, b []int) bool {
	for _, x := range a {
		for _, y := range b {
			if x == y {
				return true
			}
		}
	}
	return false
}

var listNumberSplit = regexp.MustCompile(`[^0-9a-zäöüß]+`)

var numberWithLetter = regexp.MustCompile(`^(\d+)[a-z]$`)

// listNumbers reads "08 und 20", "2 a bis 2 c" or "II, III" into numbers.
func listNumbers(raw string) []int {
	var out []int
	raw = strings.ReplaceAll(strings.ToLower(raw), "römisch", " ")
	for _, part := range listNumberSplit.Split(raw, -1) {
		if part == "" {
			continue
		}
		if m := numberWithLetter.FindStringSubmatch(part); m != nil {
			part = m[1] // "28a" is item 28
		}
		if n, err := strconv.Atoi(part); err == nil {
			out = append(out, n)
		} else if n, ok := germanNumberWord(part); ok {
			out = append(out, n)
		} else if n, ok := romanToInt(strings.ToUpper(part)); ok {
			out = append(out, n)
		}
	}
	return out
}

func titleTokens(title string) []string {
	var out []string
	for _, w := range topicWords.FindAllString(strings.ToLower(title), -1) {
		if topicStopwords[w] {
			continue
		}
		out = append(out, w)
	}
	return out
}

// Providers may finalize the chair's introductory phrase before the item number.
// Carry only an unfinished call, never a whole preceding speech.
// The live recognizer finalizes about two seconds at a time and may cut a keyword
// ("Tagesordnungs" / "punkt sieben"), so the parts of a keyword count too.
var unfinishedTopicCall = regexp.MustCompile(`(?i)\b(?:ich\s+rufe|ich\s+komme|wir\s+kommen|kommen\s+wir)(?:[[:punct:]\s]+(?:jetzt|nun|damit|dann|nunmehr|auf|zurück|zu|zum|zur|den|die|das|dem|der|einzelplan|einzelpläne|einzelplänen|tagesordnungspunkte?n?|tagesordnungs|tagesordnung|zusatzpunkte?n?|zusatztagesordnungspunkte?n?|zusatztagesordnungs|zusatz|top|römisch))*[[:punct:]\s]*$`)

// splitKeyword rejoins a keyword the recognizer cut in two ("tagesordnungs punkt").
var splitKeyword = regexp.MustCompile(`\b(zusatztagesordnungs|tagesordnungs|zusatz)[\s-]+(punkt)`)

// callText lower-cases a candidate and rejoins cut keywords.
func callText(text string) string {
	return splitKeyword.ReplaceAllString(strings.ToLower(text), "${1}${2}")
}

type topicCallBuffer struct {
	text  string
	endMs int64
}

func (b *topicCallBuffer) candidate(text string, startMs, endMs int64) string {
	candidate := text
	if b.text != "" && startMs <= b.endMs+10000 && !hasTopicCall(text) {
		candidate = b.text + " " + text
	}
	b.text = ""
	if suffix := unfinishedTopicCall.FindString(candidate); suffix != "" && len(suffix) <= 160 {
		b.text = suffix
		b.endMs = endMs
	}
	return candidate
}

func namedNumbers(re *regexp.Regexp, text string) []int {
	var out []int
	for _, m := range re.FindAllStringSubmatch(text, -1) {
		out = append(out, listNumbers(m[1])...)
	}
	return out
}

// opensTopicCall reports a line holding the chair's call of an item (not a vote), so a
// boundary found on the following line can start where the call began.
func opensTopicCall(text string) bool {
	lower := callText(text)
	if unfinishedTopicCall.MatchString(lower) {
		return true // "... Wir kommen" with the rest on the next line
	}
	calls := topicCallSpans(lower)
	return len(calls) > 0 && !topicVote.MatchString(lower[calls[len(calls)-1][1]:])
}

// detectTopicAnnouncement finds which unfinished agenda item the chair just called up.
// It returns the index into topics, or -1. Items already done are never matched again,
// which keeps a repeated mention (for example after a recess) from reopening them.
func detectTopicAnnouncement(text string, topics []topicRef) int {
	lower := callText(text)
	calls := topicCallSpans(lower)
	if len(calls) == 0 {
		return -1
	}
	// Only what follows the last call names the item; earlier words belong to the
	// previous item (for example the vote that just closed it).
	last := calls[len(calls)-1]
	// Speakers say "Ich komme zum Schluss" too, so that phrase counts only with a number.
	// A call that lost its "Ich rufe" is trusted only with a number, too.
	byNumberOnly := strings.HasPrefix(lower[last[0]:last[1]], "ich komme") || isOrphanCall(lower[last[0]:last[1]])
	lower = lower[last[1]:]
	if topicVote.MatchString(lower) {
		return -1
	}
	// Every number named after the call counts: the chair sometimes corrects a slip
	// ("Tagesordnungspunkt 4, die Tagesordnungspunkte Römisch 2 und Römisch 3").
	epl, top, zp := namedNumbers(topicEPL, lower), namedNumbers(topicTOP, lower), namedNumbers(topicZP, lower)
	for i, t := range topics {
		if t.Status == "done" {
			continue
		}
		if intersects(epl, t.numbersOf("EPL")) || intersects(top, t.numbersOf("TOP")) || intersects(zp, t.numbersOf("ZP")) {
			return i
		}
	}
	if i := clippedNumberMatch(top, zp, topics); i >= 0 {
		return i
	}
	if len(epl)+len(top)+len(zp) > 0 || byNumberOnly {
		return -1 // named by number, but not an item of this plan
	}
	// No number given: fall back to the item's title words ("Geschäftsbereich ... Verkehr").
	best, bestScore := -1, 0.0
	for i, t := range topics {
		if t.Status == "done" {
			continue
		}
		score, enough := titleScore(lower, t.Title)
		if len(titleTokens(t.Title)) == 1 && score == 1 && (strings.Contains(lower, "geschäftsbereich") || strings.Contains(lower, "einzelplan")) {
			enough = true
		}
		if enough && score > bestScore {
			best, bestScore = i, score
		}
	}
	return best
}

// titleScore is the share of an item's title words found in the text; enough means at
// least two words and most of the title.
func titleScore(lower, title string) (float64, bool) {
	tokens := titleTokens(title)
	if len(tokens) == 0 {
		return 0, false
	}
	hits := 0
	for _, w := range tokens {
		if strings.Contains(lower, w) {
			hits++
		}
	}
	score := float64(hits) / float64(len(tokens))
	return score, hits >= 2 && score >= 0.6
}

// clippedNumberMatch catches a number the recognizer cut short: German says the units
// first ("drei|zehn", "drei|undzwanzig"), and when the audio is split between the two
// halves only "drei" arrives. A single digit that no item of the plan carries is taken
// for the next open item whose number ends in it. Only the next two open items count,
// so a stray digit cannot jump ahead in the agenda.
func clippedNumberMatch(top, zp []int, topics []topicRef) int {
	// The recognizer may repeat a clipped number ("Zusatzpunkte 3 und 3" for "33 bis
	// 37", sitting 116): one number said twice is still one number.
	top, zp = slices.Compact(slices.Sorted(slices.Values(top))), slices.Compact(slices.Sorted(slices.Values(zp)))
	if len(top)+len(zp) != 1 {
		return -1
	}
	kind, n := "TOP", 0
	if len(top) == 1 {
		n = top[0]
	} else {
		kind, n = "ZP", zp[0]
	}
	if n < 1 || n > 9 {
		return -1
	}
	for _, t := range topics {
		if slices.Contains(t.numbersOf(kind), n) {
			return -1 // a real item of the plan
		}
	}
	// The plan continues after the last item that ran.
	from := 0
	for i, t := range topics {
		if t.Status == "active" || t.Status == "done" {
			from = i + 1
		}
	}
	seen := 0
	for i := from; i < len(topics) && seen < 2; i++ {
		if topics[i].Status != "planned" {
			continue
		}
		seen++
		for _, m := range topics[i].numbersOf(kind) {
			if m >= 10 && m%10 == n {
				return i
			}
		}
	}
	return -1
}

// isSittingClosed reports the chair closing the whole sitting.
func isSittingClosed(text string) bool {
	return topicClose.MatchString(strings.ToLower(text))
}

// mightAnnounceTopic is a cheap pre-check so ordinary speech never touches the database.
func mightAnnounceTopic(text string) bool {
	lower := strings.ToLower(text)
	return hasTopicCall(lower) || topicClose.MatchString(lower)
}
