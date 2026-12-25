package server

import (
	"bytes"
	"context"
	"encoding/base64"
	"encoding/binary"
	"encoding/json"
	"fmt"
	"io"
	"math"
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
	// languages are what the transcription requests said is spoken.
	languages []string
}

func newFakeVoiceProvider(t *testing.T) *fakeVoiceProvider {
	t.Helper()
	fake := &fakeVoiceProvider{}
	fake.Server = httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		fake.mu.Lock()
		defer fake.mu.Unlock()
		switch r.URL.Path {
		case "/v1/audio/transcriptions":
			fake.languages = append(fake.languages, r.FormValue("language"))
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
			// Asked with "!name {arguments}", the model calls that tool.
			if text := fmt.Sprint(last["content"]); last["role"] == "user" && strings.HasPrefix(text, "!") {
				name, arguments, _ := strings.Cut(text[1:], " ")
				_, _ = fmt.Fprintf(w, "data: {\"choices\":[{\"delta\":{\"tool_calls\":[{\"index\":0,\"id\":\"x\",\"type\":\"function\",\"function\":{\"name\":%q,\"arguments\":%q}}]}}]}\n\n", name, arguments)
				_, _ = io.WriteString(w, `data: {"choices":[{"delta":{},"finish_reason":"tool_calls"}]}`+"\n\ndata: [DONE]\n\n")
				return
			}
			if strings.Contains(fmt.Sprint(last["content"]), "Ganz kurz") {
				for _, piece := range []string{"Das freut", " mich!"} {
					_, _ = fmt.Fprintf(w, "data: {\"choices\":[{\"delta\":{\"content\":%q}}]}\n\n", piece)
				}
				_, _ = io.WriteString(w, "data: [DONE]\n\n")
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

// testVoice is a voice of a kind at 24 kHz: a pitch with overtones, coloured by
// one formant, rising and falling like syllables.
func testVoice(pitch, formant float64, duration time.Duration) []byte {
	pcm := make([]byte, int(duration.Milliseconds())*24*2)
	for index := range len(pcm) / 2 {
		at, value := float64(index)/24000, 0.0
		for overtone := 1.0; overtone*pitch < 4000; overtone++ {
			value += math.Sin(2*math.Pi*overtone*pitch*at) / (1 + math.Pow((overtone*pitch-formant)/300, 2))
		}
		binary.LittleEndian.PutUint16(pcm[index*2:], uint16(int16(value*2000*(1.1+math.Sin(2*math.Pi*3*at)))))
	}
	return pcm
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

	// Voices: learnt on request over several turns, then recognised. Somebody
	// else who is known starts a chat of their own.
	time.Sleep(300 * time.Millisecond) // the turned-down request is still being written down
	voiceTurn := func(pitch, formant float64, says string) []map[string]any {
		t.Helper()
		upstream.willHear(says)
		device, _ := dial(signedIn)
		device.send(map[string]any{"type": "input_audio_buffer.append", "audio": base64.StdEncoding.EncodeToString(testVoice(pitch, formant, 7*time.Second))})
		device.finishSpeaking()
		_, seen := device.until("response.done")
		return seen
	}
	toolAnswer := func() string {
		upstream.mu.Lock()
		defer upstream.mu.Unlock()
		messages := upstream.chats[len(upstream.chats)-1]["messages"].([]any)
		return fmt.Sprint(messages[len(messages)-1].(map[string]any)["content"])
	}
	for name, sound := range map[string][2]float64{"Ada": {110, 600}, "Bea": {230, 1500}} {
		learn := fmt.Sprintf(`!learn_voice {"name":%q}`, name)
		voiceTurn(sound[0], sound[1], learn)
		if answer := toolAnswer(); !strings.Contains(answer, "Not finished") {
			t.Fatalf("first sentence of %s: %s", name, answer)
		}
		voiceTurn(sound[0], sound[1], learn)
		if answer := toolAnswer(); !strings.Contains(answer, "Finished") {
			t.Fatalf("second sentence of %s: %s", name, answer)
		}
	}
	voiceTurn(230, 1500, `!learn_voice {"name":"Ada"}`)
	if answer := toolAnswer(); !strings.Contains(answer, "Nothing was learnt") {
		t.Fatalf("another voice under a known name: %s", answer)
	}
	countChats := func() (count int) {
		_ = db.QueryRowContext(ctx, `SELECT COUNT(*) FROM conversations`).Scan(&count)
		return count
	}
	if seen := voiceTurn(110, 600, "Was steht heute an"); !strings.Contains(fmt.Sprint(seen), "justai.speaker name:Ada") && !strings.Contains(fmt.Sprint(seen), "name:Ada type:justai.speaker") {
		t.Fatalf("Ada was not recognised: %v", seen)
	}
	chatsBefore := countChats()
	voiceTurn(110, 600, "Und morgen")
	if countChats() != chatsBefore {
		t.Fatal("the same person's next question belongs to the same chat")
	}
	voiceTurn(230, 1500, "Und bei mir")
	upstream.mu.Lock()
	asked := fmt.Sprint(upstream.chats[len(upstream.chats)-1]["messages"])
	upstream.mu.Unlock()
	if countChats() != chatsBefore+1 || !strings.Contains(asked, "sounds like Bea") || strings.Contains(asked, "Und morgen") {
		t.Fatalf("%d chats after %d, asked %s", countChats(), chatsBefore, asked)
	}
	var voices []struct {
		ID, Name string
		Ready    bool
	}
	if status := call("GET", "/api/v1/voice-profiles", true, nil, &voices); status != http.StatusOK || len(voices) != 2 || !voices[0].Ready {
		t.Fatalf("voices: %d %+v", status, voices)
	}
	if status := call("DELETE", "/api/v1/voice-profiles/"+voices[0].ID, true, nil, nil); status != http.StatusOK {
		t.Fatalf("deleting a voice: %d", status)
	}
	voiceTurn(230, 1500, `!forget_voice {"name":"bea"}`)
	if status := call("GET", "/api/v1/voice-profiles", true, nil, &voices); status != http.StatusOK || len(voices) != 0 {
		t.Fatalf("voices left: %d %+v", status, voices)
	}

	// A question the device asks in writing, and an answer sent to the phone.
	device, _ = dial(signedIn)
	device.send(map[string]any{"type": "justai.ask", "text": `!send_to_phone {"title":"Pfannkuchen","content":"# Zutaten\n\n- **Mehl** und [Milch](https://example.org)"}`})
	device.send(map[string]any{"type": "response.create"})
	if done, seen := device.until("response.done"); done["response"].(map[string]any)["status"] != "completed" || strings.Contains(fmt.Sprint(seen), "input_audio_transcription") {
		t.Fatalf("asked in writing: %v", seen)
	}
	var title, body, link string
	for deadline := time.Now().Add(5 * time.Second); title == "" && time.Now().Before(deadline); time.Sleep(50 * time.Millisecond) {
		_ = db.QueryRowContext(ctx, `SELECT title, body, link FROM notifications WHERE kind = 'voice_message'`).Scan(&title, &body, &link)
	}
	if title != "Pfannkuchen" || body != "Zutaten Mehl und Milch" || len(link) != 37 {
		t.Fatalf("notification %q, %q, %q", title, body, link)
	}

	// An answer of a single sentence is spoken once, and a device that names its
	// language is understood in it.
	upstream.mu.Lock()
	upstream.spoken, upstream.languages = nil, nil
	upstream.mu.Unlock()
	upstream.willHear("Ganz kurz bitte")
	device, _ = dial(signedIn)
	device.send(map[string]any{"type": "session.update", "session": map[string]any{"justai": map[string]any{"language": "de"}}})
	device.speak(600 * time.Millisecond)
	device.finishSpeaking()
	device.until("response.done")
	upstream.mu.Lock()
	if fmt.Sprint(upstream.spoken) != "[Das freut mich!]" || fmt.Sprint(upstream.languages) != "[de]" {
		t.Fatalf("spoke %q, languages %q", upstream.spoken, upstream.languages)
	}
	upstream.mu.Unlock()

	// Reminders: the device hears of a new one while it waits, and confirming
	// it there ends it in the app too.
	onDevice := func(method, path string, body any) (int, []byte) {
		t.Helper()
		request, _ := http.NewRequest(method, server.URL+path, bytes.NewReader(jsonRaw(body)))
		request.Header.Set("Authorization", signedIn.Get("Authorization"))
		response, err := http.DefaultClient.Do(request)
		if err != nil {
			t.Fatal(err)
		}
		defer response.Body.Close()
		raw, _ := io.ReadAll(response.Body)
		return response.StatusCode, raw
	}
	var open struct {
		Version   string
		Reminders []voiceDeviceReminder
	}
	if status, raw := onDevice("GET", "/api/v1/devices/reminders", nil); status != http.StatusOK || json.Unmarshal(raw, &open) != nil || len(open.Reminders) != 0 || open.Version == "" {
		t.Fatalf("no reminders yet: %d %s", status, raw)
	}
	var reminderID uuid.UUID
	go func() {
		time.Sleep(200 * time.Millisecond)
		_ = db.QueryRowContext(ctx, `INSERT INTO reminders (user_id, organization_id, message, due_at) VALUES ($1, $2, 'Müll rausbringen', now()) RETURNING id`, userID, orgID).Scan(&reminderID)
	}()
	if status, raw := onDevice("GET", "/api/v1/devices/reminders?version="+open.Version, nil); status != http.StatusOK || json.Unmarshal(raw, &open) != nil || len(open.Reminders) != 1 || open.Reminders[0].Message != "Müll rausbringen" {
		t.Fatalf("waiting for a reminder: %d %s", status, raw)
	}
	for _, event := range app.claimDueReminders(ctx) {
		app.notify(ctx, event)
	}
	if status, raw := onDevice("POST", "/api/v1/devices/reminders/"+open.Reminders[0].ID.String()+"/done", nil); status != http.StatusOK {
		t.Fatalf("confirming: %d %s", status, raw)
	}
	var unread int
	if err := db.QueryRowContext(ctx, `SELECT COUNT(*) FROM notifications WHERE kind = 'reminder' AND read_at IS NULL`).Scan(&unread); err != nil || unread != 0 {
		t.Fatalf("%d reminders unread in the app: %v", unread, err)
	}
	if status, raw := onDevice("GET", "/api/v1/devices/reminders", nil); status != http.StatusOK || !strings.Contains(string(raw), `"reminders":[]`) {
		t.Fatalf("a confirmed reminder: %d %s", status, raw)
	}

	// Reading a text out.
	if status, raw := onDevice("POST", "/api/v1/devices/speech", map[string]string{"text": "Das Essen ist fertig."}); status != http.StatusOK || len(raw) != 12000 {
		t.Fatalf("speech: %d, %d bytes", status, len(raw))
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
