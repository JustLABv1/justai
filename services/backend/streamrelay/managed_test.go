package streamrelay

import (
	"context"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestManagedRelaysComeAfterConfiguredOnes(t *testing.T) {
	t.Cleanup(func() { _ = Configure(Endpoint{}, nil); SetManaged(nil) })
	if err := Configure(Endpoint{Name: "Pinned", URL: "https://one.example", Token: testToken}, nil); err != nil {
		t.Fatal(err)
	}
	SetManaged([]Endpoint{
		{Name: "Duplicate", URL: "https://ONE.example", Token: testToken}, // the configuration wins
		{Name: "Short", URL: "https://short.example", Token: "too-short"}, // invalid, skipped
		{Name: "Path", URL: "https://path.example/x", Token: testToken},   // invalid, skipped
		{Name: "Admin", URL: "https://two.example/", Token: testToken},
	})
	got := endpoints()
	if len(got) != 2 || got[0].Name != "Pinned" || got[1].Name != "Admin" {
		t.Fatalf("endpoints = %+v", got)
	}
	if len(Configured()) != 1 {
		t.Fatalf("configured = %+v", Configured())
	}
	if c, err := ForSource("https://two.example/v1/sources/radio"); err != nil || c == nil || c.relay != "Admin" {
		t.Fatalf("admin relay not matched: %v %v", c, err)
	}
	if id, ok := RelaySourceID("https://two.example/v1/sources/radio"); !ok || id != "radio" {
		t.Fatal("admin relay source not recognised")
	}

	// The limit counts configured relays first.
	many := make([]Endpoint, 0, 10)
	for _, host := range []string{"a", "b", "c", "d", "e", "f", "g", "h", "i"} {
		many = append(many, Endpoint{URL: "https://" + host + ".example", Token: testToken})
	}
	SetManaged(many)
	if got := endpoints(); len(got) != maxEndpoints || got[0].Name != "Pinned" {
		t.Fatalf("limit not applied: %d", len(got))
	}
	SetManaged(nil)
	if got := endpoints(); len(got) != 1 {
		t.Fatalf("removed relays still used: %+v", got)
	}
}

func TestValidateAndProbe(t *testing.T) {
	for _, e := range []Endpoint{
		{URL: "http://relay.example", Token: testToken},
		{URL: "https://relay.example/path", Token: testToken},
		{URL: "https://user:pw@relay.example", Token: testToken},
		{URL: "https://relay.example", Token: "short"},
	} {
		if Validate(e) == nil {
			t.Fatalf("%+v accepted", e)
		}
	}
	relay := httptest.NewTLSServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Header.Get("Authorization") != "Bearer "+testToken {
			http.Error(w, "unauthorized", http.StatusUnauthorized)
			return
		}
		_, _ = io.WriteString(w, `{"sources":[{"id":"a","name":"Alpha","status":"live"},{"id":"b","name":"Beta","status":"idle"}]}`)
	}))
	defer relay.Close()
	previous := http.DefaultTransport
	http.DefaultTransport = relay.Client().Transport
	t.Cleanup(func() { http.DefaultTransport = previous })

	if n, err := Probe(context.Background(), Endpoint{URL: relay.URL, Token: testToken}); err != nil || n != 2 {
		t.Fatalf("probe = %d %v", n, err)
	}
	if _, err := Probe(context.Background(), Endpoint{URL: relay.URL, Token: strings.Repeat("w", MinTokenLength)}); err == nil {
		t.Fatal("a wrong token passed the probe")
	}
}
