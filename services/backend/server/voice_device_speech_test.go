package server

import (
	"encoding/binary"
	"reflect"
	"strings"
	"testing"
)

func TestWakeWordHeard(t *testing.T) {
	for _, test := range []struct {
		phrase, transcript string
		want               bool
	}{
		{"Hey Jarvis", "Hey Jarvis.", true},
		{"Hey Jarvis", "Und dann, hey Jarvis", true},
		{"Hey Jarvis", "Hey Travis!", true},
		{"Hey Jarvis", "Jarvis", true},
		{"Alexa", "Alexa,", true},
		{"Alexa", "Alexer", true},
		{"Hey Jarvis", "", false},
		{"Hey Jarvis", "Hey, was machst du da?", false},
		{"Hey Jarvis", "Der Service war wirklich gut", false},
		{"Alexa", "Das ist alles sehr komisch gewesen", false},
		{"Alexa", "Ich habe Alexander gestern gesehen", false},
		{"Okay Nabu", "Okay, na gut dann", false},
		{"Hey Justy", "Hey Justi, mach das Licht an", true},
		{"Hey Justy", "Hey Justin", true},
		{"Hey Justy", "Justin, kommst du mal", false},
		{"Hey Justy", "Hi, Justi.", true},
		{"Hey Justy", "Hej Justine.", true},
		{"Hey Justy", "Hi Josti.", true},
		{"Hey Justy", "Hei Jesty.", true},
		{"Hey Justy", "Hej Jessie.", false},
		{"Hey Justy", "Hi, Basti", false},
		{"Hey Justy", "Hi, was machst du?", false},
		{"Hey Justy", "Justice", false},
		{"Okay Nabu", "Ok Nabu", true},
		{"", "irgendwas", true},
	} {
		if got := wakeWordHeard(test.phrase, test.transcript); got != test.want {
			t.Errorf("wakeWordHeard(%q, %q) = %v", test.phrase, test.transcript, got)
		}
	}
}

func TestSentenceSplitterSpeaksWhileTextArrives(t *testing.T) {
	text := "Morgen wird es in Berlin sonnig, z. B. am Mittag. Am 3. Oktober regnet es bei 3.5 Grad. **Nimm** einen [Schirm](https://example.org/x) mit [1]!\n```go\nfmt.Println(\"nicht. vorlesen!\")\n```\n- Viel Spaß"
	want := []string{
		"Morgen wird es in Berlin sonnig, z. B. am Mittag.",
		"Am 3. Oktober regnet es bei 3.5 Grad.",
		"Nimm einen Schirm mit!",
		"Viel Spaß",
	}
	for _, size := range []int{1, 3, 7, 1000} {
		splitter, got := sentenceSplitter{}, []string{}
		runes := []rune(text)
		for start := 0; start < len(runes); start += size {
			got = append(got, splitter.add(string(runes[start:min(start+size, len(runes))]))...)
		}
		if rest := splitter.flush(); rest != "" {
			got = append(got, rest)
		}
		if !reflect.DeepEqual(got, want) {
			t.Errorf("in pieces of %d: %q", size, got)
		}
	}
	long := sentenceSplitter{}
	if got := long.add(strings.Repeat("wort ", 100)); len(got) != 1 || len(got[0]) > maxSpokenSentence {
		t.Fatalf("a sentence without an end has to be cut: %d", len(got))
	}
}

func TestLevelSpeech(t *testing.T) {
	samples := func(level int16) []byte {
		pcm := make([]byte, 3200)
		for index := 0; index < len(pcm); index += 4 {
			binary.LittleEndian.PutUint16(pcm[index:], uint16(level))
			binary.LittleEndian.PutUint16(pcm[index+2:], uint16(-level))
		}
		return pcm
	}
	first := func(pcm []byte) int { return int(int16(binary.LittleEndian.Uint16(pcm))) }
	for level, want := range map[int16]int{20: 20, 600: 12000, 100: 2400, 20000: 20000} {
		if got := first(levelSpeech(samples(level))); got != want {
			t.Errorf("level %d became %d, want %d", level, got, want)
		}
	}
}

func TestNormalizeVoiceDeviceCode(t *testing.T) {
	code, err := newVoiceDeviceCode()
	if err != nil {
		t.Fatal(err)
	}
	if got := normalizeVoiceDeviceCode(" " + strings.ToLower(code[:4]) + " - " + code[4:]); got != code {
		t.Fatalf("%q became %q", code, got)
	}
}
