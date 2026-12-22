package server

import (
	"regexp"
	"strconv"
	"strings"

	"justai-backend/provider"
)

var createArtifact = regexp.MustCompile(`(?i)\b(?:erstell\w*|entwirf|entwerf\w*|design\w*|bau|baue|bauen|generier\w*|mach|mache|machen|programmier\w*|zeichne\w*|zeig|zeige|gestalte\w*|schreib\w*|create|build|make|generate|draw|write|prototype|develop|show|give)\b`)
var visualArtifact = regexp.MustCompile(`(?i)\b(?:dashboards?|websites?|webseiten?|landing[ -]?pages?|web[ -]?apps?|mockups?|prototyp\w*|ui[ -]?designs?|user interfaces?|designideen|design[ -]?(?:ideen|varianten|konzepte)|wireframes?|react[ -]?(?:components?|komponenten?)|app[ -]?designs?)\b`)

// Requests for prose about a website or dashboard, or about an existing page,
// are ordinary chat turns.
var proseRequest = regexp.MustCompile(`(?i)https?://|\b(?:\w*text(?:e|en)?|\w*artikel|\w*beitrag|zusammenfassung|fasse|zusammen|kürz\w*|e-?mails?|anleitung|analys\w*|erklär\w*|konzeptpapier|liste|vergleich\w*|articles?|posts?|summar\w*|essay|explain\w*|guide|list|compare)(?:[^\pL]|$)`)

func artifactKind(text string) string {
	text = strings.ToLower(strings.TrimSpace(text))
	if !createArtifact.MatchString(text) || strings.HasPrefix(text, "wie ") || strings.HasPrefix(text, "how ") {
		return ""
	}
	switch {
	case strings.Contains(text, "mermaid"), strings.Contains(text, "flussdiagramm"), strings.Contains(text, "flowchart"), strings.Contains(text, "architekturdiagramm"):
		return "diagram"
	case strings.Contains(text, "präsentation"), strings.Contains(text, "presentation"), strings.Contains(text, "folien"), strings.Contains(text, "slide deck"):
		return "slides"
	case visualArtifact.MatchString(text) && !proseRequest.MatchString(text):
		return "design"
	case strings.Contains(text, "skript"), strings.Contains(text, "python script"), strings.Contains(text, "code canvas"), strings.Contains(text, "code-canvas"):
		return "code"
	}
	return ""
}

const artifactFormat = "Use one Markdown fenced block per variant, with a short descriptive name after the language on the opening line. Separate blocks by a newline. No prose between blocks. Return exactly as many complete variants as requested. "
const designFormat = "Generate interactive React designs. Each block starts with ```tsx followed by a space and a variant name. Each is a standalone TSX file with export default function App(). Available imports ONLY react, lucide-react, recharts and named shadcn components from @/components/ui/{button,card,badge,input,table,tabs,progress,separator,textarea} (import each component from its own module, e.g. Button only from @/components/ui/button). Tailwind CSS v4 is available. Use polished responsive layouts, distinct visual directions, meaningful local sample data, functional buttons, filters, navigation and state. Set a clearly readable text color on every colored or dark surface, above all on buttons, and in their hover state. Keep labels and badges fully inside their container, or leave room for them. No external resources, requests, relative imports or scripts. Keep code concise."

func artifactPrompt(kind string) string {
	spec := map[string]string{"design": designFormat, "diagram": "Use a mermaid fence for each diagram.", "slides": "Use a single slides fence with Markdown slides separated by a line containing only ---. Use clear headings and concise content.", "code": "Use a fence with the requested programming language, e.g. python, javascript, go or sql."}
	return "Create the requested artifact now, unless the user clearly asks for something else; then answer normally without the tags. Begin exactly with <canvas-edit> then a newline. " + artifactFormat + spec[kind] + " After all complete fences, write </canvas-edit> followed by a single short sentence in the user's language. Do not output an explanation or plan first, and keep any internal reasoning to a brief outline: never draft the code twice."
}

// Reasoning counts against the output budget, and several complete React files
// need far more than the default chat limit and request timeout.
const canvasOutputTokens = 16384
const canvasTimeoutSeconds = 600

func canvasEndpoint(endpoint provider.Endpoint) provider.Endpoint {
	if endpoint.MaxOutputTokens > 0 && endpoint.MaxOutputTokens < canvasOutputTokens {
		endpoint.FallbackOutputTokens = endpoint.MaxOutputTokens
		endpoint.MaxOutputTokens = canvasOutputTokens
	}
	endpoint.TimeoutSeconds = max(endpoint.TimeoutSeconds, canvasTimeoutSeconds)
	return endpoint
}

// kind reports which artifact the document holds, or "" for text.
func (d canvasDocument) kind() string {
	if len(d.History) == 0 {
		return ""
	}
	text := strings.TrimSpace(d.History[len(d.History)-1].Text)
	if canvasFileCount(text) == 0 {
		return ""
	}
	header, _, _ := strings.Cut(strings.TrimPrefix(text, "```"), "\n")
	lang, _, _ := strings.Cut(strings.TrimSpace(header), " ")
	switch strings.ToLower(lang) {
	case "tsx", "jsx", "react":
		return "design"
	case "mermaid":
		return "diagram"
	case "slides":
		return "slides"
	}
	return "code"
}

func (d canvasDocument) instructions(kind string, variant int) string {
	if len(d.History) == 0 {
		return artifactPrompt(kind)
	}
	current := strings.TrimSpace(d.History[len(d.History)-1].Text)
	if strings.HasPrefix(current, "```") {
		extra := " This document is a set of fenced files. Return ONLY the files you change, each complete and with exactly its current fence language and title; files you leave out stay unchanged. Give an additional variant a new title. To remove a variant, return its fence with the single line DELETE. Separate files by a newline, no prose between them."
		if variant > 0 && variant <= strings.Count(current, "```")/2 {
			extra += " The selected variant is number " + strconv.Itoa(variant) + ". Apply implicit edits to this variant unless explicitly asked otherwise."
		}
		if strings.HasPrefix(current, "```tsx") || strings.HasPrefix(current, "```jsx") {
			extra += " " + designFormat
		}
		return strings.Replace(canvasInstructions, "the COMPLETE updated Markdown", "the changed files", 1) + extra
	}
	return canvasInstructions
}

// Some models label each design outside its fence. Only normalize new designs:
// an ordinary document may intentionally mix prose and source examples.
// A variant cut off at the end is dropped when complete ones precede it.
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
	if len(files) == 0 {
		return text
	}
	return strings.Join(files, "\n")
}
