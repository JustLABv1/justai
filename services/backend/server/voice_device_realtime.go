package server

import (
	"context"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"regexp"
	"strings"
	"sync"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"github.com/gorilla/websocket"

	"justai-backend/middleware"
	"justai-backend/models"
	"justai-backend/provider"
)

// A voice device talks to JustAI over a WebSocket in the events of OpenAI's
// Realtime API, so clients written for that work here too. Behind it is not a
// speech-to-speech model but JustAI's own voice turn: the speech is transcribed,
// answered by the chat endpoint with the tools and knowledge of a normal chat,
// and spoken sentence by sentence while the answer is still being written.
//
// The device decides when somebody has finished speaking. Two things go beyond
// OpenAI's events, all optional for the device: session.created carries the
// device's settings, session.update may say that the audio starts with the wake
// word, which is then checked (see checkWakeWord), and justai.ask asks in
// writing, for something the device wants to know by itself.

const (
	voiceDeviceSessionLimit    = 10 * time.Minute
	voiceDeviceReadLimit       = 4 << 20
	voiceDevicePingInterval    = 25 * time.Second
	voiceDeviceSilenceLimit    = 3 * time.Minute
	voiceDeviceWriteTimeout    = 60 * time.Second
	voiceDeviceMaxSpeech       = 90 * time.Second
	voiceDeviceMinSpeech       = 100 * time.Millisecond
	voiceDeviceTranscribeLimit = 30 * time.Second
	voiceDeviceWakeCheckLimit  = 4 * time.Second
	voiceDeviceToolLimit       = 100 * time.Second
	voiceDeviceMemory          = 5 * time.Minute
	voiceDeviceMaxTools        = 128
	voiceDeviceMaxPrompt       = 16000
	voiceDeviceMaxQuestion     = 2000
	voiceDeviceMaxToolResult   = 32 << 10
	voiceDeviceParallelSpeech  = 2
)

const voiceDeviceInstructions = "You are answering through a smart speaker: everything you write is read aloud. Answer in the language the user speaks. Be brief, normally one to three sentences, and say more only when asked. Write plain sentences without Markdown, lists, tables, links, code or emoji, and write out units and symbols the way they are spoken. Do not create files. If you could not make out the request, ask briefly."

const voiceDeviceApprovalAnswer = "This tool was not run: it needs the user's approval on a screen, which a voice device cannot give. Tell the user briefly to do this in the JustAI app."

var voiceDeviceUpgrader = websocket.Upgrader{
	ReadBufferSize:  16 * 1024,
	WriteBufferSize: 16 * 1024,
	// Devices send no Origin. A browser does, and has no business here.
	CheckOrigin: func(request *http.Request) bool { return request.Header.Get("Origin") == "" },
}

// voiceDeviceTurn is what a voice device adds to a voice turn: how to answer,
// and tools that run on the device itself, such as its timers.
type voiceDeviceTurn struct {
	instructions string
	tools        []provider.ToolDefinition
	call         func(context.Context, provider.ToolCall) (string, error)
}

func (a *App) voiceDeviceRealtime(c *gin.Context) {
	settings, err := a.readPlatformSettings(c)
	principal, _ := middleware.GetPrincipal(c)
	if err != nil || (settings.MaintenanceEnabled && !principal.PlatformAdmin) {
		c.Header("Retry-After", "300")
		middleware.AbortError(c, http.StatusServiceUnavailable, "maintenance", "JustAI is in maintenance. Try again later.")
		return
	}
	value, _ := c.Get(voiceDeviceContextKey)
	device, ok := value.(voiceDevice)
	if !ok {
		middleware.AbortError(c, http.StatusUnauthorized, "invalid_device_token", "This device is not paired with JustAI.")
		return
	}
	connection, err := voiceDeviceUpgrader.Upgrade(c.Writer, c.Request, nil)
	if err != nil {
		return // Upgrade has answered.
	}
	defer connection.Close()
	ctx, cancel := context.WithTimeout(context.Background(), voiceDeviceSessionLimit)
	defer cancel()
	session := &voiceDeviceSession{app: a, device: device, connection: connection, ctx: ctx, inputRate: provider.SpeechPCMRate, calls: map[string]chan string{}}
	session.run()
	cancel()
	session.work.Wait()
}

type voiceDeviceSession struct {
	app        *App
	device     voiceDevice
	connection *websocket.Conn
	ctx        context.Context
	work       sync.WaitGroup
	writeMu    sync.Mutex

	// The fields below belong to the goroutine that reads the connection.
	inputRate    int
	instructions string
	tools        []provider.ToolDefinition
	audio        []byte
	wakePhrase   string
	wakeAudio    []byte
	wakeBytes    int
	wake         chan bool // the verdict on this turn's wake word; nil when there is none to check
	heard        chan voiceDeviceHeard
	voice        *voiceDeviceVoice

	turnMu     sync.Mutex
	cancelTurn context.CancelFunc

	callsMu sync.Mutex
	calls   map[string]chan string
}

// deviceLanguage is an ISO 639-1 code, all that transcription models take.
var deviceLanguage = regexp.MustCompile(`^[a-z]{2}$`)

type voiceDeviceHeard struct {
	text  string
	err   error
	asked bool // in writing, by the device
}

// voiceDeviceVoice is what a turn's speech sounded like, wake word included:
// a short request has little else to recognise a voice by.
type voiceDeviceVoice struct {
	audio []byte
	rate  int
	heard <-chan voiceHeard
}

type voiceDeviceEvent struct {
	Type    string `json:"type"`
	Audio   string `json:"audio"`
	Text    string `json:"text"`
	Session struct {
		Instructions *string `json:"instructions"`
		Audio        struct {
			Input struct {
				Format struct {
					Rate int `json:"rate"`
				} `json:"format"`
			} `json:"input"`
		} `json:"audio"`
		Tools []struct {
			Type        string          `json:"type"`
			Name        string          `json:"name"`
			Description string          `json:"description"`
			Parameters  json.RawMessage `json:"parameters"`
		} `json:"tools"`
		JustAI struct {
			Model           string `json:"model"`
			SoftwareVersion string `json:"softwareVersion"`
			Language        string `json:"language"`
			Wake            *struct {
				Phrase  string `json:"phrase"`
				AudioMs int    `json:"audioMs"`
			} `json:"wake"`
		} `json:"justai"`
	} `json:"session"`
	Item struct {
		Type    string `json:"type"`
		CallID  string `json:"call_id"`
		Output  string `json:"output"`
		Content []struct {
			Text string `json:"text"`
		} `json:"content"`
	} `json:"item"`
}

func (s *voiceDeviceSession) run() {
	s.connection.SetReadLimit(voiceDeviceReadLimit)
	alive := func() { _ = s.connection.SetReadDeadline(time.Now().Add(voiceDeviceSilenceLimit)) }
	alive()
	s.connection.SetPongHandler(func(string) error { alive(); return nil })
	s.work.Add(1)
	go func() {
		defer s.work.Done()
		ticker := time.NewTicker(voiceDevicePingInterval)
		defer ticker.Stop()
		for {
			select {
			case <-s.ctx.Done():
				// Ends the read below when the session ran out of time.
				_ = s.connection.Close()
				return
			case <-ticker.C:
				_ = s.connection.WriteControl(websocket.PingMessage, nil, time.Now().Add(10*time.Second))
			}
		}
	}()
	s.send(gin.H{"type": "session.created", "session": gin.H{"type": "realtime", "justai": gin.H{
		"name":           s.device.Name,
		"language":       s.device.Language,
		"verifyWakeWord": s.device.VerifyWakeWord,
		"followUp":       s.device.FollowUp,
	}}})
	for {
		_, payload, err := s.connection.ReadMessage()
		if err != nil {
			return
		}
		alive()
		var event voiceDeviceEvent
		if json.Unmarshal(payload, &event) != nil {
			s.fail("invalid_event", "The event is not valid JSON.")
			continue
		}
		s.handle(event)
	}
}

func (s *voiceDeviceSession) handle(event voiceDeviceEvent) {
	switch event.Type {
	case "session.update":
		s.update(event)
	case "input_audio_buffer.append":
		audio, err := base64.StdEncoding.DecodeString(event.Audio)
		if err != nil || len(audio)%2 != 0 {
			s.fail("invalid_audio", "The audio is not base64-encoded 16-bit PCM.")
			return
		}
		if len(s.audio)+len(audio) > s.bytesFor(voiceDeviceMaxSpeech)+s.wakeBytes {
			return // The device should have ended the turn long ago; what was said so far is kept.
		}
		s.audio = append(s.audio, audio...)
		if s.wakeBytes > 0 && len(s.audio) >= s.wakeBytes {
			s.checkWakeWord()
		}
	case "input_audio_buffer.clear":
		s.audio = nil
	case "input_audio_buffer.commit":
		s.commit()
	case "conversation.item.create":
		switch event.Item.Type {
		case "function_call_output":
			s.callsMu.Lock()
			waiting := s.calls[event.Item.CallID]
			delete(s.calls, event.Item.CallID)
			s.callsMu.Unlock()
			if waiting != nil {
				waiting <- event.Item.Output
			}
		case "message":
			// Something the model should know, not something that was said.
			for _, part := range event.Item.Content {
				s.instructions = clipDeviceText(s.instructions+"\n"+part.Text, voiceDeviceMaxPrompt)
			}
		}
	case "justai.ask":
		text := clipDeviceText(event.Text, voiceDeviceMaxQuestion)
		if text == "" {
			s.fail("invalid_text", "The text is empty.")
			return
		}
		heard := make(chan voiceDeviceHeard, 1)
		heard <- voiceDeviceHeard{text: text, asked: true}
		s.heard, s.wake, s.voice = heard, nil, nil
	case "response.create":
		s.respond()
	case "response.cancel":
		s.turnMu.Lock()
		if s.cancelTurn != nil {
			s.cancelTurn()
		}
		s.turnMu.Unlock()
	}
}

func (s *voiceDeviceSession) update(event voiceDeviceEvent) {
	update := event.Session
	if update.Instructions != nil {
		s.instructions = clipDeviceText(*update.Instructions, voiceDeviceMaxPrompt)
	}
	if rate := update.Audio.Input.Format.Rate; rate != 0 {
		if rate < 8000 || rate > 48000 {
			s.fail("invalid_audio_format", "The sample rate has to be between 8000 and 48000 Hz.")
			return
		}
		s.inputRate = rate
	}
	if update.Tools != nil {
		s.tools = nil
		for _, tool := range update.Tools {
			if tool.Type != "function" || tool.Name == "" || len(s.tools) >= voiceDeviceMaxTools {
				continue
			}
			parameters := tool.Parameters
			if len(parameters) == 0 || !json.Valid(parameters) || string(parameters) == "null" {
				parameters = json.RawMessage(`{"type":"object","properties":{}}`)
			}
			s.tools = append(s.tools, provider.ToolDefinition{Name: tool.Name, Description: tool.Description, Parameters: parameters})
		}
	}
	// A wake word alone is too little to tell a language by: "Hey Justy" was
	// written down in Czech and in Cyrillic. The owner's choice comes first.
	if s.device.Language == "" || s.device.Language == "auto" {
		if language := strings.ToLower(update.JustAI.Language); deviceLanguage.MatchString(language) {
			s.device.Language = language
		}
	}
	if wake := update.JustAI.Wake; wake != nil && s.wakeBytes == 0 && wake.AudioMs > 0 && wake.AudioMs <= 5000 {
		// Always cut off what came before the request, and check it when the
		// owner wants that.
		s.wakeBytes = s.bytesFor(time.Duration(wake.AudioMs) * time.Millisecond)
		s.wakePhrase = clipDeviceText(wake.Phrase, 80)
	}
	if model, version := clipDeviceText(update.JustAI.Model, 80), clipDeviceText(update.JustAI.SoftwareVersion, 40); (model != "" && model != s.device.Model) || (version != "" && version != s.device.SoftwareVersion) {
		if _, err := s.app.DB.ExecContext(s.ctx, `UPDATE voice_devices SET model = COALESCE(NULLIF($2, ''), model), software_version = COALESCE(NULLIF($3, ''), software_version) WHERE id = $1`, s.device.ID, model, version); err != nil {
			slog.Warn("could not record voice device version", "deviceId", s.device.ID, "error", err)
		}
	}
	s.send(gin.H{"type": "session.updated", "session": gin.H{"type": "realtime"}})
}

func (s *voiceDeviceSession) bytesFor(duration time.Duration) int {
	return int(duration.Milliseconds()) * s.inputRate / 1000 * 2
}

// checkWakeWord transcribes the wake word once more, while the request is still
// being spoken. The small model on a device takes ordinary conversation for its
// wake word now and then; without this, the device would answer it. The check
// only ever turns a wake down when the transcription worked: a slow or failing
// endpoint must not make the device deaf.
func (s *voiceDeviceSession) checkWakeWord() {
	audio, phrase := s.audio[:s.wakeBytes], s.wakePhrase
	s.audio, s.wakeBytes = append([]byte(nil), s.audio[s.wakeBytes:]...), 0
	s.wakeAudio = audio
	if !s.device.VerifyWakeWord || phrase == "" {
		return
	}
	verdict := make(chan bool, 1)
	s.wake = verdict
	rate := s.inputRate
	s.work.Add(1)
	go func() {
		defer s.work.Done()
		ctx, cancel := context.WithTimeout(s.ctx, voiceDeviceWakeCheckLimit)
		defer cancel()
		transcript, err := s.transcribe(ctx, audio, rate)
		if err != nil {
			slog.Warn("voice device wake word could not be checked", "deviceId", s.device.ID, "error", err)
			verdict <- true
			return
		}
		heard := wakeWordHeard(phrase, transcript)
		if !heard {
			// The words stay out of the log: they were not meant for JustAI.
			slog.Info("voice device wake word turned down", "deviceId", s.device.ID, "phrase", phrase)
			s.send(gin.H{"type": "justai.wake_rejected"})
		}
		verdict <- heard
	}()
}

func (s *voiceDeviceSession) commit() {
	if s.wakeBytes > 0 {
		// The turn ended before all of the announced wake audio arrived.
		s.wakeBytes = min(s.wakeBytes, len(s.audio))
		s.checkWakeWord()
	}
	audio, rate := s.audio, s.inputRate
	spoken := append(append([]byte(nil), s.wakeAudio...), audio...)
	s.audio, s.wakeAudio, s.voice = nil, nil, nil
	if len(audio) < s.bytesFor(voiceDeviceMinSpeech) {
		s.heard = nil
		s.fail("input_audio_buffer_commit_empty", "Nothing was said.")
		return
	}
	heard := make(chan voiceDeviceHeard, 1)
	s.heard = heard
	s.voice = &voiceDeviceVoice{audio: spoken, rate: rate, heard: s.hearVoice(spoken, rate)}
	s.work.Add(1)
	go func() {
		defer s.work.Done()
		ctx, cancel := context.WithTimeout(s.ctx, voiceDeviceTranscribeLimit)
		defer cancel()
		text, err := s.transcribe(ctx, audio, rate)
		heard <- voiceDeviceHeard{text: text, err: err}
	}()
	s.send(gin.H{"type": "input_audio_buffer.committed"})
}

// transcribe writes down one finished piece of speech.
func (s *voiceDeviceSession) transcribe(ctx context.Context, audio []byte, rate int) (string, error) {
	endpointID, err := s.app.resolveTranscriptionEndpoint(ctx, s.device.userID, s.device.organizationID, optionalUUID(s.device.TranscriptionEndpointID), "transcription")
	if err != nil {
		return "", err
	}
	endpoint, err := s.app.providerEndpoint(ctx, endpointID)
	if err != nil {
		return "", err
	}
	pcm := levelSpeech(provider.ResamplePCM16(audio, rate, 16000))
	var stream provider.TranscriptionStream
	chunked := false
	switch transcriptionMode(endpoint) {
	case "":
		return "", fmt.Errorf("provider %s does not support a compatible transcription transport", endpoint.ProviderType)
	case "chunked":
		chunked = true
		// One window that holds all of it, so nothing is cut in the middle.
		stream, err = provider.OpenChunked(ctx, endpoint, endpoint.TranscriptionModel, s.device.Language, provider.ChunkedOptions{Window: voiceDeviceMaxSpeech + 5*time.Second, DisablePrompt: true})
	default:
		stream, err = provider.OpenRealtime(ctx, endpoint, endpoint.TranscriptionModel, s.device.Language)
	}
	if err != nil {
		return "", err
	}
	defer stream.Close()
	if err := stream.SendPCM(ctx, pcm, 16000); err != nil {
		return "", err
	}
	committed := make(chan error, 1)
	go func() { committed <- stream.Commit() }()
	parts := []string{}
	for {
		select {
		case event, open := <-stream.Events():
			if !open {
				return strings.Join(parts, " "), nil
			}
			if event.Err != nil {
				return "", event.Err
			}
			text := strings.TrimSpace(provider.CleanTranscriptText(event.Text))
			if event.Kind != "final" {
				continue
			}
			if text != "" && !isTranscriptionProtocolPayload(text) {
				parts = append(parts, text)
			}
			if !chunked {
				return strings.Join(parts, " "), nil
			}
		case err := <-committed:
			if err != nil {
				return "", err
			}
			committed = nil
		case <-ctx.Done():
			return "", ctx.Err()
		}
	}
}

func optionalUUID(value *uuid.UUID) string {
	if value == nil {
		return ""
	}
	return value.String()
}

// respond answers what was said. While a turn waits for its device tools, the
// same event only tells it to go on, which it does by itself.
func (s *voiceDeviceSession) respond() {
	s.turnMu.Lock()
	defer s.turnMu.Unlock()
	if s.cancelTurn != nil || s.heard == nil {
		return
	}
	ctx, cancel := context.WithCancel(s.ctx)
	s.cancelTurn = cancel
	heard, wake, voice := s.heard, s.wake, s.voice
	s.heard, s.wake, s.voice = nil, nil, nil
	instructions, tools := s.instructions, s.tools
	s.work.Add(1)
	go func() {
		defer s.work.Done()
		err := s.answer(ctx, heard, wake, voice, instructions, tools)
		stopped := ctx.Err() != nil
		// The turn is over before the device hears so, or its next one could
		// arrive while this one still counts as running.
		s.turnMu.Lock()
		s.cancelTurn = nil
		s.turnMu.Unlock()
		cancel()
		switch {
		case s.ctx.Err() != nil, errors.Is(err, errVoiceDeviceNoTurn):
		case stopped:
			s.done("cancelled", "", nil)
		case err != nil:
			slog.Warn("voice device turn failed", "deviceId", s.device.ID, "error", err)
			s.done("failed", err.Error(), nil)
		default:
			s.done("completed", "", []gin.H{{"type": "message"}})
		}
	}()
}

// errVoiceDeviceNoTurn ends a turn the device has already been told about.
var errVoiceDeviceNoTurn = errors.New("nothing to answer")

func (s *voiceDeviceSession) answer(ctx context.Context, heard <-chan voiceDeviceHeard, wake <-chan bool, voice *voiceDeviceVoice, instructions string, tools []provider.ToolDefinition) error {
	if wake != nil {
		select {
		case accepted := <-wake:
			if !accepted {
				return errVoiceDeviceNoTurn
			}
		case <-ctx.Done():
			return ctx.Err()
		}
	}
	var said voiceDeviceHeard
	select {
	case said = <-heard:
	case <-ctx.Done():
		return ctx.Err()
	}
	if said.err != nil {
		return fmt.Errorf("the speech could not be transcribed: %w", said.err)
	}
	if said.text == "" {
		s.fail("input_audio_buffer_commit_empty", "Nothing was said.")
		return errVoiceDeviceNoTurn
	}
	if !said.asked {
		s.send(gin.H{"type": "conversation.item.input_audio_transcription.completed", "transcript": said.text})
	}
	speaker := voice.wait(ctx)
	if speaker.speaker != nil {
		s.send(gin.H{"type": "justai.speaker", "name": speaker.speaker.name})
	}

	a, device := s.app, s.device
	usage, err := a.memberUsage(ctx, device.organizationID, device.userID)
	if err == nil && usage.usageLimitReached() {
		return fmt.Errorf("the monthly usage limit is used up")
	}
	endpointID, err := a.resolveEndpoint(ctx, device.userID, device.organizationID, optionalUUID(device.ChatEndpointID))
	if err != nil {
		return err
	}
	conversationID, err := a.voiceDeviceConversation(ctx, device, speaker.speaker)
	if err != nil {
		return err
	}
	endpoint, voiceName, err := a.voiceDeviceSpeech(ctx, device)
	if err != nil {
		return err
	}
	prompt := voiceDeviceInstructions
	if device.SpeakReminders {
		prompt += " A reminder made with set_reminder is also spoken by this device when it is due."
	}
	for _, extra := range []string{instructions, device.Instructions, speaker.prompt()} {
		if extra = strings.TrimSpace(extra); extra != "" {
			prompt += "\n\n" + extra
		}
	}
	state := &voiceState{
		conversationID: conversationID,
		endpointID:     endpointID,
		language:       device.Language,
		pending:        map[string]*voiceApproval{},
		device:         &voiceDeviceTurn{instructions: prompt, tools: append(voiceDeviceServerTools(), tools...), call: s.toolRunner(conversationID, voice)},
	}
	speech := s.newSpeaker(ctx, endpoint, voiceName)
	reply := &voiceDeviceReply{session: s, state: state, speaker: speech}
	a.runVoiceTurn(ctx, reply, state, device.userID, device.organizationID, said.text)
	speechErr := speech.finish()
	if ctx.Err() != nil {
		return ctx.Err()
	}
	if reply.err != nil {
		return reply.err
	}
	if reply.text != "" {
		s.send(gin.H{"type": "response.output_audio_transcript.done", "transcript": reply.text})
	}
	if speechErr != nil {
		return fmt.Errorf("the answer could not be spoken: %w", speechErr)
	}
	return nil
}

// wait gives the look at the voice a little longer than the transcription took,
// and then does without.
func (v *voiceDeviceVoice) wait(ctx context.Context) voiceHeard {
	if v == nil {
		return voiceHeard{}
	}
	timeout := time.NewTimer(voiceIdentifyLimit)
	defer timeout.Stop()
	select {
	case heard := <-v.heard:
		return heard
	case <-timeout.C:
	case <-ctx.Done():
	}
	return voiceHeard{}
}

// toolRunner runs the tools JustAI adds to a device's turn, and has the device
// run its own.
func (s *voiceDeviceSession) toolRunner(conversationID uuid.UUID, voice *voiceDeviceVoice) func(context.Context, provider.ToolCall) (string, error) {
	return func(ctx context.Context, call provider.ToolCall) (string, error) {
		var arguments struct{ Title, Content, Name string }
		_ = json.Unmarshal([]byte(call.Arguments), &arguments)
		switch call.Name {
		case "send_to_phone":
			return s.app.sendFromVoiceDevice(ctx, s.device, conversationID, arguments.Title, arguments.Content)
		case learnVoiceTool.Name:
			if voice == nil {
				return "Nobody spoke, so there is no voice to learn.", nil
			}
			return s.app.learnVoice(ctx, s.device, arguments.Name, printVoice(voice.audio, voice.rate))
		case forgetVoiceTool.Name:
			return s.app.forgetVoice(ctx, s.device, arguments.Name)
		}
		return s.callDevice(ctx, call)
	}
}

// callDevice has the device run one of its own tools.
func (s *voiceDeviceSession) callDevice(ctx context.Context, call provider.ToolCall) (string, error) {
	// The provider's call ids need not be unique within a session.
	id := "call_" + strings.ReplaceAll(uuid.NewString(), "-", "")
	result := make(chan string, 1)
	s.callsMu.Lock()
	s.calls[id] = result
	s.callsMu.Unlock()
	defer func() {
		s.callsMu.Lock()
		delete(s.calls, id)
		s.callsMu.Unlock()
	}()
	arguments := strings.TrimSpace(call.Arguments)
	if arguments == "" {
		arguments = "{}"
	}
	item := gin.H{"type": "function_call", "call_id": id, "name": call.Name, "arguments": arguments}
	s.send(gin.H{"type": "response.output_item.done", "item": item})
	s.done("completed", "", []gin.H{item})
	timeout := time.NewTimer(voiceDeviceToolLimit)
	defer timeout.Stop()
	select {
	case output := <-result:
		if len(output) > voiceDeviceMaxToolResult {
			output = strings.ToValidUTF8(output[:voiceDeviceMaxToolResult], "")
		}
		return output, nil
	case <-timeout.C:
		return "", fmt.Errorf("the device did not answer in time")
	case <-ctx.Done():
		return "", ctx.Err()
	}
}

func (s *voiceDeviceSession) send(event any) {
	s.writeMu.Lock()
	defer s.writeMu.Unlock()
	_ = s.connection.SetWriteDeadline(time.Now().Add(voiceDeviceWriteTimeout))
	if err := s.connection.WriteJSON(event); err != nil {
		// Reading fails too then, which ends the session.
		_ = s.connection.Close()
	}
}

func (s *voiceDeviceSession) fail(code, message string) {
	s.send(gin.H{"type": "error", "error": gin.H{"type": "invalid_request_error", "code": code, "message": message}})
}

func (s *voiceDeviceSession) done(status, message string, output []gin.H) {
	response := gin.H{"status": status, "output": output}
	if output == nil {
		response["output"] = []gin.H{}
	}
	if message != "" {
		response["status_details"] = gin.H{"error": gin.H{"message": message}}
	}
	s.send(gin.H{"type": "response.done", "response": response})
}

// voiceDeviceConversation is the chat a turn belongs to. A device keeps to one
// chat while people keep talking, and starts a new one after a pause, so an old
// topic does not leak into the next question. The same goes for another person,
// where voices are known.
func (a *App) voiceDeviceConversation(ctx context.Context, device voiceDevice, speaker *voiceProfile) (uuid.UUID, error) {
	who := uuid.NullUUID{}
	if speaker != nil {
		who = uuid.NullUUID{UUID: speaker.id, Valid: true}
	}
	var id uuid.UUID
	err := a.DB.QueryRowContext(ctx, `
		SELECT c.id FROM voice_devices d JOIN conversations c ON c.id = d.conversation_id
		WHERE d.id = $1 AND c.user_id = $2 AND c.organization_id = $3 AND c.archived_at IS NULL AND c.updated_at > now() - $4::interval
		  AND ($5::uuid IS NULL OR d.speaker_id IS NULL OR d.speaker_id = $5)`,
		device.ID, device.userID, device.organizationID, fmt.Sprintf("%d seconds", int(voiceDeviceMemory.Seconds())), who).Scan(&id)
	if err == nil {
		if who.Valid {
			_, err = a.DB.ExecContext(ctx, `UPDATE voice_devices SET speaker_id = $2 WHERE id = $1 AND speaker_id IS DISTINCT FROM $2`, device.ID, who)
		}
		return id, err
	}
	if err := a.DB.QueryRowContext(ctx, `INSERT INTO conversations (user_id, organization_id) VALUES ($1, $2) RETURNING id`, device.userID, device.organizationID).Scan(&id); err != nil {
		return id, err
	}
	_, err = a.DB.ExecContext(ctx, `UPDATE voice_devices SET conversation_id = $2, speaker_id = $3 WHERE id = $1`, device.ID, id, who)
	return id, err
}

// voiceDeviceSpeech is the endpoint that speaks for a device. It is chosen apart
// from the chat endpoint, because many chat endpoints, a ChatGPT plan among
// them, cannot speak.
func (a *App) voiceDeviceSpeech(ctx context.Context, device voiceDevice) (provider.Endpoint, string, error) {
	requested := optionalUUID(device.SpeechEndpointID)
	if requested == "" {
		// Endpoints with a speech model of their own are meant for this. Every
		// OpenAI-compatible endpoint claims to speak, whether it can or not.
		_ = a.DB.QueryRowContext(ctx, `
			SELECT id::text FROM endpoint_settings
			WHERE enabled = TRUE AND COALESCE(speech_model, '') <> '' AND COALESCE(capabilities->>'tts', 'true') = 'true' AND provider_type IN ('openai', 'openai-compatible')
			  AND ((scope_type = 'user' AND scope_id = $1) OR (scope_type = 'organization' AND scope_id = $2) OR scope_type = 'global')
			ORDER BY CASE scope_type WHEN 'user' THEN 1 WHEN 'organization' THEN 2 ELSE 3 END, created_at LIMIT 1`, device.userID, device.organizationID).Scan(&requested)
	}
	id, err := a.resolveTranscriptionEndpoint(ctx, device.userID, device.organizationID, requested, "tts")
	if err != nil {
		return provider.Endpoint{}, "", err
	}
	endpoint, err := a.providerEndpoint(ctx, id)
	return endpoint, device.Voice, err
}

// voiceDeviceReply stands in for the browser's connection in a voice turn and
// turns its events into what the device hears.
type voiceDeviceReply struct {
	session *voiceDeviceSession
	state   *voiceState
	speaker *voiceDeviceSpeaker
	text    string
	err     error
	// streamed is whether words of the answer have come already. The speaker may
	// still be holding them back: a single sentence has its end only at the end.
	streamed bool
}

func (r *voiceDeviceReply) WriteJSON(value any) error {
	envelope, ok := value.(models.SocketEnvelope)
	if !ok {
		return nil
	}
	data, _ := envelope.Data.(gin.H)
	switch envelope.Type {
	case "message.delta":
		delta, _ := data["delta"].(string)
		r.streamed = r.streamed || strings.TrimSpace(delta) != ""
		r.speaker.add(delta)
		r.session.send(gin.H{"type": "response.output_audio_transcript.delta", "delta": delta})
	case "message.completed":
		r.text, _ = data["content"].(string)
		// An answer that was never streamed, such as the fallback for an empty one.
		if !r.streamed {
			r.speaker.add(r.text)
		}
	case "tool.approval_required":
		// Nobody can press a button on a speaker. Said "yes" would not do
		// either: anybody in the room could say it.
		approvalID, _ := data["approvalId"].(string)
		r.session.app.decideVoiceApproval(r.state, approvalID, false)
	case "error":
		message, _ := data["message"].(string)
		r.err = errors.New(message)
	}
	return nil
}

func (r *voiceDeviceReply) ReadMessage() (int, []byte, error) {
	return 0, nil, errors.New("not readable")
}
func (r *voiceDeviceReply) WriteControl(int, []byte, time.Time) error { return nil }
func (r *voiceDeviceReply) SetWriteDeadline(time.Time) error          { return nil }
func (r *voiceDeviceReply) SetReadDeadline(time.Time) error           { return nil }
func (r *voiceDeviceReply) SetReadLimit(int64)                        {}
func (r *voiceDeviceReply) SetPongHandler(func(string) error)         {}
func (r *voiceDeviceReply) Close() error                              { return nil }

type voiceDeviceSentence struct {
	text  string
	audio chan []byte
}

// voiceDeviceSpeaker speaks an answer while it is being written. The next
// sentence is already being made while the current one is sent, so there is no
// gap between them.
type voiceDeviceSpeaker struct {
	ctx      context.Context
	cancel   context.CancelFunc
	splitter sentenceSplitter
	queue    chan (<-chan []byte)
	jobs     chan voiceDeviceSentence
	say      func(context.Context, string, func([]byte) error) error
	finished chan struct{}
	speech   *provider.Speech

	errMu sync.Mutex
	err   error
}

func (s *voiceDeviceSession) newSpeaker(ctx context.Context, endpoint provider.Endpoint, voice string) *voiceDeviceSpeaker {
	ctx, cancel := context.WithCancel(ctx)
	speech := provider.NewSpeech(endpoint, voice)
	// By the time there is a sentence to speak, the connection is open.
	go speech.Warm(ctx)
	speaker := &voiceDeviceSpeaker{
		ctx: ctx, cancel: cancel, speech: speech, say: speech.Say,
		queue:    make(chan (<-chan []byte), 1024),
		jobs:     make(chan voiceDeviceSentence, 1024),
		finished: make(chan struct{}),
	}
	go func() {
		defer close(speaker.finished)
		for sentence := range speaker.queue {
			for audio := range sentence {
				s.send(gin.H{"type": "response.output_audio.delta", "delta": base64.StdEncoding.EncodeToString(audio)})
			}
		}
	}()
	go speaker.synthesize()
	return speaker
}

func (p *voiceDeviceSpeaker) add(delta string) {
	for _, sentence := range p.splitter.add(delta) {
		p.speak(sentence)
	}
}

func (p *voiceDeviceSpeaker) speak(sentence string) {
	job := voiceDeviceSentence{text: sentence, audio: make(chan []byte, 512)}
	select {
	case p.jobs <- job:
	case <-p.ctx.Done():
		return
	}
	select {
	case p.queue <- job.audio:
	case <-p.ctx.Done():
	}
}

// synthesize has the sentences spoken in order, a few of them at a time.
func (p *voiceDeviceSpeaker) synthesize() {
	slots := make(chan struct{}, voiceDeviceParallelSpeech)
	for job := range p.jobs {
		select {
		case slots <- struct{}{}:
		case <-p.ctx.Done():
			close(job.audio)
			continue
		}
		go func() {
			defer func() { <-slots }()
			defer close(job.audio)
			err := p.say(p.ctx, job.text, func(pcm []byte) error {
				select {
				case job.audio <- pcm:
					return nil
				case <-p.ctx.Done():
					return p.ctx.Err()
				}
			})
			if err != nil && p.ctx.Err() == nil {
				p.errMu.Lock()
				if p.err == nil {
					p.err = err
				}
				p.errMu.Unlock()
				// The rest would have a hole in it, or fail the same way.
				p.cancel()
			}
		}()
	}
}

// finish waits until everything has been sent.
func (p *voiceDeviceSpeaker) finish() error {
	defer p.speech.Close()
	defer p.cancel()
	if rest := p.splitter.flush(); rest != "" {
		p.speak(rest)
	}
	close(p.jobs)
	close(p.queue)
	<-p.finished
	p.errMu.Lock()
	defer p.errMu.Unlock()
	return p.err
}
