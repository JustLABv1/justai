package mattermost

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"testing"
)

func TestNormalizeBaseURL(t *testing.T) {
	for raw, want := range map[string]string{
		"chat.example.com":                    "https://chat.example.com",
		"https://Chat.Example.com/":           "https://chat.example.com",
		"https://example.com/mattermost/":     "https://example.com/mattermost",
		"https://chat.example.com/api/v4":     "https://chat.example.com",
		"https://chat.example.com:8443/team/": "https://chat.example.com:8443/team",
	} {
		if got, err := NormalizeBaseURL(raw); err != nil || got != want {
			t.Errorf("NormalizeBaseURL(%q) = %q, %v; want %q", raw, got, err, want)
		}
	}
	for _, raw := range []string{"", "http://chat.example.com", "https://user:pw@chat.example.com", "https://chat.example.com/?a=1", "https://chat.example.com/a/../b"} {
		if _, err := NormalizeBaseURL(raw); err == nil {
			t.Errorf("NormalizeBaseURL(%q) should fail", raw)
		}
	}
}

func TestClientPostsWithToken(t *testing.T) {
	var received map[string]any
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Header.Get("Authorization") != "Bearer secret" || r.Header.Get("X-Requested-With") != "XMLHttpRequest" {
			w.WriteHeader(http.StatusUnauthorized)
			return
		}
		switch r.Method + " " + r.URL.Path {
		case "GET /api/v4/users/me":
			_, _ = w.Write([]byte(`{"id":"me","username":"ada","first_name":"Ada","last_name":"Lovelace"}`))
		case "POST /api/v4/posts":
			_ = json.NewDecoder(r.Body).Decode(&received)
			_, _ = w.Write([]byte(`{"id":"p1","channel_id":"c1"}`))
		case "GET /api/v4/channels/forbidden":
			w.WriteHeader(http.StatusForbidden)
			_, _ = w.Write([]byte(`{"message":"no access"}`))
		default:
			w.WriteHeader(http.StatusNotFound)
		}
	}))
	defer server.Close()
	ctx := context.Background()
	client := New(server.URL, "secret", server.Client())
	me, err := client.Me(ctx)
	if err != nil || me.DisplayName() != "Ada Lovelace" {
		t.Fatalf("Me = %+v, %v", me, err)
	}
	post, err := client.CreatePost(ctx, "c1", "Hallo **Team**", "root")
	if err != nil || post.ID != "p1" {
		t.Fatalf("CreatePost = %+v, %v", post, err)
	}
	if received["channel_id"] != "c1" || received["message"] != "Hallo **Team**" || received["root_id"] != "root" {
		t.Fatalf("unexpected post body %v", received)
	}
	if _, err := client.Channel(ctx, "missing"); !errors.Is(err, ErrNotFound) {
		t.Fatalf("missing channel: %v", err)
	}
	if _, err := client.Channel(ctx, "forbidden"); !errors.Is(err, ErrForbidden) {
		t.Fatalf("forbidden channel: %v", err)
	}
	if _, err := New(server.URL, "wrong", server.Client()).Me(ctx); err == nil || errors.Is(err, ErrNotFound) {
		t.Fatalf("a rejected token must fail clearly: %v", err)
	}
	if got := client.Permalink("dev", "p1"); got != server.URL+"/dev/pl/p1" {
		t.Fatalf("Permalink = %q", got)
	}
}

func TestDirectPartnerID(t *testing.T) {
	channel := Channel{Type: "D", Name: "aaa__bbb"}
	if DirectPartnerID(channel, "aaa") != "bbb" || DirectPartnerID(channel, "bbb") != "aaa" {
		t.Fatal("wrong direct message partner")
	}
}
