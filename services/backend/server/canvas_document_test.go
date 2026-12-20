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

func TestArtifactKinds(t *testing.T) {
	for prompt, want := range map[string]string{
		"kannst du mir mal 3 design ideen eines React Dashboards erstellen?": "design",
		"Build an interactive landing page":                                  "design",
		"Erstelle eine Präsentation über KI":                                 "slides",
		"Zeichne ein Flussdiagramm":                                          "diagram",
		"Schreib ein Python-Skript":                                          "code",
		"Wie erstelle ich ein Dashboard?":                                    "",
		"Erkläre die Architektur des Dashboards":                             "",
		"Erstelle nur Text für eine Webseite":                                "",
	} {
		if got := artifactKind(prompt); got != want {
			t.Errorf("%s: got %q want %q", prompt, got, want)
		}
	}
}

func TestCanvasCreatesDesign(t *testing.T) {
	const file = "```tsx First\nexport default function App(){return <b>One</b>}\n```"
	for _, input := range []string{"<canvas-edit>" + file + "</canvas-edit> Created.", "Here it is:\n" + file, file + "\n" + file} {
		var saved, preview string
		stream := canvasStream{creating: "design", send: func(value any) error {
			m := value.(map[string]any)
			if m["type"] == "data-canvas" {
				data := m["data"].(gin.H)
				if data["kind"] == "delta" {
					preview += data["delta"].(string)
				}
			}
			return nil
		}}
		for _, r := range input {
			if err := stream.write(map[string]any{"type": "text-delta", "delta": string(r)}); err != nil {
				t.Fatal(err)
			}
		}
		var response strings.Builder
		if err := stream.finish(canvasDocument{}, func(d canvasDocument) error { saved = d.History[0].Text; return nil }, &response); err != nil {
			t.Fatal(err)
		}
		if saved != preview || !strings.HasPrefix(saved, file) || strings.Contains(response.String(), "export default") {
			t.Fatalf("saved=%q preview=%q chat=%q", saved, preview, response.String())
		}
	}
}

func TestCanvasMissingEndMarker(t *testing.T) {
	const file = "```tsx First\nexport default () => <b>One</b>\n```"
	for _, tc := range []struct {
		name, old, draft string
		ok               bool
	}{
		{"new", "", file, true},
		{"edit", file, strings.Replace(file, "One", "Two", 1), true},
		{"unfinished", file, file + "\n```tsx Second\nexport default", false},
		{"lost variant", file + "\n" + file, file, false},
		{"plain", "original", "half a sentence", false},
		{"empty", "", "", false},
	} {
		t.Run(tc.name, func(t *testing.T) {
			var doc canvasDocument
			var sent, response strings.Builder
			stream := canvasStream{send: func(value any) error {
				m := value.(map[string]any)
				if m["type"] == "text-delta" {
					sent.WriteString(m["delta"].(string))
				}
				return nil
			}}
			if tc.old == "" {
				stream.creating = "design"
			} else {
				doc.History = []canvasVersion{{Text: tc.old}}
			}
			for _, r := range canvasStart + "\n" + tc.draft {
				if err := stream.write(map[string]any{"type": "text-delta", "delta": string(r)}); err != nil {
					t.Fatal(err)
				}
			}
			saved := false
			err := stream.finish(doc, func(d canvasDocument) error { saved = true; return nil }, &response)
			if saved != tc.ok {
				t.Fatalf("saved=%v, error=%v", saved, err)
			}
			if !tc.ok {
				if !errors.Is(err, errIncompleteCanvas) {
					t.Fatal(err)
				}
				if sent.Len() != 0 || response.Len() != 0 {
					t.Fatal("failed generation leaked into assistant text")
				}
				return
			}
			if err != nil || sent.String() != response.String() {
				t.Fatalf("chat=%q error=%v", sent.String(), err)
			}
		})
	}
}

func TestNormalizeCanvasDesign(t *testing.T) {
	file := "```tsx\nexport default () => <main/>\n```"
	input := "Hier sind drei Ideen:\n### A\n" + file + "\n### B\n" + strings.Replace(file, "tsx", "jsx", 1) + "\n### C\n" + file + "\nFertig!"
	if n := canvasFileCount(normalizeCanvasDesign(input)); n != 3 {
		t.Fatalf("expected 3 designs, got %d", n)
	}
	if canvasFileCount(normalizeCanvasDesign(input+"\n```tsx\nconst x =")) != 0 {
		t.Fatal("truncated file accepted")
	}
}
