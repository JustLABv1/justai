package server

import (
	"os"
	"testing"
	"time"
)

func TestParseBundestagAblaufplan(t *testing.T) {
	text, err := os.ReadFile("testdata/bundestag_ablaufplan.txt")
	if err != nil {
		t.Fatal(err)
	}
	items, err := parseBundestagAblaufplan(string(text))
	if err != nil {
		t.Fatal(err)
	}
	berlin, _ := time.LoadLocation("Europe/Berlin")
	byKey := map[string]planItem{}
	for _, it := range items {
		byKey[it.Key] = it
	}
	first := items[0]
	if first.SessionNo != 110 || first.Kind != "EPL" || len(first.Numbers) != 3 || first.Numbers[2] != 3 {
		t.Fatalf("wrapped number column not joined: %+v", first)
	}
	if first.Title != "Bundespräsident und Bundespräsidialamt, Bundestag, Bundesrat" {
		t.Errorf("title = %q", first.Title)
	}
	if first.StartAt.In(berlin).Format("2006-01-02 15:04") != "2026-11-24 10:00" || first.EndAt.In(berlin).Format("15:04") != "10:05" {
		t.Errorf("slot = %v–%v", first.StartAt, first.EndAt)
	}
	gesundheit := byKey["s110-epl-15"]
	if gesundheit.Title != "Gesundheit" || gesundheit.StartAt.In(berlin).Format("15:04") != "15:20" {
		t.Errorf("Gesundheit = %+v (keys %v)", gesundheit, keysOf(byKey))
	}
	umwelt := byKey["s110-epl-16"]
	if umwelt.Title != "Umwelt, Klimaschutz, Naturschutz und nukleare Sicherheit" {
		t.Errorf("wrapped title = %q", umwelt.Title)
	}
	kanzler := byKey["s111-epl-04-22"]
	if kanzler.Note == "" || kanzler.EndAt.Sub(kanzler.StartAt) != 4*time.Hour {
		t.Errorf("notes or long slot lost: %+v", kanzler)
	}
	top := byKey["s113-top-ii-iii"]
	if len(top.Numbers) != 2 || top.Numbers[0] != 2 || top.Numbers[1] != 3 || top.Kind != "TOP" {
		t.Errorf("Roman numerals = %+v", top)
	}
	if len(plenaryItemsForSession(items, 112)) != 8 {
		t.Errorf("session 112 has %d items", len(plenaryItemsForSession(items, 112)))
	}
}

func keysOf(m map[string]planItem) []string {
	out := make([]string, 0, len(m))
	for k := range m {
		out = append(out, k)
	}
	return out
}

func TestParseAgendaNumbers(t *testing.T) {
	for in, want := range map[string]int{"08, 20": 2, "II, III": 2, "01, 02,": 2, "IV": 1} {
		if got := parseAgendaNumbers(in); len(got) != want {
			t.Errorf("%q = %v", in, got)
		}
	}
	if n, _ := romanToInt("XIV"); n != 14 {
		t.Errorf("XIV = %d", n)
	}
}

// Plan of the week of 7 Dec 2026: labels that combine kinds ("TOP 7, ZP 3"), ranges
// written with a soft hyphen ("ZP 5 ­ ZP 11") and time ranges with one ("11:20 ­ 12:30").
func TestParseBundestagAblaufplanCombinedLabels(t *testing.T) {
	text, err := os.ReadFile("testdata/bundestag_ablaufplan_combined.txt")
	if err != nil {
		t.Fatal(err)
	}
	items, err := parseBundestagAblaufplan(string(text))
	if err != nil {
		t.Fatal(err)
	}
	sitting := plenaryItemsForSession(items, 115)
	if len(sitting) != 21 {
		t.Fatalf("sitting 115 has %d items, want 21", len(sitting))
	}
	byKey := map[string]planItem{}
	for _, it := range sitting {
		byKey[it.Key] = it
	}
	for key, want := range map[string]struct{ label, title string }{
		"s115-top-7":  {"TOP 7, ZP 3", "Modernisierung des Städtebau- und Raumordnungsrechts"},
		"s115-top-8":  {"TOP 8, ZP 4", "Bekämpfung von Rechtsextremismus"},
		"s115-zp-5":   {"ZP 5 - ZP 11, ZP 31, 32", "Energiepolitik"},
		"s115-top-28": {"TOP 28, ZP 12", "Überweisungen im vereinfachten Verfahren"},
		"s115-zp-14":  {"ZP 14", "Aktuelle Stunde: Bürokratieabbau in Milliardenhöhe"},
		"s115-top-12": {"TOP 12", "Bürokratierückbau im BMLEH, Agrarpolitik, Nutzhanf"},
		"s115-top-20": {"TOP 20, ZP 18, ZP 19", "Gesetz gegen Wettbewerbsbeschränkungen"},
		"s115-zp-22":  {"ZP 22, ZP 23", "Wärmeplanung, Europäisches Gas- und Wasserstoffpaket"},
	} {
		it, ok := byKey[key]
		if !ok {
			t.Errorf("%s missing (keys %v)", key, keysOf(byKey))
			continue
		}
		if it.Label != want.label || it.Title != want.title {
			t.Errorf("%s = %q / %q, want %q / %q", key, it.Label, it.Title, want.label, want.title)
		}
	}
	if top := byKey["s115-top-28"]; top.Kind != "TOP" || len(top.Numbers) != 1 || top.Numbers[0] != 28 {
		t.Errorf("the ZP number leaked into the TOP numbers: %+v", top)
	}
	energy := byKey["s115-zp-5"]
	if energy.Kind != "ZP" || len(energy.Numbers) != 9 || energy.Numbers[6] != 11 || energy.Numbers[8] != 32 {
		t.Errorf("range not expanded: %v", energy.Numbers)
	}
	berlin, _ := time.LoadLocation("Europe/Berlin")
	if energy.StartAt.In(berlin).Format("15:04") != "11:20" {
		t.Errorf("slot with a soft hyphen = %v", energy.StartAt)
	}
}

func TestParseAgendaLabel(t *testing.T) {
	refs := parseAgendaLabel("TOP 22, ZP 27 - ZP 30")
	if len(refs) != 2 || refs[0].Kind != "TOP" || refs[0].Numbers[0] != 22 || refs[1].Kind != "ZP" || len(refs[1].Numbers) != 4 {
		t.Errorf("refs = %+v", refs)
	}
	if refs := parseAgendaLabel("TOP II, III"); len(refs) != 1 || len(refs[0].Numbers) != 2 || refs[0].Numbers[1] != 3 {
		t.Errorf("Roman refs = %+v", refs)
	}
	if got := planKeyLabel("TOP 7, ZP 3"); got != "TOP 7" {
		t.Errorf("key label = %q", got)
	}
	if got := planKeyLabel("EPL 01, 02, 03"); got != "EPL 01, 02, 03" {
		t.Errorf("key label = %q", got)
	}
}
