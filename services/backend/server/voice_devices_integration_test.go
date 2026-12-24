package server

import (
	"bytes"
	"context"
	"encoding/base64"
	"encoding/binary"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/gorilla/websocket"

	"justai-backend/config"
)

// fakeVoiceProvider transcribes, chats and speaks. What it hears depends on how
// loud the audio is, so a test can choose it.
type fakeVoiceProvider struct {
	*httptest.Server
	mu     sync.Mutex
	chats  []map[string]any
	spoken []string
	heard  []string // answers to transcription requests, in order
}

func newFakeVoiceProvider(t *testing.T) *fakeVoiceProvider {
	t.Helper()
	fake := &fakeVoiceProvider{}
	fake.Server = httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		fake.mu.Lock()
		defer fake.mu.Unlock()
		switch r.URL.Path {
		case "/v1/audio/transcriptions":
			text := "Unerwartet"
			if len(fake.heard) > 0 {
				text, fake.heard = fake.heard[0], fake.heard[1:]
			}
			_ = json.NewEncoder(w).Encode(map[string]string{"text": text})
		case "/v1/audio/speech":
			var body map[string]string
			_ = json.NewDecoder(r.Body).Decode(&body)
			fake.spoken = append(fake.spoken, body["input"])
			_, _ = w.Write(bytes.Repeat([]byte{byte(len(fake.spoken)), 0}, 6000))
		case "/v1/chat/completions":
			var body map[string]any
			_ = json.NewDecoder(r.Body).Decode(&body)
			fake.chats = append(fake.chats, body)
			messages, _ := body["messages"].([]any)
			last, _ := messages[len(messages)-1].(map[string]any)
			w.Header().Set("Content-Type", "text/event-stream")
			if last["role"] == "user" && strings.Contains(fmt.Sprint(last["content"]), "Timer") {
				_, _ = io.WriteString(w, `data: {"choices":[{"delta":{"tool_calls":[{"index":0,"id":"x","type":"function","function":{"name":"start_timer","arguments":"{\"minutes\":10}"}}]}}]}`+"\n\n")
				_, _ = io.WriteString(w, `data: {"choices":[{"delta":{},"finish_reason":"tool_calls"}]}`+"\n\ndata: [DONE]\n\n")
				return
			}
			for _, piece := range []string{"Das ist der erste lange Satz. ", "Und das ist ", "der zweite lange Satz."} {
				_, _ = fmt.Fprintf(w, "data: {\"choices\":[{\"delta\":{\"content\":%q}}]}\n\n", piece)
			}
			_, _ = io.WriteString(w, "data: [DONE]\n\n")
		default:
			http.NotFound(w, r)
		}
	}))
	t.Cleanup(fake.Close)
	return fake
}

func (f *fakeVoiceProvider) willHear(texts ...string) {
	f.mu.Lock()
	defer f.mu.Unlock()
	f.heard = texts
}

type testVoiceDevice struct {
	t    *testing.T
	conn *websocket.Conn
}

func (d *testVoiceDevice) send(event any) {
	d.t.Helper()
	if err := d.conn.WriteJSON(event); err != nil {
		d.t.Fatal(err)
	}
}

func (d *testVoiceDevice) speak(duration time.Duration) {
	d.t.Helper()
	pcm := make([]byte, int(duration.Milliseconds())*24*2)
	for index := 0; index < len(pcm); index += 2 {
		level := int16(900)
		if index/2%100 < 50 {
			level = -level
		}
		binary.LittleEndian.PutUint16(pcm[index:], uint16(level))
	}
	d.send(map[string]any{"type": "input_audio_buffer.append", "audio": base64.StdEncoding.EncodeToString(pcm)})
}

func (d *testVoiceDevice) finishSpeaking() {
	d.send(map[string]any{"type": "input_audio_buffer.commit"})
	d.send(map[string]any{"type": "response.create"})
}

// until reads events up to the first of one of the given types.
func (d *testVoiceDevice) until(types ...string) (map[string]any, []map[string]any) {
	d.t.Helper()
	seen := []map[string]any{}
	_ = d.conn.SetReadDeadline(time.Now().Add(15 * time.Second))
	for {
		var event map[string]any
		if err := d.conn.ReadJSON(&event); err != nil {
			d.t.Fatalf("waiting for %v: %v after %v", types, err, seen)
		}
		seen = append(seen, event)
		for _, kind := range types {
			if event["type"] == kind {
				return event, seen
			}
		}
	}
}

func TestVoiceDeviceIntegration(t *testing.T) {
	ctx := context.Background()
	db := backupTestDatabase(t, ctx)
	upstream := newFakeVoiceProvider(t)
	app := New(config.Config{JWTSecret: []byte("integration-secret-integration-secret"), EncryptionKey: []byte("0123456789abcdef0123456789abcdef"), AllowPrivate: true}, db)
	server := httptest.NewServer(app.Router())
	defer server.Close()

	userID, orgID := uuid.New(), uuid.New()
	for _, q := range []struct {
		query string
		args  []any
	}{
		{`INSERT INTO users (id, email, display_name) VALUES ($1, 'ada@example.org', 'Ada')`, []any{userID}},
		{`INSERT INTO organizations (id, name, slug) VALUES ($1, 'Lab', 'lab')`, []any{orgID}},
		{`INSERT INTO organization_members (organization_id, user_id, role) VALUES ($1, $2, 'member')`, []any{orgID, userID}},
		{`INSERT INTO endpoint_settings (scope_type, provider_type, name, base_url, chat_model, transcription_model, speech_model, capabilities, is_default) VALUES ('global', 'openai-compatible', 'Lab', $1, 'small', 'whisper', 'tts', '{"chat":true,"tool-calling":true,"chunked-transcription":true,"tts":true}', TRUE)`, []any{upstream.URL + "/v1"}},
	} {
		if _, err := db.ExecContext(ctx, q.query, q.args...); err != nil {
			t.Fatal(err)
		}
	}
	session, err := app.Tokens.Issue(userID, "ada@example.org", false)
	if err != nil {
		t.Fatal(err)
	}
	call := func(method, path string, signedIn bool, body, target any) int {
		t.Helper()
		request, _ := http.NewRequest(method, server.URL+path, bytes.NewReader(jsonRaw(body)))
		request.Header.Set("Content-Type", "application/json")
		if signedIn {
			request.Header.Set("Authorization", "Bearer "+session)
			request.Header.Set("X-Organization-ID", orgID.String())
		}
		response, err := http.DefaultClient.Do(request)
		if err != nil {
			t.Fatal(err)
		}
		defer response.Body.Close()
		raw, _ := io.ReadAll(response.Body)
		if target != nil {
			if err := json.Unmarshal(raw, target); err != nil {
				t.Fatalf("%s %s: %d %s", method, path, response.StatusCode, raw)
			}
		}
		return response.StatusCode
	}

	// Pairing: the device shows a code, its owner enters it, the device gets
	// its token once.
	var pairing struct{ DeviceCode, UserCode string }
	if status := call("POST", "/api/v1/devices/pairing", false, map[string]string{"model": "Test Speaker"}, &pairing); status != http.StatusCreated {
		t.Fatalf("pairing: %d", status)
	}
	poll := map[string]string{"deviceCode": pairing.DeviceCode}
	if status := call("POST", "/api/v1/devices/pairing/token", false, poll, nil); status != http.StatusAccepted {
		t.Fatalf("before pairing: %d", status)
	}
	if status := call("POST", "/api/v1/voice-devices", true, map[string]string{"name": "Küche", "code": "AAAA-AAAA"}, nil); status != http.StatusNotFound {
		t.Fatalf("wrong code: %d", status)
	}
	if status := call("POST", "/api/v1/voice-devices", false, map[string]string{"name": "Küche", "code": pairing.UserCode}, nil); status != http.StatusUnauthorized {
		t.Fatalf("signed out: %d", status)
	}
	var created struct {
		Device voiceDevice
		Secret string
	}
	if status := call("POST", "/api/v1/voice-devices", true, map[string]string{"name": "Küche", "code": strings.ToLower(pairing.UserCode)}, &created); status != http.StatusCreated || created.Secret != "" || created.Device.Model != "Test Speaker" {
		t.Fatalf("pairing with the code: %d %+v", status, created)
	}
	if status := call("POST", "/api/v1/voice-devices", true, map[string]string{"name": "Noch einmal", "code": pairing.UserCode}, nil); status != http.StatusNotFound {
		t.Fatalf("a code works once: %d", status)
	}
	var paired struct{ Token, Name string }
	if status := call("POST", "/api/v1/devices/pairing/token", false, poll, &paired); status != http.StatusOK || paired.Name != "Küche" || !strings.HasPrefix(paired.Token, voiceDeviceTokenPrefix) {
		t.Fatalf("collecting the token: %d %+v", status, paired)
	}
	if status := call("POST", "/api/v1/devices/pairing/token", false, poll, nil); status != http.StatusGone {
		t.Fatalf("a token is handed out once: %d", status)
	}

	dial := func(header http.Header) (*testVoiceDevice, int) {
		t.Helper()
		conn, response, err := websocket.DefaultDialer.Dial("ws"+strings.TrimPrefix(server.URL, "http")+"/api/v1/devices/realtime?model=x", header)
		if err != nil {
			return nil, response.StatusCode
		}
		t.Cleanup(func() { _ = conn.Close() })
		return &testVoiceDevice{t: t, conn: conn}, response.StatusCode
	}
	signedIn := http.Header{"Authorization": {"Bearer " + paired.Token}}
	if _, status := dial(nil); status != http.StatusUnauthorized {
		t.Fatalf("no token: %d", status)
	}
	if _, status := dial(http.Header{"Authorization": {"Bearer " + session}}); status != http.StatusUnauthorized {
		t.Fatalf("a browser's session is not a device's: %d", status)
	}
	if _, status := dial(http.Header{"Authorization": signedIn["Authorization"], "Origin": {"https://evil.example"}}); status != http.StatusForbidden {
		t.Fatalf("a web page: %d", status)
	}

	// A client that only knows OpenAI's events, with a tool of its own.
	upstream.willHear("Stelle einen Timer auf zehn Minuten")
	device, _ := dial(signedIn)
	device.send(map[string]any{"type": "session.update", "session": map[string]any{
		"instructions": "It is Tuesday.",
		"tools":        []any{map[string]any{"type": "function", "name": "start_timer", "description": "Start a timer", "parameters": map[string]any{"type": "object"}}},
	}})
	device.speak(600 * time.Millisecond)
	device.finishSpeaking()
	called, before := device.until("response.output_item.done")
	item := called["item"].(map[string]any)
	if item["name"] != "start_timer" || item["arguments"] != `{"minutes":10}` {
		t.Fatalf("device tool: %v", item)
	}
	heard := ""
	for _, event := range before {
		if event["type"] == "conversation.item.input_audio_transcription.completed" {
			heard, _ = event["transcript"].(string)
		}
	}
	if heard != "Stelle einen Timer auf zehn Minuten" {
		t.Fatalf("heard %q", heard)
	}
	device.until("response.done")
	device.send(map[string]any{"type": "conversation.item.create", "item": map[string]any{"type": "function_call_output", "call_id": item["call_id"], "output": "timer started"}})
	device.send(map[string]any{"type": "response.create"})
	done, answer := device.until("response.done")
	if status := done["response"].(map[string]any)["status"]; status != "completed" {
		t.Fatalf("answer: %v", done)
	}
	audio, transcript := []byte{}, ""
	for _, event := range answer {
		switch event["type"] {
		case "response.output_audio.delta":
			piece, _ := base64.StdEncoding.DecodeString(event["delta"].(string))
			audio = append(audio, piece...)
		case "response.output_audio_transcript.done":
			transcript = event["transcript"].(string)
		}
	}
	if len(audio) != 24000 || audio[0] == audio[12000] || transcript != "Das ist der erste lange Satz. Und das ist der zweite lange Satz." {
		t.Fatalf("spoken %d bytes, %q", len(audio), transcript)
	}
	upstream.mu.Lock()
	request := fmt.Sprint(upstream.chats[len(upstream.chats)-1]["messages"])
	spoken := len(upstream.spoken)
	upstream.mu.Unlock()
	if !strings.Contains(request, "It is Tuesday.") || !strings.Contains(request, "smart speaker") || !strings.Contains(request, "timer started") || spoken != 2 {
		t.Fatalf("%d sentences spoken for %s", spoken, request)
	}

	// The wake word: said, it is cut off and the request answered in the same
	// chat; not said, nothing is answered or kept.
	turn := func(phrase string, hears ...string) (map[string]any, []map[string]any) {
		t.Helper()
		upstream.willHear(hears...)
		device, _ := dial(signedIn)
		device.send(map[string]any{"type": "session.update", "session": map[string]any{"justai": map[string]any{"softwareVersion": "1.2.3", "wake": map[string]any{"phrase": phrase, "audioMs": 1000}}}})
		device.speak(1200 * time.Millisecond)
		if len(hears) > 1 {
			// Let the check go first, as it does while somebody is still speaking.
			time.Sleep(200 * time.Millisecond)
		}
		device.speak(400 * time.Millisecond)
		device.finishSpeaking()
		return device.until("response.done", "justai.wake_rejected", "error")
	}
	if last, seen := turn("Hey Jarvis", "Hey Travis", "Wie spät ist es"); last["type"] != "response.done" || !strings.Contains(fmt.Sprint(seen), "Wie spät ist es") {
		t.Fatalf("wake word said: %v", last)
	}
	if last, _ := turn("Hey Jarvis", "Wir waren gestern im Kino", "und danach essen"); last["type"] != "justai.wake_rejected" {
		t.Fatalf("wake word not said: %v", last)
	}
	var conversations, messages int
	var version string
	if err := db.QueryRowContext(ctx, `SELECT (SELECT COUNT(*) FROM conversations), (SELECT COUNT(*) FROM messages WHERE role = 'user'), (SELECT software_version FROM voice_devices)`).Scan(&conversations, &messages, &version); err != nil || conversations != 1 || messages != 2 || version != "1.2.3" {
		t.Fatalf("%d chats, %d requests, version %q: %v", conversations, messages, version, err)
	}

	// Settings, and the end of a device's access.
	update := map[string]any{"name": "Bad", "language": "de", "verifyWakeWord": false, "followUp": true, "speechEndpointId": uuid.NewString()}
	if status := call("PATCH", "/api/v1/voice-devices/"+created.Device.ID.String(), true, update, nil); status != http.StatusBadRequest {
		t.Fatalf("somebody else's endpoint: %d", status)
	}
	delete(update, "speechEndpointId")
	if status := call("PATCH", "/api/v1/voice-devices/"+created.Device.ID.String(), true, update, nil); status != http.StatusOK {
		t.Fatalf("update: %d", status)
	}
	if last, _ := turn("Hey Jarvis", "Wir waren gestern im Kino"); last["type"] != "response.done" {
		t.Fatalf("the check is off: %v", last)
	}
	device, _ = dial(signedIn)
	if first, _ := device.until("session.created"); !strings.Contains(fmt.Sprint(first), "followUp:true") {
		t.Fatalf("the device's settings: %v", first)
	}
	if status := call("DELETE", "/api/v1/voice-devices/"+created.Device.ID.String(), true, nil, nil); status != http.StatusOK {
		t.Fatalf("delete: %d", status)
	}
	if _, status := dial(signedIn); status != http.StatusUnauthorized {
		t.Fatalf("a removed device: %d", status)
	}
}
