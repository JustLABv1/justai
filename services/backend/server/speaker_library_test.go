package server

import (
	"encoding/json"
	"github.com/google/uuid"
	"strings"
	"testing"
)

func TestVoiceSimilarity(t *testing.T) {
	x := []float64{1, 2}
	if voiceSimilarity(x, []float64{2, 4}) != 1 || voiceSimilarity(x, []float64{0, 0}) != 0 || voiceSimilarity(x, nil) != 0 {
		t.Fatal("invalid cosine similarity")
	}
}
func TestVoiceSuggestion(t *testing.T) {
	for _, tc := range []struct {
		a, b float64
		want string
	}{{.9, .4, "A"}, {.9, .85, ""}, {.5, .2, ""}, {.9, .9, ""}, {.2, .9, "B"}} {
		if got := voiceSuggestion(map[string]float64{"A": tc.a, "B": tc.b}, .7); got != tc.want {
			t.Errorf("%v: got %v", tc, got)
		}
	}
}

func TestVoiceLibraryModelAndSampleIsolation(t *testing.T) {
	target := voiceSample{ID: uuid.New(), Name: "Self", model: "m", vector: []float64{1, 0}}
	l := voiceLibrary{samples: []voiceSample{
		target, {Name: "Wrong model", model: "other", vector: target.vector},
		{Name: "Ada", model: "m", vector: []float64{.98, .1}},
		{Name: "Ada", model: "m", vector: []float64{.97, .1}},
	}}
	if got, _ := l.best(target, .7); got.Name != "Ada" {
		t.Fatalf("expected Ada, got %v", got)
	}
	if got, _ := l.best(voiceSample{}, .7); got.Name != "" {
		t.Fatalf("unknown speaker got %v", got)
	}
	raw, _ := json.Marshal(l.samples)
	if strings.Contains(string(raw), "vector") || strings.Contains(string(raw), "model\":") {
		t.Fatal("private fields exposed")
	}
}

func TestVoicePolicyLimits(t *testing.T) {
	p := defaultVoicePolicy()
	o := voiceOptions{Scope: "personal", Save: true, Recognize: true, Auto: true, Review: true}
	if p.effective(o).active() {
		t.Fatal("enabled by default")
	}
	p.Platform.Enabled = true
	if p.effective(o) != o {
		t.Fatal("personal options blocked")
	}
	o.Scope = "workspace"
	if p.effective(o).active() {
		t.Fatal("shared scope leaked")
	}
	p.Workspace.Shared = true
	p.Platform.Storage = false
	if got := p.effective(o); got.Save || !got.Recognize {
		t.Fatal("storage and recognition conflated")
	}
	p.Workspace.Recognition = false
	if got := p.effective(o); got.active() || got.Auto || got.Review {
		t.Fatal("workspace restriction ignored")
	}
}
