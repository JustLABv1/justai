package provider

import (
	"net/url"
	"strings"
	"time"
)

// retiredOpenAIModels are models OpenAI switches off, the first day they are
// gone and what OpenAI names as their successor
// (https://developers.openai.com/api/docs/deprecations). From that day on the
// successor is asked instead, so an endpoint nobody looked at keeps working.
var retiredOpenAIModels = map[string]struct {
	from      string
	successor string
}{
	"tts-1":           {"2027-01-06", realtimeSpeechModel},
	"tts-1-hd":        {"2027-01-06", realtimeSpeechModel},
	"gpt-4o-mini-tts": {"2027-01-06", realtimeSpeechModel},
	"gpt-4o":          {"2027-01-14", "gpt-6-luna"},
	"gpt-4o-mini":     {"2027-01-14", "gpt-6-luna"},
	"gpt-4.1":         {"2027-01-14", "gpt-6-luna"},
	"gpt-4.1-mini":    {"2027-01-14", "gpt-6-luna"},
	"whisper-1":       {"2027-02-26", "gpt-transcribe"},
	// gpt-4o-transcribe-diarize is not listed: its successor does not tell
	// speakers apart.
	"gpt-4o-transcribe":      {"2027-02-26", "gpt-transcribe"},
	"gpt-4o-mini-transcribe": {"2027-02-26", "gpt-transcribe"},
}

// CurrentModel is model, or its successor once OpenAI has switched it off.
// Dated versions ("gpt-4o-mini-2024-07-18") go with their model.
func CurrentModel(model string, now time.Time) string {
	name := strings.TrimSpace(model)
	if cut := len(name) - len("-2006-01-02"); cut > 0 {
		if _, err := time.Parse("-2006-01-02", name[cut:]); err == nil {
			name = name[:cut]
		}
	}
	retired, listed := retiredOpenAIModels[name]
	if !listed || now.UTC().Format(time.DateOnly) < retired.from {
		return model
	}
	return retired.successor
}

// WithCurrentModels replaces the models of an endpoint at OpenAI that have been
// switched off. Other providers use the same names for models of their own.
func WithCurrentModels(endpoint Endpoint, now time.Time) Endpoint {
	if !isOpenAIItself(endpoint) {
		return endpoint
	}
	for _, model := range []*string{&endpoint.ChatModel, &endpoint.VisionModel, &endpoint.TranscriptionModel, &endpoint.SpeechModel} {
		*model = CurrentModel(*model, now)
	}
	return endpoint
}

func isOpenAIItself(endpoint Endpoint) bool {
	if endpoint.ProviderType != "openai" && endpoint.ProviderType != "openai-compatible" {
		return false
	}
	target, err := url.Parse(endpoint.BaseURL)
	if err != nil {
		return false
	}
	host := strings.ToLower(target.Hostname())
	return host == "api.openai.com" || strings.HasSuffix(host, ".api.openai.com")
}

// defaultSpeechModel speaks for an endpoint that names no model of its own.
// Compatible servers know the older name; OpenAI itself is about to drop it.
func defaultSpeechModel(endpoint Endpoint) string {
	if isOpenAIItself(endpoint) {
		return realtimeSpeechModel
	}
	return "gpt-4o-mini-tts"
}

func defaultChatModel(endpoint Endpoint) string {
	if isOpenAIItself(endpoint) {
		return "gpt-6-luna"
	}
	return "gpt-4o-mini"
}
