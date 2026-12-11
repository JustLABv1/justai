package server

import (
	"testing"

	"github.com/google/uuid"
)

func TestFindRepeatsOfDoubledAudio(t *testing.T) {
	texts := []struct {
		at   int64
		text string
	}{
		{0, "Herr Luczak, als verhältnismäßig junge Person"},
		{2000, "weil Sie die schlafen, wäre ich dankbar dafür, wenn auch Schulden"},
		{4000, "finanziert in unsere Infrastruktur, endlich"},
		{6000, "wäre ich dankbar dafür, wenn auch Schulden finanziert in"}, // doubled
		{8000, "unsere Infrastruktur endlich investiert würde."},
		{10000, "Vielen Dank."},
		{40000, "Vielen Dank."}, // too short to judge
		{42000, "Wir reden über das Thema Wohnen."},
		{70000, "Wir reden über das Thema Wohnen."}, // said again, but long after
	}
	lines := make([]repeatLine, len(texts))
	for i, x := range texts {
		lines[i] = repeatLine{ID: uuid.New(), Text: x.text, StartMs: x.at}
	}
	got := findRepeats(lines)
	if len(got) != 1 || got[0].SegmentID != lines[3].ID || got[0].RepeatOfID != lines[1].ID {
		t.Fatalf("repeats = %+v", got)
	}
}

func TestARepeatIsNotTheOriginalOfTheNext(t *testing.T) {
	lines := []repeatLine{
		{ID: uuid.New(), Text: "das Thema Wohnen ist wichtig", StartMs: 0},
		{ID: uuid.New(), Text: "das Thema Wohnen ist wichtig", StartMs: 5000},
		{ID: uuid.New(), Text: "das Thema Wohnen ist wichtig", StartMs: 10000},
	}
	got := findRepeats(lines)
	if len(got) != 2 || got[0].RepeatOfID != lines[0].ID || got[1].RepeatOfID != lines[0].ID {
		t.Fatalf("repeats = %+v", got)
	}
}
