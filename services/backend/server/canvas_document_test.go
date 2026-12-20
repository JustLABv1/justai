package server

import (
	"errors"
	"strings"
	"testing"

	"github.com/gin-gonic/gin"
)

func TestCanvasStreaming(t *testing.T) {
	for _, tc := range []struct {
		name, output, chat, document string
		failure                      bool
	}{
		{"edit", " \n<canvas-edit>\n# Neu 📝\n</canvas-edit> Gekürzt.", "Gekürzt.", "# Neu 📝", false},
		{"question", "Das Thema ist KI.", "Das Thema ist KI.", "", false},
		{"partial tag", "<can", "<can", "", false},
		{"truncated", "<canvas-edit>half", "", "", true},
		{"empty", "<canvas-edit> </canvas-edit>", "", "", true},
		{"same", "<canvas-edit>Alt</canvas-edit> Gleich.", "Gleich.", "", false},
		{"conflict", "<canvas-edit>Neu</canvas-edit>", "", "", true},
	} {
		t.Run(tc.name, func(t *testing.T) {
			var chat, live, response strings.Builder
			var committed, saved string
			stream := canvasStream{send: func(value any) error {
				m := value.(map[string]any)
				switch m["type"] {
				case "text-delta":
					chat.WriteString(m["delta"].(string))
				case "data-canvas":
					data := m["data"].(gin.H)
					if data["kind"] == "delta" {
						live.WriteString(data["delta"].(string))
					}
					if data["kind"] == "commit" {
						committed = data["delta"].(string)
					}
				}
				return nil
			}}
			for _, r := range tc.output {
				response.WriteRune(r)
				if err := stream.write(map[string]any{"type": "text-delta", "id": "a", "delta": string(r)}); err != nil {
					t.Fatal(err)
				}
			}
			if err := stream.write(map[string]any{"type": "text-end", "id": "a"}); err != nil {
				t.Fatal(err)
			}
			if tc.document != "" && strings.TrimSpace(live.String()) != tc.document {
				t.Fatal("missing live preview")
			}
			err := stream.finish(canvasDocument{Revision: 1, History: []canvasVersion{{Text: "Alt"}}}, func(d canvasDocument) error {
				if tc.name == "conflict" {
					return errors.New("conflict")
				}
				if len(d.History) != 2 || d.History[0].Text != "Alt" {
					t.Fatal("previous version lost")
				}
				saved = d.History[1].Text
				return nil
			}, &response)
			if (err != nil) != tc.failure || chat.String() != tc.chat || response.String() != tc.chat || saved != tc.document || committed != saved {
				t.Fatalf("err=%v chat=%q persisted=%q saved=%q committed=%q", err, chat.String(), response.String(), saved, committed)
			}
		})
	}
}
