package server

import (
	"testing"

	"github.com/google/uuid"

	"justai-backend/models"
)

func ms(v int64) *int64 { return &v }

func TestPlanTopicCorrectionSitting114(t *testing.T) {
	top2, top3, zp2 := uuid.New(), uuid.New(), uuid.New()
	// TOP 2 ran until 2:30:40; the AI then opened ZP 2 there although TOP 3 was called.
	spans := []topicSpan{
		{ID: uuid.New(), Status: "done", Start: ms(0), End: ms(6_206_000)},
		{ID: top2, Status: "done", Start: ms(6_206_000), End: ms(9_040_000)},
		{ID: top3, Status: "planned"},
		{ID: zp2, Status: "active", Start: ms(9_040_000)},
	}
	changes, err := planTopicCorrection(spans, top3, 9_040_000, nil, true, 13_000_000)
	if err != nil {
		t.Fatal(err)
	}
	got := map[uuid.UUID]topicSpanChange{}
	for _, c := range changes {
		got[c.ID] = c
	}
	if c := got[zp2]; !c.Reset {
		t.Fatalf("ZP 2 should be planned again: %+v", c)
	}
	if c := got[top3]; c.Status != "active" || *c.Start != 9_040_000 || c.End != nil {
		t.Fatalf("TOP 3 should run from 2:30:40 and stay open: %+v", c)
	}
	if _, touched := got[top2]; touched {
		t.Fatal("TOP 2 ends where TOP 3 begins and must not change")
	}
}

func TestPlanTopicCorrectionCutsAndShifts(t *testing.T) {
	a, b, c, target := uuid.New(), uuid.New(), uuid.New(), uuid.New()
	spans := []topicSpan{
		{ID: a, Status: "done", Start: ms(0), End: ms(300000)},      // runs into the target: cut
		{ID: b, Status: "done", Start: ms(300000), End: ms(420000)}, // inside: reset
		{ID: c, Status: "done", Start: ms(420000), End: ms(720000)}, // runs on after the end: shifted
		{ID: target, Status: "planned"},
	}
	changes, err := planTopicCorrection(spans, target, 180000, ms(540000), false, 720000)
	if err != nil {
		t.Fatal(err)
	}
	got := map[uuid.UUID]topicSpanChange{}
	for _, change := range changes {
		got[change.ID] = change
	}
	if got[a].End == nil || *got[a].End != 180000 {
		t.Fatalf("a should end at 180000: %+v", got[a])
	}
	if !got[b].Reset {
		t.Fatalf("b should be reset: %+v", got[b])
	}
	if got[c].Start == nil || *got[c].Start != 540000 || *got[c].End != 720000 {
		t.Fatalf("c should start at 540000: %+v", got[c])
	}
	if got[target].Status != "done" || *got[target].Start != 180000 || *got[target].End != 540000 {
		t.Fatalf("target: %+v", got[target])
	}
}

func TestPlanTopicCorrectionEndsAtNextItem(t *testing.T) {
	missed, next, target := uuid.New(), uuid.New(), uuid.New()
	spans := []topicSpan{
		{ID: missed, Status: "done", Start: ms(0), End: ms(600000)},
		{ID: next, Status: "done", Start: ms(600000), End: ms(1200000)},
		{ID: target, Status: "planned"},
	}
	changes, err := planTopicCorrection(spans, target, 240000, nil, false, 1200000)
	if err != nil {
		t.Fatal(err)
	}
	last := changes[len(changes)-1]
	if last.ID != target || last.Status != "done" || *last.End != 600000 {
		t.Fatalf("the target should end where the next item begins: %+v", last)
	}
	if _, err := planTopicCorrection(spans, target, 240000, ms(240000), false, 1200000); err == nil {
		t.Fatal("an end before the start must be refused")
	}
}

func TestParseRecordingOffset(t *testing.T) {
	cases := map[string]int64{
		"2:30:40":   9_040_000,
		"150:40":    9_040_000,
		"0:05":      5_000,
		"9040000ms": 9_040_000,
		"9040000":   9_040_000,
		"1:02:03.5": 3_723_500,
	}
	for raw, want := range cases {
		if got, err := parseRecordingOffset(raw); err != nil || got != want {
			t.Errorf("%q: got %d, %v; want %d", raw, got, err, want)
		}
	}
	for _, raw := range []string{"", "gestern", "1:75:00", "2:30:99"} {
		if _, err := parseRecordingOffset(raw); err == nil {
			t.Errorf("%q should be refused", raw)
		}
	}
}

func TestCalledTopicVetoesAnotherNumber(t *testing.T) {
	top3 := models.TranscriptionTopic{ID: uuid.New(), Kind: "TOP", Label: "TOP 3", Title: "Änderung des Transplantationsgesetzes"}
	zp2 := models.TranscriptionTopic{ID: uuid.New(), Kind: "ZP", Label: "ZP 2", Title: "Lage von Kunst und Kultur"}
	topics := []models.TranscriptionTopic{top3, zp2}
	numbers := map[uuid.UUID][]int{top3.ID: {3}, zp2.ID: {2}}
	line := "Damit schließe ich die Aussprache und beende die Aktuelle Stunde. Wir kommen jetzt zum Tagesordnungspunkt. 3 a bis 3 d. Ich bitte jetzt die Kolleginnen und Kollegen"
	named := calledTopic(line, normalizeQuote("Wir kommen jetzt zum Tagesordnungspunkt. 3 a bis 3 d"), topics, numbers)
	if named == nil || named.ID != top3.ID {
		t.Fatalf("the call names TOP 3, got %+v", named)
	}
	if named := calledTopic("Ich rufe den Zusatzpunkt auf. Fraktion Bündnis 90/Die Grünen hat eine Aktuelle Stunde verlangt", normalizeQuote("Ich rufe den Zusatzpunkt auf"), topics, numbers); named != nil {
		t.Fatalf("a call without a number decides nothing, got %s", named.Label)
	}
}

func TestPlanTopicCorrectionResetsTheItemPlacedAtTheCall(t *testing.T) {
	before, wrong, target := uuid.New(), uuid.New(), uuid.New()
	// The AI boundary began a line before the quoted call.
	spans := []topicSpan{
		{ID: before, Status: "done", Start: ms(0), End: ms(9_020_000)},
		{ID: wrong, Status: "active", Start: ms(9_020_000)},
		{ID: target, Status: "planned"},
	}
	changes, err := planTopicCorrection(spans, target, 9_040_000, nil, true, 9_600_000)
	if err != nil {
		t.Fatal(err)
	}
	got := map[uuid.UUID]topicSpanChange{}
	for _, c := range changes {
		got[c.ID] = c
	}
	if !got[wrong].Reset {
		t.Fatalf("the item placed at the call should be reset, not cut to 20 seconds: %+v", got[wrong])
	}
	if _, touched := got[before]; touched {
		t.Fatal("the item before ended before the call and must not change")
	}
	if got[target].Status != "active" {
		t.Fatalf("the target replaces the running item and stays open: %+v", got[target])
	}
}
