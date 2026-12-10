package server

import (
	"testing"
	"time"

	"github.com/google/uuid"
)

func TestSameTopicByTitle(t *testing.T) {
	at := func(h, m int) *time.Time {
		v := time.Date(2026, 12, 10, h, m, 0, 0, time.UTC)
		return &v
	}
	current := []staleTopic{
		{ID: uuid.New(), Title: "Bekämpfung von Rechtsextremismus", StartAt: at(10, 10)},
		{ID: uuid.New(), Title: "Chipproduktion in Deutschland", StartAt: at(20, 20)},
		{ID: uuid.New(), Title: "Überweisungen im vereinfachten Verfahren", StartAt: at(13, 40)},
	}
	for _, tc := range []struct {
		title string
		want  int
	}{
		// An older reading carried label fragments into the title.
		{"ZP 4 Bekämpfung von Rechtsextremismus Ü, Ü/A offen 11:20 12:30 Uhr 60 Min.", 0},
		{"ZP Überweisungen im vereinfachten Verfahren", 2},
		{"Chipproduktion in Deutschland", 1},
		{"Tage der Menschenrechte", -1},
	} {
		if got := sameTopicByTitle(staleTopic{Title: tc.title, StartAt: at(12, 0)}, current); got != tc.want {
			t.Errorf("%q matched %d, want %d", tc.title, got, tc.want)
		}
	}
}
