package server

import (
	"encoding/binary"
	"regexp"
	"sort"
	"strings"
	"unicode"
)

// This file holds the parts of a voice device's turn that work on plain text
// and samples: checking the wake word, evening out the microphone's level, and
// cutting an answer into sentences that can be spoken while it is still written.

var wakeWordGreetings = map[string]bool{"hey": true, "hi": true, "hallo": true, "hello": true, "ok": true, "okay": true}

// wakeWordSpellings are what speech recognition makes of a greeting before a
// name it does not know.
var wakeWordSpellings = map[string]string{"hej": "hey", "hei": "hey", "hi": "hey", "hay": "hey", "hai": "hey", "ey": "hey", "okey": "okay", "ok": "okay"}

func speechWords(value string) []string {
	return strings.FieldsFunc(strings.ToLower(value), func(r rune) bool { return !unicode.IsLetter(r) && !unicode.IsDigit(r) })
}

// wakeWordHeard is whether transcript contains something that sounds enough like
// phrase. Speech recognition writes names its own way ("Hey Travis"), so near
// misses count. The greeting alone does not: "hey" is said all the time.
func wakeWordHeard(phrase, transcript string) bool {
	phraseWords := speechWords(phrase)
	if len(phraseWords) == 0 {
		return true
	}
	coreWords := phraseWords
	if len(phraseWords) > 1 && wakeWordGreetings[phraseWords[0]] {
		coreWords = phraseWords[1:]
	}
	full, core := strings.Join(phraseWords, ""), strings.Join(coreWords, "")
	// Where a greeting belongs to it, the name alone has to be closer: "Justin"
	// is somebody else than "Hey Justy", though "Hey Justin" may be how the
	// speech recognition wrote it.
	coreThreshold := wakeWordThreshold(core)
	if full != core {
		coreThreshold = max(coreThreshold, 0.7)
	}
	// With the greeting there is more to go by, but not for a short name: "okay,
	// na gut" is close to "Okay Nabu".
	fullThreshold := 0.65
	if len([]rune(core)) < 5 {
		fullThreshold = 0.85
	}
	words := speechWords(transcript)
	if full != core {
		full = spelledGreeting(phraseWords[0]) + core
		for index, word := range words {
			words[index] = spelledGreeting(word)
		}
	}
	for start := range words {
		joined := ""
		for end := start; end < len(words) && end < start+len(phraseWords)+1; end++ {
			joined += words[end]
			if similarity(joined, core) >= coreThreshold || (full != core && similarity(joined, full) >= fullThreshold) {
				return true
			}
		}
	}
	return false
}

func spelledGreeting(word string) string {
	if usual, listed := wakeWordSpellings[word]; listed {
		return usual
	}
	return word
}

// Short words are only a letter or two away from ordinary ones.
func wakeWordThreshold(word string) float64 {
	if len([]rune(word)) < 5 {
		return 0.8
	}
	return 0.6
}

// similarity is 1 for equal words and 0 for words with nothing in common.
func similarity(left, right string) float64 {
	a, b := []rune(left), []rune(right)
	longest := max(len(a), len(b))
	if longest == 0 {
		return 1
	}
	row := make([]int, len(b)+1)
	for index := range row {
		row[index] = index
	}
	for i := range a {
		diagonal := row[0]
		row[0] = i + 1
		for j := range b {
			cost := diagonal
			if a[i] != b[j] {
				cost++
			}
			diagonal = row[j+1]
			row[j+1] = min(cost, row[j]+1, row[j+1]+1)
		}
	}
	return 1 - float64(row[len(b)])/float64(longest)
}

// levelSpeech brings quiet far-field speech up to a normal level. Transcription
// treats audio below a fixed level as silence, and a speaker across the room is
// recorded well below it. The loudest hundredth is ignored so a click does not
// set the level; what is nearly silent stays silent.
func levelSpeech(pcm []byte) []byte {
	const target, floor, maxGain = 12000, 60, 24
	samples := len(pcm) / 2
	if samples == 0 {
		return pcm
	}
	levels := make([]int, samples)
	for index := range levels {
		value := int(int16(binary.LittleEndian.Uint16(pcm[index*2:])))
		levels[index] = max(value, -value)
	}
	sort.Ints(levels)
	peak := levels[samples*99/100]
	if peak < floor || peak >= target {
		return pcm
	}
	gain := min(float64(target)/float64(peak), maxGain)
	result := make([]byte, samples*2)
	for index := 0; index < samples; index++ {
		value := float64(int16(binary.LittleEndian.Uint16(pcm[index*2:]))) * gain
		binary.LittleEndian.PutUint16(result[index*2:], uint16(int16(max(-32768, min(32767, value)))))
	}
	return result
}

const (
	minSpokenSentence = 24
	maxSpokenSentence = 320
)

// sentenceSplitter cuts text into sentences as it arrives. Code blocks are left
// out: nobody wants to have code read to them.
type sentenceSplitter struct {
	pending []rune
	inCode  bool
}

func (s *sentenceSplitter) add(delta string) []string {
	s.pending = append(s.pending, []rune(delta)...)
	result := []string{}
	for {
		cut := sentenceEnd(s.pending)
		if cut == 0 {
			return result
		}
		if text := s.speakable(string(s.pending[:cut])); text != "" {
			result = append(result, text)
		}
		s.pending = s.pending[cut:]
	}
}

func (s *sentenceSplitter) flush() string {
	text := s.speakable(string(s.pending))
	s.pending = nil
	return text
}

// sentenceEnd is where the first complete sentence ends, or 0. The character
// after the full stop has to be there already, or "3.5" would be cut in two.
func sentenceEnd(text []rune) int {
	for index := 0; index+1 < len(text); index++ {
		if text[index] == '\n' && strings.TrimSpace(string(text[:index])) != "" {
			return index + 1
		}
		if index+1 < minSpokenSentence || !unicode.IsSpace(text[index+1]) {
			continue
		}
		switch text[index] {
		case '!', '?', '…', ':':
			return index + 1
		case '.':
			// "3. Oktober" and "z. B." go on after the full stop.
			previous := text[index-1]
			if !unicode.IsDigit(previous) && !(unicode.IsLetter(previous) && !unicode.IsLetter(text[index-2])) {
				return index + 1
			}
		}
	}
	if len(text) < maxSpokenSentence {
		return 0
	}
	for index := maxSpokenSentence - 1; index > 0; index-- {
		if unicode.IsSpace(text[index]) {
			return index + 1
		}
	}
	return maxSpokenSentence
}

var (
	markdownLink   = regexp.MustCompile(`!?\[([^\]]*)\]\([^)]*\)`)
	bareURL        = regexp.MustCompile(`https?://\S+`)
	citationMark   = regexp.MustCompile(`\s*\[\d+(?:\s*,\s*\d+)*\]`)
	markdownPrefix = regexp.MustCompile(`^\s*(?:#{1,6}\s+|>\s*|[-*+]\s+)`)
	markdownStyle  = strings.NewReplacer("**", "", "__", "", "*", "", "`", "", "~~", "", "|", " ")
)

// speakable is text without what only makes sense on a screen.
func (s *sentenceSplitter) speakable(text string) string {
	spoken := ""
	for index, part := range strings.Split(text, "```") {
		if index > 0 {
			s.inCode = !s.inCode
		}
		if !s.inCode {
			spoken += part
		}
	}
	spoken = markdownPrefix.ReplaceAllString(spoken, "")
	spoken = markdownLink.ReplaceAllString(spoken, "$1")
	spoken = citationMark.ReplaceAllString(spoken, "")
	spoken = bareURL.ReplaceAllString(spoken, "")
	spoken = strings.Join(strings.Fields(markdownStyle.Replace(spoken)), " ")
	if len(speechWords(spoken)) == 0 {
		return ""
	}
	return spoken
}
