package provider

import (
	"bytes"
	"context"
	"encoding/base64"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/gorilla/websocket"
)

func TestSpeechOverRealtime(t *testing.T) {
	var mu sync.Mutex
	connections, spoken, voice := 0, []string{}, ""
	upgrader := websocket.Upgrader{}
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/v1/realtime" || r.URL.Query().Get("model") != realtimeSpeechModel || r.Header.Get("Authorization") != "Bearer key" {
			t.Errorf("asked %s with %q", r.URL, r.Header.Get("Authorization"))
		}
		connection, err := upgrader.Upgrade(w, r, nil)
		if err != nil {
			return
		}
		defer connection.Close()
		mu.Lock()
		connections++
		mu.Unlock()
		for {
			var event struct {
				Type    string
				Session struct {
					Audio struct{ Output struct{ Voice string } }
				}
				Response struct {
					Conversation string
					Input        []struct{ Content []struct{ Text string } }
				}
			}
			if connection.ReadJSON(&event) != nil {
				return
			}
			if event.Type == "session.update" {
				mu.Lock()
				voice = event.Session.Audio.Output.Voice
				mu.Unlock()
				_ = connection.WriteJSON(map[string]string{"type": "session.updated"})
				continue
			}
			var message struct {
				Text string `json:"response_text"`
			}
			if err := json.Unmarshal([]byte(event.Response.Input[0].Content[0].Text), &message); err != nil || event.Response.Conversation != "none" {
				t.Errorf("request %+v: %v", event, err)
			}
			mu.Lock()
			spoken = append(spoken, message.Text)
			mu.Unlock()
			if message.Text == "Nein" {
				_ = connection.WriteJSON(map[string]any{"type": "response.done", "response": map[string]any{"status": "failed", "status_details": map[string]any{"error": map[string]string{"message": "no quota"}}}})
				continue
			}
			_ = connection.WriteJSON(map[string]string{"type": "response.output_audio.delta", "delta": base64.StdEncoding.EncodeToString([]byte{1, 2, 3, 4})})
			_ = connection.WriteJSON(map[string]any{"type": "response.done", "response": map[string]string{"status": "completed"}})
			if message.Text == "Letztes" {
				return // the connection dies while it lies idle
			}
		}
	}))
	defer server.Close()
	endpoint := Endpoint{ProviderType: "openai", BaseURL: server.URL + "/v1", Credential: "key", SpeechModel: realtimeSpeechModel, AllowPrivate: true, TimeoutSeconds: 5}

	speech := NewSpeech(endpoint, "nova")
	defer speech.Close()
	speech.Warm(context.Background())
	for _, text := range []string{"Eins", "Letztes", "Drei"} {
		var pcm []byte
		if err := speech.Say(context.Background(), text, func(piece []byte) error { pcm = append(pcm, piece...); return nil }); err != nil || len(pcm) != 4 {
			t.Fatalf("%s: %d bytes, %v", text, len(pcm), err)
		}
	}
	if err := speech.Say(context.Background(), "Nein", func([]byte) error { return nil }); err == nil || !strings.Contains(err.Error(), "no quota") {
		t.Fatalf("a refusal: %v", err)
	}
	mu.Lock()
	if voice != "marin" || spoken[0] != "Eins" || connections < 2 || connections > 4 {
		t.Fatalf("voice %q, %v over %d connections", voice, spoken, connections)
	}
	mu.Unlock()
	if data, kind, err := SynthesizeSpeech(context.Background(), endpoint, "Hallo", ""); err != nil || kind != "audio/wav" || !bytes.HasPrefix(data, []byte("RIFF")) {
		t.Fatalf("for the browser: %s, %v", kind, err)
	}
}

func TestCurrentModels(t *testing.T) {
	before, after := time.Date(2027, 1, 5, 23, 0, 0, 0, time.UTC), time.Date(2027, 1, 14, 0, 0, 0, 0, time.UTC)
	endpoint := Endpoint{ProviderType: "openai", BaseURL: "https://api.openai.com/v1", ChatModel: "gpt-4o-mini-2024-07-18", SpeechModel: "tts-1", TranscriptionModel: "whisper-1"}
	if got := WithCurrentModels(endpoint, before); got.SpeechModel != "tts-1" || got.ChatModel != endpoint.ChatModel {
		t.Fatalf("too early: %+v", got)
	}
	if got := WithCurrentModels(endpoint, after); got.SpeechModel != realtimeSpeechModel || got.ChatModel != "gpt-6-luna" || got.TranscriptionModel != "whisper-1" {
		t.Fatalf("after: %+v", got)
	}
	endpoint.BaseURL = "https://gateway.example/v1"
	if got := WithCurrentModels(endpoint, after); got.SpeechModel != "tts-1" {
		t.Fatalf("somebody else's model of that name: %+v", got)
	}
}
