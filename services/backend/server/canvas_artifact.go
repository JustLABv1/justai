package server

import (
	"regexp"
	"strconv"
	"strings"
)

var createArtifact = regexp.MustCompile(`(?i)\b(?:erstell\w*|entwirf|entwerf\w*|design\w*|bau\w*|generier\w*|mach\w*|programmiere|zeichne|zeig\w*|gestalte|schreib\w*|create|build|make|generate|draw|write|prototype|develop|show|give)\b`)
var visualArtifact = regexp.MustCompile(`(?i)\b(?:dashboards?|websites?|webseiten?|landing[ -]?pages?|web[ -]?apps?|mockups?|prototyp\w*|ui[ -]?(?:designs?)?|designideen|design[ -]?(?:varianten|konzepte)|interfaces?|wireframes?|react[ -]?(?:components?|komponenten?)|app[ -]?designs?)\b`)

func artifactKind(text string) string {
	text = strings.ToLower(strings.TrimSpace(text))
	if !createArtifact.MatchString(text) || strings.Contains(text, "nur text") || strings.Contains(text, "text only") || strings.HasPrefix(text, "wie erstelle") || strings.HasPrefix(text, "how do i") {
		return ""
	}
	switch {
	case strings.Contains(text, "mermaid"), strings.Contains(text, "flussdiagramm"), strings.Contains(text, "flowchart"), strings.Contains(text, "architekturdiagramm"):
		return "diagram"
	case strings.Contains(text, "präsentation"), strings.Contains(text, "presentation"), strings.Contains(text, "folien"), strings.Contains(text, "slide deck"):
		return "slides"
	case visualArtifact.MatchString(text):
		return "design"
	case strings.Contains(text, "skript"), strings.Contains(text, "python script"), strings.Contains(text, "code canvas"), strings.Contains(text, "code-canvas"):
		return "code"
	}
	return ""
}

const artifactFormat = "Use one Markdown fenced block per variant, with a short descriptive name after the language on the opening line. Separate blocks by a newline. No prose between blocks. Return exactly as many complete variants as requested. "
const designFormat = "Generate interactive React designs. Each block starts with ```tsx followed by a space and a variant name. Each is a standalone TSX file with export default function App(). Available imports ONLY react, lucide-react, recharts and named shadcn components from @/components/ui/{button,card,badge,input,table,tabs,progress,separator,textarea} (one path per module). Tailwind CSS v4 is available. Use polished responsive layouts, distinct visual directions, meaningful local sample data, functional buttons, filters, navigation and state. No external resources, requests, relative imports or scripts. Keep code concise."

func artifactPrompt(kind string) string {
	spec := map[string]string{"design": designFormat, "diagram": "Use a mermaid fence for each diagram.", "slides": "Use a single slides fence with Markdown slides separated by a line containing only ---. Use clear headings and concise content.", "code": "Use a fence with the requested programming language, e.g. python, javascript, go or sql."}
	return "Create the requested artifact now. Begin exactly with <canvas-edit> then a newline. " + artifactFormat + spec[kind] + " After all complete fences, write </canvas-edit> followed by a single short sentence in the user's language. Do not output an explanation or plan first."
}
func (d canvasDocument) instructions(kind string, variant int) string {
	if len(d.History) == 0 {
		return artifactPrompt(kind)
	}
	current := strings.TrimSpace(d.History[len(d.History)-1].Text)
	if strings.HasPrefix(current, "```") {
		extra := " Preserve all variants in order, and all fence languages and titles. Return complete files, including unchanged variants. " + artifactFormat
		if variant > 0 && variant <= strings.Count(current, "```")/2 {
			extra += " The selected variant is number " + strconv.Itoa(variant) + ". Apply implicit edits to this variant unless explicitly asked otherwise."
		}
		if strings.HasPrefix(current, "```tsx") || strings.HasPrefix(current, "```jsx") {
			extra += designFormat
		}
		return canvasInstructions + extra
	}
	return canvasInstructions
}

// Some models label each design outside its fence. Only normalize new designs:
// an ordinary document may intentionally mix prose and source examples.
func normalizeCanvasDesign(text string) string {
	var files []string
	var block []string
	for _, line := range strings.Split(text, "\n") {
		trimmed := strings.TrimSpace(line)
		if block == nil {
			if !strings.HasPrefix(trimmed, "```") {
				continue
			}
			header := strings.TrimSpace(strings.TrimPrefix(trimmed, "```"))
			lang, _, _ := strings.Cut(header, " ")
			switch strings.ToLower(lang) {
			case "jsx", "tsx", "react", "javascript", "js", "typescript", "ts":
				block = []string{"```tsx" + header[len(lang):]}
			default:
				return text
			}
		} else if trimmed == "```" {
			if len(block) < 2 {
				return text
			}
			files = append(files, strings.Join(block, "\n")+"\n```")
			block = nil
		} else {
			block = append(block, line)
		}
	}
	if block != nil || len(files) == 0 {
		return text
	}
	return strings.Join(files, "\n")
}
