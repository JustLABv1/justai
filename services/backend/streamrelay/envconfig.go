package streamrelay

import (
	"fmt"
	"strings"
)

// ParseSources parses "id=https://url,id2=Display name|https://url2" (commas or
// newlines separate entries; an optional "Name|" prefix sets a display name). Validation of IDs and URLs happens in New.
func ParseSources(raw string) (Config, error) {
	cfg := Config{Sources: map[string]string{}}
	for _, entry := range strings.FieldsFunc(raw, func(r rune) bool { return r == ',' || r == '\n' || r == '\r' }) {
		id, u, ok := strings.Cut(strings.TrimSpace(entry), "=")
		id, u = strings.TrimSpace(id), strings.TrimSpace(u)
		if !ok || id == "" || u == "" {
			return Config{}, fmt.Errorf("RELAY_SOURCES entries must look like id=https://host/stream.mp3 or id=https://host/playlist.m3u8")
		}
		if !strings.HasPrefix(u, "https://") {
			if name, rest, found := strings.Cut(u, "|"); found {
				if cfg.Names == nil {
					cfg.Names = map[string]string{}
				}
				cfg.Names[id] = strings.TrimSpace(name)
				u = strings.TrimSpace(rest)
			}
		}
		if _, dup := cfg.Sources[id]; dup {
			return Config{}, fmt.Errorf("duplicate source %q", id)
		}
		cfg.Sources[id] = u
	}
	return cfg, nil
}

// ParseMedia parses "id=https://host/prefix/,id2=https://other/prefix/" into
// media URL prefixes. Validation happens in New.
func ParseMedia(raw string) (map[string]string, error) {
	media := map[string]string{}
	for _, entry := range strings.FieldsFunc(raw, func(r rune) bool { return r == ',' || r == '\n' || r == '\r' }) {
		id, u, ok := strings.Cut(strings.TrimSpace(entry), "=")
		id, u = strings.TrimSpace(id), strings.TrimSpace(u)
		if !ok || id == "" || u == "" {
			return nil, fmt.Errorf("RELAY_MEDIA entries must look like id=https://host/prefix/")
		}
		if _, dup := media[id]; dup {
			return nil, fmt.Errorf("duplicate media %q", id)
		}
		media[id] = u
	}
	return media, nil
}

// ParseTokens splits tokens separated by commas or newlines (rotation allows several).
func ParseTokens(raw string) []string {
	var out []string
	for _, t := range strings.FieldsFunc(raw, func(r rune) bool { return r == ',' || r == '\n' || r == '\r' }) {
		if t = strings.TrimSpace(t); t != "" {
			out = append(out, t)
		}
	}
	return out
}
