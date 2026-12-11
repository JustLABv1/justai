package server

import (
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"
)

func detectorTopics() []topicRef {
	mk := func(kind string, title string, status string, numbers ...int) topicRef {
		return topicRef{ID: uuid.New(), Kind: kind, Numbers: numbers, Title: title, Status: status}
	}
	return []topicRef{
		mk("EPL", "Bundespräsident und Bundespräsidialamt, Bundestag, Bundesrat", "planned", 1, 2, 3),
		mk("EPL", "Finanzen, Bundesrechnungshof", "planned", 8, 20),
		mk("EPL", "Gesundheit", "planned", 15),
		mk("EPL", "Verkehr", "planned", 12),
		mk("EPL", "Umwelt, Klimaschutz, Naturschutz und nukleare Sicherheit", "planned", 16),
		mk("TOP", "Haushaltsbegleitgesetz 2027, Haushaltsgesetz 2027 (3. Beratung)", "planned", 2, 3),
		mk("ZP", "Aktuelle Debatte", "planned", 1),
	}
}

func TestDetectTopicAnnouncement(t *testing.T) {
	topics := detectorTopics()
	cases := []struct {
		text string
		want int
	}{
		{"Ich rufe jetzt den Einzelplan 15 Geschäftsbereich des Bundesministeriums für Gesundheit auf.", 2},
		{"Wir kommen nun zu den Einzelplänen 08 und 20.", 1},
		{"Ich rufe die Tagesordnungspunkte II und III auf.", 5},
		{"Ich rufe Tagesordnungspunkt 3 auf: Haushaltsgesetz 2027", 5},
		{"Ich rufe den Zusatzpunkt 1 auf", 6},
		{"Ich rufe nun den Geschäftsbereich des Bundesministeriums für Verkehr auf.", 3},
		{"Kommen wir zu Umwelt, Klimaschutz und Naturschutz.", 4},
		{"Der Einzelplan 10 ist damit angenommen. Wir kommen jetzt zum Einzelplan 15.", 2},
		{"Kommen wir damit zum Tagesordnungspunkt 3.", 5},
		// Sitting of 27 Nov 2026, as transcribed: a slip, then Roman numbers read out.
		{"Ich rufe auf die Tagesordnungspunkt 4. die Tagesordnungspunkte Römisch 2 und Römisch 3. Zweite und dritte Beratung", 5},
		{"Ich rufe den Tagesordnungspunkt Römisch III auf.", 5},
		// Sitting 114, as transcribed: the recognizer ends a sentence after the keyword.
		{"Damit schließe ich die Aussprache und beende die Aktuelle Stunde. Wir kommen jetzt zum Tagesordnungspunkt. 3 a bis 3 d. Ich bitte jetzt die Kolleginnen und Kollegen", 5},
		{"Ich rufe den Zusatzpunkt: 1 auf", 6},
		{"Wir kommen zum Einzelplan. 15.", 2},
		// Not announcements.
		{"Das war ein Zwischenruf aus der Fraktion, den ich rügen muss.", -1},
		{"Der Einzelplan 15 ist ein wichtiger Haushalt für uns alle.", -1},
		{"Ich rufe Einzelplan 99 auf.", -1},
		{"Wir müssen beim Verkehr dringend mehr tun.", -1},
		{"Wir kommen zur Abstimmung über den Einzelplan 15.", -1},
	}
	for _, c := range cases {
		if got := detectTopicAnnouncement(c.text, topics); got != c.want {
			t.Errorf("%q: got %d, want %d", c.text, got, c.want)
		}
	}
}

func TestDoneTopicsAreNotReopened(t *testing.T) {
	topics := detectorTopics()
	topics[2].Status = "done"
	if got := detectTopicAnnouncement("Ich rufe den Einzelplan 15 auf", topics); got != -1 {
		t.Fatalf("a finished item matched again: %d", got)
	}
}

func TestSittingCloseAndPrecheck(t *testing.T) {
	if !isSittingClosed("Damit ist die Tagesordnung erledigt. Ich schließe die Sitzung.") || !isSittingClosed("Die Sitzung ist geschlossen") {
		t.Error("closing not detected")
	}
	for _, text := range []string{
		"Wir sind nun am Ende unserer heutigen Tagesordnung.",
		"Wir sind nun am Ende unserer heutigen Tagesordnungspunkt", // sitting 112, as transcribed
		"Damit sind wir am Schluss der Tagesordnung.",
		"Die Tagesordnung ist damit erschöpft.",
		"Ich berufe die nächste Sitzung des Deutschen Bundestages auf morgen ein.",
		"Ich rufe die nächste Sitzung des Deutschen Bundestages ein.", // sitting 112, as transcribed
		"Die nächste Sitzung des Deutschen Bundestages berufe ich ein auf Freitag.",
	} {
		if !isSittingClosed(text) {
			t.Errorf("closing not detected: %q", text)
		}
	}
	for _, text := range []string{
		"Wir schließen die Aussprache",
		"Am Ende der Tagesordnung steht heute die Abstimmung.",
		"Ich rufe den Tagesordnungspunkt 4 auf",
		"In der nächsten Sitzungswoche beraten wir das weiter.",
	} {
		if isSittingClosed(text) {
			t.Errorf("not a close of the sitting: %q", text)
		}
	}
	if mightAnnounceTopic("Das Wort hat der Kollege Müller.") || !mightAnnounceTopic("Ich rufe den Tagesordnungspunkt 4 auf") {
		t.Error("precheck wrong")
	}
}

func TestHousingBudgetCallAcrossFinalSegments(t *testing.T) {
	topics := []topicRef{{Kind: "EPL", Numbers: []int{25}, Title: "Wohnen, Stadtentwicklung und Bauwesen", Status: "planned"}}
	for _, segments := range [][]string{
		{"Ich rufe auf: den Einzelplan 25. Bundesministerium für Wohnen, Stadtentwicklung, und Bauwesen mit dem Beschluss mit den Beschlussempfehlungen des Haushaltsausschusses auf ist auf Drucksache 19-9061. und 9062."},
		{"Vielen Dank. Ich rufe auf:", "den Einzelplan", "25. Bundesministerium für Wohnen, Stadtentwicklung, und Bauwesen."},
	} {
		var pending topicCallBuffer
		for i, text := range segments {
			offset := int64(i * 2000)
			got := detectTopicAnnouncement(pending.candidate(text, offset, offset+2000), topics)
			if (got == 0) != (i == len(segments)-1) {
				t.Fatalf("segment %q: match %d", text, got)
			}
		}
	}
	var pending topicCallBuffer
	pending.candidate("Ich rufe auf:", 0, 2000)
	if detectTopicAnnouncement(pending.candidate("den Einzelplan 25.", 30000, 32000), topics) != -1 {
		t.Fatal("an expired call matched a later mention")
	}
}

// Sitting 112: the chair's "Wir kommen" was finalised on its own line.
func TestCallSplitAfterWirKommen(t *testing.T) {
	topics := []topicRef{
		{Kind: "EPL", Numbers: []int{10}, Title: "Landwirtschaft, Ernährung und Heimat", Status: "active"},
		{Kind: "EPL", Numbers: []int{17}, Title: "Bildung, Familie, Senioren, Frauen und Jugend", Status: "planned"},
	}
	var pending topicCallBuffer
	lines := []string{"Keiner der Einzelplan 10 ist da.", "ist damit angenommen. Wir kommen", "jetzt zum Einzelplan 17.", "Bundesministerium für Bildung, Familie, Senioren,"}
	for i, text := range lines {
		got := detectTopicAnnouncement(pending.candidate(text, int64(i)*2000, int64(i)*2000+2000), topics)
		if want := map[bool]int{true: 1, false: -1}[i == 2]; got != want {
			t.Fatalf("line %q: got %d, want %d", text, got, want)
		}
	}
}

func TestOpensTopicCall(t *testing.T) {
	for text, want := range map[string]bool{
		"Ich rufe die Einzelpläne 32 Bundesschuld und":                  true,
		"ist damit angenommen. Wir kommen":                              true,
		"Wir kommen zur Abstimmung über den Einzelplan 60.":             false,
		"60 Allgemeine Finanzverwaltung. mit den Beschlussempfehlungen": false,
	} {
		if got := opensTopicCall(text); got != want {
			t.Errorf("%q: got %v, want %v", text, got, want)
		}
	}
}

// Sitting 115: an item whose label names a TOP and a ZP, and calls with number words.
func TestDetectCombinedItemsAndNumberWords(t *testing.T) {
	topics := []topicRef{
		{ID: uuid.New(), Kind: "TOP", Numbers: []int{7}, Label: "TOP 7, ZP 3", Title: "Modernisierung des Städtebau- und Raumordnungsrechts", Status: "planned"},
		{ID: uuid.New(), Kind: "ZP", Numbers: []int{5, 6, 7, 8, 9, 10, 11, 31, 32}, Label: "ZP 5 - ZP 11, ZP 31, 32", Title: "Energiepolitik", Status: "planned"},
		{ID: uuid.New(), Kind: "TOP", Numbers: []int{28}, Label: "TOP 28, ZP 12", Title: "Überweisungen im vereinfachten Verfahren", Status: "planned"},
		{ID: uuid.New(), Kind: "TOP", Numbers: []int{12}, Label: "TOP 12", Title: "Bürokratierückbau im BMLEH, Agrarpolitik, Nutzhanf", Status: "planned"},
		{ID: uuid.New(), Kind: "TOP", Numbers: []int{21}, Label: "TOP 21, ZP 20, ZP 21", Title: "Arbeitsbedingungen in der Paketzustellung", Status: "planned"},
	}
	for text, want := range map[string]int{
		"Ich rufe den Tagesordnungspunkt 7 und den Zusatzpunkt 3 auf.":           0,
		"Ich rufe den Zusatzpunkt 3 auf.":                                        0,
		"Ich rufe Tagesordnungspunkt sieben sowie Zusatzpunkt drei auf.":         0,
		"Ich rufe die Zusatzpunkte 5 bis 11 sowie 31 und 32 auf.":                1,
		"Wir kommen zu den Zusatzpunkten fünf bis elf.":                          1,
		"Ich rufe Tagesordnungspunkt 12 auf.":                                    3,
		"Ich rufe den Zusatzpunkt 12 auf.":                                       2,
		"Ich rufe Tagesordnungspunkt einundzwanzig und Zusatzpunkt zwanzig auf.": 4,
		"Ich rufe Tagesordnungspunkt 9 auf.":                                     -1,
		// Sitting 115, as transcribed: "Ich komme ... zu", letters joined to numbers, and
		// "Zusatztagesordnungspunkte" (which must not be read as TOP 12).
		"Ich komme jetzt auf zu Tagesordnungspunkten 28a und c bis 28g sowie zu Zusatztagesordnungspunkte 12a und 12b.": 2,
		"Ich komme zu den Zusatztagesordnungspunkten 12a und 12b.":                                                      2,
		"Ich komme jetzt zurück zum Tagesordnungspunkt 21.":                                                             4,
		// Speakers say "Ich komme ..." as well; without a number it is no call.
		"Ich komme zum Schluss: Überweisungen im vereinfachten Verfahren sind gut.": -1,
	} {
		if got := detectTopicAnnouncement(text, topics); got != want {
			t.Errorf("%q: got %d, want %d", text, got, want)
		}
	}
	if got := listNumbers("fünf bis elf, zwölf und dreiundzwanzig"); len(got) != 4 || got[0] != 5 || got[3] != 23 {
		t.Errorf("number words = %v", got)
	}
}

// Sitting 115: the live recognizer finalizes about two seconds at a time, so a call is
// spread over several segments and may cut a keyword in two.
func TestCallSpreadOverShortSegments(t *testing.T) {
	topics := []topicRef{
		{Kind: "TOP", Numbers: []int{7}, Label: "TOP 7, ZP 3", Title: "Modernisierung des Städtebau- und Raumordnungsrechts", Status: "planned"},
		{Kind: "TOP", Numbers: []int{8}, Label: "TOP 8, ZP 4", Title: "Bekämpfung von Rechtsextremismus", Status: "planned"},
	}
	for _, lines := range [][]string{
		{"Die Sitzung ist eröffnet. Ich rufe die Tagesordnungspunkte", "sieben und", "Zusatzpunkt drei auf."},
		{"Ich rufe den Tagesordnungs", "punkt sieben auf."},
		{"Ich rufe den Zusatz-", "punkt drei auf."},
		{"Ich komme jetzt", "zu Tagesordnungspunkt 7a", "bis 7c."},
		{"Guten Morgen. Ich rufe", "den Tagesordnungspunkt 7", "sowie den Zusatzpunkt 3 auf."},
	} {
		var pending topicCallBuffer
		matched := -1
		for i, text := range lines {
			if got := detectTopicAnnouncement(pending.candidate(text, int64(i)*2000, int64(i)*2000+2000), topics); got >= 0 && matched < 0 {
				matched = got
			}
		}
		if matched != 0 {
			t.Errorf("%q: matched %d", lines, matched)
		}
	}
}

// Sitting 115: "Tagesordnungspunkt dreizehn" arrived as "Tagesordnungspunkt 3." because
// the audio was split between "drei" and "zehn". TOP 3 is not on the plan; TOP 13 is next.
func TestClippedNumberMeansTheNextItem(t *testing.T) {
	topics := []topicRef{
		{ID: uuid.New(), Kind: "TOP", Numbers: []int{12}, Label: "TOP 12", Title: "Bürokratierückbau", Status: "planned"},
		{ID: uuid.New(), Kind: "ZP", Numbers: []int{38}, Label: "ZP 38", Title: "Einspruch gegen Ordnungsmaßnahme", Status: "active"},
		{ID: uuid.New(), Kind: "TOP", Numbers: []int{13}, Label: "TOP 13", Title: "Kinder- und Jugendschutz, Schulpolitik", Status: "planned"},
		{ID: uuid.New(), Kind: "ZP", Numbers: []int{15, 16, 17}, Label: "ZP 15 - ZP 17", Title: "Modernisierung der Arbeitsförderung", Status: "planned"},
		{ID: uuid.New(), Kind: "TOP", Numbers: []int{15}, Label: "TOP 15", Title: "Tier- und Pflanzenschutz", Status: "planned"},
		{ID: uuid.New(), Kind: "TOP", Numbers: []int{23}, Label: "TOP 23", Title: "Wärmeplanung", Status: "planned"},
	}
	for text, want := range map[string]int{
		"Ich rufe jetzt auf den Tagesordnungspunkt 3.": 2,
		"Ich rufe den Zusatzpunkt 5 auf.":              3,  // ZP 15, the next ZP item
		"Ich rufe Tagesordnungspunkt 5 auf.":           -1, // TOP 15 is third in line, too far ahead
		"Ich rufe Tagesordnungspunkt 2 auf.":           -1, // TOP 12 lies behind
		"Ich rufe Tagesordnungspunkt 13 auf.":          2,
	} {
		if got := detectTopicAnnouncement(text, topics); got != want {
			t.Errorf("%q: got %d, want %d", text, got, want)
		}
	}
	// A digit that is a real item of the plan is never read as a longer number.
	withThree := append([]topicRef{{ID: uuid.New(), Kind: "TOP", Numbers: []int{3}, Label: "TOP 3", Title: "Haushalt", Status: "planned"}}, topics...)
	if got := detectTopicAnnouncement("Ich rufe jetzt auf den Tagesordnungspunkt 3.", withThree); got != 0 {
		t.Errorf("real TOP 3: got %d, want 0", got)
	}
}

// Sitting 116, as transcribed: the recognizer dropped "Ich rufe" of the call of TOP 27,
// and the chair had just referred back to an item of the day before.
func TestCallWithoutRufe(t *testing.T) {
	topics := []topicRef{
		{Kind: "TOP", Numbers: []int{22}, Title: "Wehrdienst", Status: "planned"},
		{Kind: "TOP", Numbers: []int{23}, Title: "Rente", Status: "planned"},
		{Kind: "TOP", Numbers: []int{27}, Title: "Heizkosten", Status: "planned"},
	}
	var pending topicCallBuffer
	lines := []string{
		"Ich komme zurück auf ein Gesottungsprojekt.",
		"Tagesordnungspunkt gestern.",
		"und zwar hat der Abgeordnete",
		"es zu übermitteln. Auf den Tagesordnungspunkt 7",
		"Drucksache 20/27a.",
		"bis 27 d.",
		"auf den Tagesordnungspunkt 27a.",
		"Vorlagen zu fossilen",
	}
	for i, text := range lines {
		candidate := pending.candidate(text, int64(i)*2000, int64(i)*2000+2000)
		if !mightAnnounceTopic(candidate) && i == 6 {
			t.Fatalf("line %q is not taken for a call", text)
		}
		got := detectTopicAnnouncement(candidate, topics)
		if want := map[bool]int{true: 2, false: -1}[i == 6]; got != want {
			t.Fatalf("line %q: got %d, want %d", text, got, want)
		}
	}
	// The fragment naming a number outside the plan is logged as heard.
	if reason := unmatchedCall("es zu übermitteln. Auf den Tagesordnungspunkt 7", topics); reason != "unknown_number" {
		t.Fatalf("unmatched reason = %q", reason)
	}
	// "auf den" inside a sentence, or without an item keyword, is no call.
	for _, text := range []string{
		"Wir warten noch auf den Tagesordnungspunkt 27.",
		"Ich komme zurück auf den Tagesordnungspunkt 27 von gestern.",
		"Auf den Kollegen Brandner komme ich gleich zurück.",
		"Auf die Tagesordnung.",
	} {
		if got := detectTopicAnnouncement(text, topics); got != -1 {
			t.Errorf("%q: got %d, want -1", text, got)
		}
	}
}

// Go's \b takes "ü" for a word boundary, so "zur" used to match inside "zurück".
func TestComingBackIsNoCall(t *testing.T) {
	topics := []topicRef{{Kind: "TOP", Numbers: []int{8}, Title: "Wehrdienst", Status: "planned"}}
	for text, want := range map[string]int{
		"Ich komme zurück auf ein Gesottungsprojekt. Tagesordnungspunkt 8 von gestern.": -1,
		"Ich komme zurück zum Tagesordnungspunkt 8.":                                    0,
		"Wir kommen jetzt zum Tagesordnungspunkt 8.":                                    0,
		"Wir kommen zur Abstimmung über Tagesordnungspunkt 8.":                          -1,
	} {
		if got := detectTopicAnnouncement(text, topics); got != want {
			t.Errorf("%q: got %d, want %d", text, got, want)
		}
	}
	if reason := unmatchedCall("Ich komme zurück auf ein Tagesordnungspunkt 8 von gestern.", topics); reason != "" {
		t.Errorf("a reference back was logged as a call: %q", reason)
	}
	// "Wir kommen" at the end of a line still waits for the rest.
	if !opensTopicCall("ist damit angenommen. Wir kommen zum") {
		t.Error("an unfinished call is not kept")
	}
}

func TestDueTopics(t *testing.T) {
	now := time.Date(2026, 12, 11, 12, 31, 0, 0, time.UTC)
	at := func(h, m int) *time.Time { v := time.Date(2026, 12, 11, h, m, 0, 0, time.UTC); return &v }
	// Sitting 116: the capture began during TOP 26; TOP 27 was due at 12:10.
	items := []topicAIItem{
		{Label: "TOP 22", Starts: at(8, 0)}, {Label: "TOP 23", Starts: at(9, 10)}, {Label: "ZP 33", Starts: at(10, 20)},
		{Label: "ZP 40", Starts: at(10, 55)}, {Label: "TOP 25", Starts: at(11, 0)}, {Label: "TOP 26", Starts: at(11, 35)},
		{Label: "TOP 27", Starts: at(12, 10)}, {Label: "TOP 28", Starts: at(13, 30)},
	}
	var got []string
	for _, item := range dueTopics(items, now) {
		got = append(got, item.Label)
	}
	if strings.Join(got, ",") != "TOP 25,TOP 26,TOP 27" {
		t.Fatalf("due items = %v", got)
	}
	// Before anything is due, the plan's first items.
	if due := dueTopics(items, at(6, 0).Add(0)); len(due) != 3 || due[0].Label != "TOP 22" {
		t.Fatalf("early due items = %+v", due)
	}
}

// Sitting 116: "Jetzt rufe ich auf die Zusatzpunkte 3 und 3." was the call of ZP 33 - ZP 37.
func TestRepeatedClippedNumber(t *testing.T) {
	topics := []topicRef{
		{Kind: "TOP", Numbers: []int{23}, Title: "Klimapolitik", Status: "active"},
		{Kind: "ZP", Numbers: []int{33, 34, 35, 36, 37}, Title: "Bekämpfung der Steuerhinterziehung", Status: "planned"},
		{Kind: "ZP", Numbers: []int{40, 41, 42}, Title: "Einspruch gegen Ordnungsmaßnahmen", Status: "planned"},
	}
	if got := detectTopicAnnouncement("Jetzt rufe ich auf die Zusatzpunkte 3 und 3.", topics); got != 1 {
		t.Fatalf("got %d, want 1", got)
	}
	if got := detectTopicAnnouncement("Jetzt rufe ich auf die Zusatzpunkte 3 und 4.", topics); got != -1 {
		t.Fatalf("two different clipped numbers: got %d, want -1", got)
	}
}
