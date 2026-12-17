package streamrelay

import (
	"context"
	"net/http"
	"net/http/httptest"
	"net/url"
	"os/exec"
	"strings"
	"testing"
	"time"
)

func TestMediaPrefixesAndMatching(t *testing.T) {
	for _, raw := range []string{"http://cdn.example/a/", "https://cdn.example/a", "https://u:p@cdn.example/a/", "https://cdn.example:8443/a/", "https://cdn.example/a/?x=1"} {
		if _, err := mediaPrefix("m", raw); err == nil {
			t.Errorf("accepted prefix %s", raw)
		}
	}
	prefix, err := mediaPrefix("m", "https://cdn.example/ondemand/")
	if err != nil {
		t.Fatal(err)
	}
	prefixes := []*url.URL{prefix}
	for raw, ok := range map[string]bool{
		"https://cdn.example/ondemand/1/2/speech.mp3":      true,
		"https://CDN.example:443/ondemand/speech.mp3":      true,
		"https://cdn.example/ondemand/":                    false,
		"https://cdn.example/ondemandx/speech.mp3":         false,
		"https://cdn.example/ondemand/../admin/speech.mp3": false,
		"https://cdn.example/ondemand/%2e%2e/speech.mp3":   false,
		"https://cdn.example/ondemand//speech.mp3":         false,
		"https://cdn.example/ondemand/speech.mp3?x=1":      false,
		"https://cdn.example/ondemand/speech.mp3#x":        false,
		"https://u@cdn.example/ondemand/speech.mp3":        false,
		"https://cdn.example:8443/ondemand/speech.mp3":     false,
		"http://cdn.example/ondemand/speech.mp3":           false,
		"https://other.example/ondemand/speech.mp3":        false,
	} {
		if _, err := matchMedia(prefixes, raw); (err == nil) != ok {
			t.Errorf("%s: accepted=%v", raw, err == nil)
		}
	}
}

func TestRelayForMediaOnly(t *testing.T) {
	if _, err := New(Config{Media: map[string]string{"a": "https://a.example/", "b": "https://b.example/", "c": "https://c.example/", "d": "https://d.example/", "e": "https://e.example/"}}, testToken); err == nil {
		t.Fatal("accepted five media prefixes")
	}
	if _, err := New(Config{Media: map[string]string{"local": "https://127.0.0.1/media/"}}, testToken); err == nil {
		t.Fatal("accepted a private media address")
	}
	r, err := New(Config{Media: map[string]string{"mediathek": "https://cdn.example/ondemand/"}}, testToken)
	if err != nil {
		t.Fatal(err)
	}
	speech := url.QueryEscape("https://cdn.example/ondemand/7670074/speech.mp3")
	for _, tc := range []struct {
		path, token string
		status      int
	}{
		{"/v1/media?url=" + speech, "", 401},
		{"/v1/media?url=" + url.QueryEscape("https://attacker.example/x.mp3"), testToken, 404},
		{"/v1/media?url=" + speech + "&seconds=0", testToken, 400},
		{"/v1/media?url=" + speech + "&seconds=901", testToken, 400},
		{"/v1/sources", testToken, 200},
	} {
		req := httptest.NewRequest("GET", tc.path, nil)
		req.Header.Set("Authorization", "Bearer "+tc.token)
		w := httptest.NewRecorder()
		r.ServeHTTP(w, req)
		if w.Code != tc.status {
			t.Errorf("%s: %d", tc.path, w.Code)
		}
		if strings.Contains(w.Body.String(), "attacker") {
			t.Error("the requested URL was echoed")
		}
	}
	// Both media slots taken: the next request waits for a retry.
	r.mediaSlots <- struct{}{}
	r.mediaSlots <- struct{}{}
	req := httptest.NewRequest("GET", "/v1/media?url="+speech, nil)
	req.Header.Set("Authorization", "Bearer "+testToken)
	w := httptest.NewRecorder()
	r.ServeHTTP(w, req)
	if w.Code != 503 {
		t.Fatalf("busy relay answered %d", w.Code)
	}
}

func TestMediaExcerptIsDecodedAndCut(t *testing.T) {
	if _, err := exec.LookPath("ffmpeg"); err != nil {
		t.Skip("ffmpeg not installed")
	}
	mp3, err := exec.Command("ffmpeg", "-hide_banner", "-loglevel", "error", "-f", "lavfi", "-i", "sine=frequency=440:duration=12", "-f", "mp3", "pipe:1").Output()
	if err != nil {
		t.Fatal(err)
	}
	upstream := httptest.NewTLSServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path == "/page.html" {
			w.Header().Set("Content-Type", "text/html")
		} else {
			w.Header().Set("Content-Type", "audio/mpeg")
		}
		_, _ = w.Write(mp3)
	}))
	defer upstream.Close()
	ctx, cancel := context.WithTimeout(context.Background(), 20*time.Second)
	defer cancel()
	pcm, err := fetchExcerptWithClient(ctx, upstream.Client(), upstream.URL+"/speech.mp3", 5)
	if err != nil || len(pcm) != 5*32000 {
		t.Fatalf("excerpt %d bytes, %v", len(pcm), err)
	}
	// Shorter than asked for: all of it.
	if pcm, err = fetchExcerptWithClient(ctx, upstream.Client(), upstream.URL+"/speech.mp3", 60); err != nil || len(pcm) < 11*32000 || len(pcm) > 13*32000 {
		t.Fatalf("whole file %d bytes, %v", len(pcm), err)
	}
	if _, err = fetchExcerptWithClient(ctx, upstream.Client(), upstream.URL+"/page.html", 5); err == nil {
		t.Fatal("accepted a web page")
	}
}

func TestFetchMediaAsksEachRelay(t *testing.T) {
	pcm := make([]byte, 32000)
	var asked string
	relay := httptest.NewTLSServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Header.Get("Authorization") != "Bearer "+testToken || r.URL.Path != "/v1/media" {
			http.Error(w, "unauthorized", 401)
			return
		}
		asked = r.URL.Query().Get("seconds")
		if !strings.Contains(r.URL.Query().Get("url"), "/ondemand/") {
			http.NotFound(w, r)
			return
		}
		body := wavFile(pcm)
		w.Header().Set("Content-Type", "audio/wav")
		_, _ = w.Write(body)
	}))
	defer relay.Close()
	configureClient(t, relay.URL)
	mediaTransport = relay.Client().Transport
	defer func() { mediaTransport = nil }()
	ctx := context.Background()
	wav, offered, err := FetchMedia(ctx, "https://cdn.example/ondemand/speech.mp3", 600)
	if err != nil || !offered || len(wav) != len(pcm)+44 || asked != "600" {
		t.Fatalf("relayed media: %d bytes, offered=%v, %v, seconds=%s", len(wav), offered, err, asked)
	}
	if _, offered, err = FetchMedia(ctx, "https://other.example/speech.mp3", 600); offered || err != nil {
		t.Fatalf("media no relay offers: offered=%v, %v", offered, err)
	}
	if _, _, err = FetchMedia(ctx, "https://cdn.example/ondemand/speech.mp3", 901); err == nil {
		t.Fatal("accepted an excerpt above the limit")
	}
	t.Setenv("JUSTAI_STREAM_RELAY_URL", "")
	if _, offered, err = FetchMedia(ctx, "https://cdn.example/ondemand/speech.mp3", 600); offered || err != nil {
		t.Fatal("without a relay the media must be fetched directly")
	}
}
