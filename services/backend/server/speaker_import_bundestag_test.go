package server

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/gin-gonic/gin"
	"justai-backend/provider"
)

const speechFeed = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:itunes="http://www.itunes.com/dtds/podcast-1.0.dtd" xmlns:atom="http://www.w3.org/2005/Atom"><channel>
<atom:link rel="next" href="https://webtv.bundestag.de/next.xml"/>
<item><title>Redebeitrag von Dr. Anna Lührmann (B90/Grüne) am 17.12.2026 um 10:40 Uhr (118. Sitzung, TOP ZP 10)</title>
<itunes:duration>00:04:39</itunes:duration><enclosure url="https://cdn.example/7670033/7670033_mp3.mp3" type="audio/mpeg"/></item>
<item><title>Redebeitrag von Andrea Lindholz (Bundestagsvizepräsidentin/CDU/CSU) am 17.12.2026 um 11:30 Uhr (118. Sitzung, TOP 7)</title>
<itunes:duration>00:00:32</itunes:duration><enclosure url="https://cdn.example/7670065/7670065_mp3.mp3"/></item>
<item><title>Something else</title><enclosure url="https://cdn.example/x.mp3"/></item>
</channel></rss>`

func TestParseBundestagFeed(t *testing.T) {
	speeches, next, err := parseBundestagFeed(strings.NewReader(speechFeed))
	if err != nil || next != "https://webtv.bundestag.de/next.xml" || len(speeches) != 2 {
		t.Fatalf("%v %q %+v", err, next, speeches)
	}
	if s := speeches[0]; s.Name != "Dr. Anna Lührmann" || s.Party != "B90/Grüne" || s.Role != "" || s.Duration != 279*time.Second || s.ID != "7670033" {
		t.Fatalf("%+v", s)
	}
	if s := speeches[1]; s.Role != "Bundestagsvizepräsidentin" || s.Party != "CDU/CSU" {
		t.Fatalf("%+v", s)
	}
}

func TestSplitBundestagRole(t *testing.T) {
	for extra, want := range map[string][2]string{
		"SPD":     {"", "SPD"},
		"CDU/CSU": {"", "CDU/CSU"},
		"Bundesministerin der Justiz und für Verbraucherschutz/": {"Bundesministerin der Justiz und für Verbraucherschutz", ""},
		"Bundestagspräsidentin/CDU/CSU":                          {"Bundestagspräsidentin", "CDU/CSU"},
	} {
		if role, party := splitBundestagRole(extra); role != want[0] || party != want[1] {
			t.Fatalf("%q → %q %q", extra, role, party)
		}
	}
}

func TestDominantVoice(t *testing.T) {
	turns := []provider.DiarizationSegment{
		{Speaker: "CHAIR", Start: 0, End: 10, Voiceprint: []float64{1}},
		{Speaker: "MP", Start: 10, End: 200, Voiceprint: []float64{2}},
		{Speaker: "CHAIR", Start: 200, End: 210},
	}
	voice, share, seconds := dominantVoice(turns)
	if voice.Speaker != "MP" || voice.Voiceprint[0] != 2 || seconds != 190 || share < 0.9 {
		t.Fatalf("%+v %v %v", voice, share, seconds)
	}
}

func TestSpeakerLibraryRoutesCoexist(t *testing.T) {
	gin.SetMode(gin.TestMode)
	r := gin.New()
	hit := ""
	r.GET("/speaker-library/:sample/audio", func(c *gin.Context) { hit = "audio " + c.Param("sample") })
	r.DELETE("/speaker-library/:sample", func(c *gin.Context) { hit = "delete" })
	r.GET("/speaker-library", func(c *gin.Context) { hit = "list" })
	r.GET("/speaker-library/import/bundestag", func(c *gin.Context) { hit = "import" })
	r.GET("/speaker-library/calibration", func(c *gin.Context) { hit = "calibration" })
	r.DELETE("/speaker-library/import/bundestag", func(c *gin.Context) { hit = "cancel" })
	r.POST("/speaker-library/rematch", func(c *gin.Context) { hit = "rematch" })
	r.PUT("/speaker-library/import/bundestag/schedule", func(c *gin.Context) { hit = "schedule" })
	for path, want := range map[string]string{"/speaker-library/import/bundestag": "import", "/speaker-library/abc/audio": "audio abc", "/speaker-library/calibration": "calibration"} {
		hit = ""
		r.ServeHTTP(httptest.NewRecorder(), httptest.NewRequest("GET", path, nil))
		if hit != want {
			t.Fatalf("%s → %q", path, hit)
		}
	}
	for request, want := range map[[2]string]string{{"DELETE", "/speaker-library/import/bundestag"}: "cancel", {"DELETE", "/speaker-library/abc"}: "delete", {"POST", "/speaker-library/rematch"}: "rematch", {"PUT", "/speaker-library/import/bundestag/schedule"}: "schedule"} {
		hit = ""
		r.ServeHTTP(httptest.NewRecorder(), httptest.NewRequest(request[0], request[1], nil))
		if hit != want {
			t.Fatalf("%v → %q", request, hit)
		}
	}
}

func TestProposeThresholds(t *testing.T) {
	if _, _, ok := proposeThresholds([]float64{.1, .2, .3}, 4); ok {
		t.Fatal("proposed thresholds from four people")
	}
	impostor := make([]float64, 40)
	for i := range impostor {
		impostor[i] = float64(i) / 100
	}
	suggest, automatic, ok := proposeThresholds(impostor, 12)
	if !ok || suggest != .6 || automatic != .8 {
		t.Fatalf("floors %v %v %v", suggest, automatic, ok)
	}
	impostor[39] = .9
	if _, automatic, _ = proposeThresholds(impostor, 12); automatic < .929 || automatic > .931 {
		t.Fatalf("automatic must clear the best impostor: %v", automatic)
	}
}

func TestBundestagFeedPages(t *testing.T) {
	if got := bundestagFeedPages(0, 20); got != 6 {
		t.Fatalf("first run reads %d pages", got)
	}
	if got := bundestagFeedPages(300, 100); got != 14 {
		t.Fatalf("later run reads %d pages", got)
	}
	if got := bundestagFeedPages(10000, 500); got != 80 {
		t.Fatalf("pages are capped, got %d", got)
	}
}

func TestVoiceImportPlanDue(t *testing.T) {
	at := func(day, hour, minute int) time.Time { return time.Date(2026, 12, day, hour, minute, 0, 0, berlinTime) }
	armed := at(17, 15, 0)
	plan := voiceImportPlan{Enabled: true, Hour: 3, ArmedAt: &armed}
	// Switched on in the afternoon: the first run is the next night.
	if due, next := plan.due(at(17, 16, 0)); due || !next.Equal(at(18, 3, 0)) {
		t.Fatalf("afternoon %v %v", due, next)
	}
	if due, _ := plan.due(at(18, 3, 5)); !due {
		t.Fatal("not due at night")
	}
	started := at(18, 3, 5)
	plan.LastStarted = &started
	if due, next := plan.due(at(18, 9, 0)); due || !next.Equal(at(19, 3, 0)) {
		t.Fatalf("after the run %v %v", due, next)
	}
	// A backend that was down at 3 am catches up when it is back.
	if due, _ := plan.due(at(19, 11, 0)); !due {
		t.Fatal("missed night not caught up")
	}
	if slot := voiceImportSlot(at(19, 2, 0), 3); !slot.Equal(at(18, 3, 0)) {
		t.Fatalf("slot %v", slot)
	}
}

func TestBundestagSpeechThroughStreamRelay(t *testing.T) {
	var payloads []map[string]any
	pyannote := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var payload map[string]any
		_ = json.NewDecoder(r.Body).Decode(&payload)
		payloads = append(payloads, payload)
		_, _ = w.Write([]byte(`{"segments":[]}`))
	}))
	defer pyannote.Close()
	endpoint := provider.Endpoint{ProviderType: "pyannote", BaseURL: pyannote.URL, AllowPrivate: true}
	original := fetchRelayMedia
	defer func() { fetchRelayMedia = original }()
	wav := append([]byte("RIFF\x00\x00\x00\x00WAVE"), make([]byte, 64)...)
	offered := true
	fetchRelayMedia = func(_ context.Context, mediaURL string, seconds int) ([]byte, bool, error) {
		if seconds != 600 || mediaURL != "https://cdn.example/ondemand/speech.mp3" {
			t.Errorf("asked for %s, %d s", mediaURL, seconds)
		}
		if !offered {
			return nil, false, nil
		}
		return wav, true, nil
	}
	a := &App{}
	if _, err := a.diarizeBundestagSpeech(context.Background(), endpoint, "https://cdn.example/ondemand/speech.mp3"); err != nil {
		t.Fatal(err)
	}
	// Through the relay, Pyannote gets the audio and never the CDN URL.
	if p := payloads[0]; p["sample_wav"] == nil || p["media_url"] != nil || p["include_voiceprints"] != true {
		t.Fatalf("relayed payload %v", p)
	}
	offered = false
	if _, err := a.diarizeBundestagSpeech(context.Background(), endpoint, "https://cdn.example/ondemand/speech.mp3"); err != nil {
		t.Fatal(err)
	}
	if p := payloads[1]; p["media_url"] != "https://cdn.example/ondemand/speech.mp3" || p["max_seconds"] != float64(600) || p["sample_wav"] != nil {
		t.Fatalf("direct payload %v", p)
	}
}
