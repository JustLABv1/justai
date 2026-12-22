package provider

import (
	"encoding/json"
	"strings"
)

// rejectsReasoning reports that a provider refused the requested reasoning
// settings, for example because the model cannot think.
func rejectsReasoning(err error) bool {
	text := strings.ToLower(err.Error())
	return strings.Contains(text, "failed (4") &&
		(strings.Contains(text, "reasoning") || strings.Contains(text, "thinking"))
}

// withoutReasoning drops the settings a provider refused. Only the ChatGPT
// route is asked for reasoning text; the others send it unasked, so their
// callback stays.
func withoutReasoning(endpoint Endpoint) (Endpoint, bool) {
	asked := endpoint.ReasoningEffort != ""
	endpoint.ReasoningEffort = ""
	if endpoint.ProviderType == ChatGPTProviderType && endpoint.OnReasoning != nil {
		asked = true
		endpoint.OnReasoning = nil
	}
	return endpoint, asked
}

// reasoningText reads the two names gateways use for streamed reasoning. Some
// send both with the same text.
func reasoningText(content, reasoning json.RawMessage) string {
	if text := openAIStreamText(content); text != "" {
		return text
	}
	return openAIStreamText(reasoning)
}

func (e Endpoint) reason(text string) error {
	if text == "" || e.OnReasoning == nil {
		return nil
	}
	return e.OnReasoning(text)
}

const (
	thinkStart = "<think>"
	thinkEnd   = "</think>"
)

// thinkSplitter separates a leading <think> block, which local servers without
// a reasoning parser leave in the answer, from the answer itself.
type thinkSplitter struct {
	reason, answer func(string) error
	pending        string
	inside, done   bool
	// trim drops the line breaks around the block, however they are split.
	trim bool
}

func (s *thinkSplitter) write(delta string) error {
	if s.done {
		if s.trim {
			delta = strings.TrimLeft(delta, "\r\n")
			s.trim = delta == ""
		}
		if delta == "" {
			return nil
		}
		return s.answer(delta)
	}
	s.pending += delta
	if !s.inside {
		text := strings.TrimLeft(s.pending, " \r\n\t")
		if len(text) < len(thinkStart) && strings.HasPrefix(thinkStart, text) {
			return nil
		}
		if !strings.HasPrefix(text, thinkStart) {
			return s.flush()
		}
		s.inside = true
		s.trim = true
		s.pending = text[len(thinkStart):]
	}
	if s.trim {
		s.pending = strings.TrimLeft(s.pending, "\r\n")
		s.trim = s.pending == ""
	}
	thought, answer, closed := strings.Cut(s.pending, thinkEnd)
	if closed {
		s.pending = ""
		s.done = true
		if err := s.reason(thought); err != nil {
			return err
		}
		s.trim = true
		return s.write(answer)
	}
	// Hold back what may be the start of the closing tag.
	keep := 0
	for size := 1; size < len(thinkEnd) && size <= len(s.pending); size++ {
		if strings.HasSuffix(s.pending, thinkEnd[:size]) {
			keep = size
		}
	}
	thought = s.pending[:len(s.pending)-keep]
	s.pending = s.pending[len(s.pending)-keep:]
	return s.reason(thought)
}

// flush sends what is still held back when the stream ends or moves on.
func (s *thinkSplitter) flush() error {
	text := s.pending
	s.pending = ""
	if s.done || text == "" {
		s.done = true
		return nil
	}
	s.done = true
	if s.inside {
		return s.reason(text)
	}
	return s.answer(text)
}
