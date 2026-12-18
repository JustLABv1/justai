package streamrelay

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync/atomic"
	"testing"
	"time"
)

// play replays a capture: audio segments at the given moments and broken sessions.
func play(start time.Time, seconds int, segmentEvery, breakEvery float64) *source {
	s := &source{segSeconds: 5, activeSince: start}
	for at := 1.0; at <= float64(seconds); at += segmentEvery {
		s.lastSegment = start.Add(time.Duration(at * float64(time.Second)))
		s.produced = append(s.produced, s.lastSegment)
	}
	for at := breakEvery; breakEvery > 0 && at <= float64(seconds); at += breakEvery {
		s.interrupted = append(s.interrupted, start.Add(time.Duration(at*float64(time.Second))))
	}
	return s
}

func TestSourceHealth(t *testing.T) {
	start := time.Date(2026, 12, 18, 8, 0, 0, 0, time.UTC)
	at := func(seconds int) time.Time { return start.Add(time.Duration(seconds) * time.Second) }
	for name, test := range map[string]struct {
		source *source
		now    time.Time
		state  string
		speed  bool
	}{
		"not requested":     {&source{segSeconds: 5}, at(0), HealthReady, false},
		"just requested":    {&source{segSeconds: 5, activeSince: start}, at(10), HealthStarting, false},
		"never any audio":   {&source{segSeconds: 5, activeSince: start}, at(40), HealthSilent, false},
		"steady":            {play(start, 600, 5, 0), at(600), HealthRunning, true},
		"one reconnect":     {play(start, 600, 5, 400), at(600), HealthRunning, true},
		"audio stopped":     {play(start, 300, 5, 0), at(330), HealthSilent, true},
		"breaks every time": {play(start, 20, 3.3, 3.3), at(20), HealthUnstable, false},
		"repeated audio":    {play(start, 300, 3.3, 0), at(300), HealthUnstable, true},
		"missing audio":     {play(start, 300, 8, 0), at(300), HealthUnstable, true},
	} {
		h := test.source.healthLocked(test.now)
		if h.State != test.state || (h.Speed > 0) != test.speed {
			t.Errorf("%s: %+v, want %s (speed measured: %v)", name, h, test.state, test.speed)
		}
	}
	if h := play(start, 600, 5, 0).healthLocked(at(600)); h.Speed < .95 || h.Speed > 1.05 {
		t.Errorf("steady speed = %v", h.Speed)
	}
	// Old interruptions no longer count.
	recovered := play(start, 1500, 5, 0)
	recovered.interrupted = []time.Time{at(10), at(20), at(30), at(40)}
	if h := recovered.healthLocked(at(1500)); h.State != HealthRunning || h.Interruptions != 0 {
		t.Errorf("recovered: %+v", h)
	}
}

func TestRelayReportsHealthAndWarnsOncePerStream(t *testing.T) {
	r := testRelay(t)
	s := r.sources["radio"]
	s.activate(time.Now().Add(-time.Minute))
	for range 3 {
		s.noteInterruption(time.Now())
	}
	s.append(make([]byte, r.segBytes))
	get := func(path string) string {
		req := httptest.NewRequest(http.MethodGet, path, nil)
		req.Header.Set("Authorization", "Bearer "+testToken)
		rec := httptest.NewRecorder()
		r.ServeHTTP(rec, req)
		return rec.Body.String()
	}
	if body := get("/v1/sources"); !strings.Contains(body, `"state":"unstable","interruptions":3`) {
		t.Fatalf("sources: %s", body)
	}
	if body := get("/v1/sources/radio"); !strings.Contains(body, `"unstable":true`) {
		t.Fatalf("manifest: %s", body)
	}

	server := httptest.NewServer(r)
	defer server.Close()
	var warned atomic.Int32
	c := &Client{URL: server.URL + "/v1/sources/radio", relay: "test", token: testToken, http: server.Client(), OnUnstable: func() { warned.Add(1) }}
	ctx, cancel := context.WithTimeout(context.Background(), 4*time.Second)
	defer cancel()
	stream := c.Open(ctx)
	defer stream.Close()
	buffer := make([]byte, 32*1024)
	for ctx.Err() == nil {
		if _, err := stream.Read(buffer); err != nil {
			break
		}
	}
	if warned.Load() != 1 {
		t.Fatalf("warned %d times", warned.Load())
	}

	s.idleStopped(r.log, time.Now(), 0)
	if h := s.health(); h.State != HealthReady || h.Interruptions != 0 {
		t.Fatalf("after an idle stop: %+v", h)
	}
}

func TestUnknownHealthIsIgnored(t *testing.T) {
	var info SourceInfo
	if err := json.Unmarshal([]byte(`{"id":"a","health":{"state":"new-state"}}`), &info); err != nil {
		t.Fatal(err)
	}
	if info.Health.known() != nil || (*Health)(nil).known() != nil {
		t.Fatal("an unknown state must not be passed on")
	}
}
