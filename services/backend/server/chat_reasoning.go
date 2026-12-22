package server

import (
	"fmt"
	"strings"
)

const maxStoredReasoningBytes = 64 * 1024

// reasoningStream shows the model's thinking as its own block. The block ends
// as soon as anything else is written.
type reasoningStream struct {
	id    string
	send  func(any) error
	count int
	open  bool
	text  strings.Builder
}

func (s *reasoningStream) delta(text string) error {
	if text == "" {
		return nil
	}
	if !s.open {
		s.open = true
		s.count++
		if s.text.Len() > 0 {
			s.text.WriteString("\n\n")
		}
		if err := s.send(map[string]any{"type": "reasoning-start", "id": s.blockID()}); err != nil {
			return err
		}
	}
	if s.text.Len() < maxStoredReasoningBytes {
		s.text.WriteString(text)
	}
	return s.send(map[string]any{"type": "reasoning-delta", "id": s.blockID(), "delta": text})
}

func (s *reasoningStream) blockID() string { return fmt.Sprintf("%s:%d", s.id, s.count) }

func (s *reasoningStream) write(value any) error {
	if s.open {
		s.open = false
		if err := s.send(map[string]any{"type": "reasoning-end", "id": s.blockID()}); err != nil {
			return err
		}
	}
	return s.send(value)
}

// parts returns the stored form, or nothing when the model did not think.
func (s *reasoningStream) parts() []map[string]any {
	text := strings.TrimSpace(s.text.String())
	if text == "" {
		return nil
	}
	return []map[string]any{{"type": "reasoning", "text": text, "state": "done"}}
}

// leadsAssistantText reports parts that belong before the answer.
func leadsAssistantText(part map[string]any) bool {
	kind, _ := part["type"].(string)
	return kind == "reasoning" || kind == "data-history-summary"
}

func reasoningEffort(value string) string {
	switch value {
	case "low", "high":
		return value
	}
	return ""
}
