package voiceid

import (
	"encoding/binary"
	"math"
	"testing"
	"time"
)

// buzz is a voice of a kind: a pitch with overtones, coloured by one formant,
// rising and falling like syllables.
func buzz(pitch, formant, seconds float64) []byte {
	pcm := make([]byte, int(seconds*Rate)*2)
	for index := range len(pcm) / 2 {
		at, value := float64(index)/Rate, 0.0
		for overtone := 1.0; overtone*pitch < 4000; overtone++ {
			value += math.Sin(2*math.Pi*overtone*pitch*at) / (1 + math.Pow((overtone*pitch-formant)/300, 2))
		}
		value *= 2000 * (1.1 + math.Sin(2*math.Pi*3*at))
		binary.LittleEndian.PutUint16(pcm[index*2:], uint16(int16(value)))
	}
	return pcm
}

func TestPrintMatchesTheOriginalNetwork(t *testing.T) {
	print, speech := Print(buzz(140, 700, 3))
	if len(print) != Size || speech != 3*time.Second {
		t.Fatalf("%d numbers from %v", len(print), speech)
	}
	// Made with PyTorch and librosa from the same samples.
	want := map[int]float32{246: 0.3975, 42: 0.2074, 169: 0.2010, 221: 0.1889, 150: 0.1875, 122: 0.1786, 43: 0.1693, 168: 0.1634}
	for index, value := range want {
		if math.Abs(float64(print[index]-value)) > 0.002 {
			t.Errorf("number %d is %v, not %v", index, print[index], value)
		}
	}
}

func TestPrintTellsVoicesApart(t *testing.T) {
	low, _ := Print(buzz(110, 600, 3))
	again, _ := Print(buzz(112, 610, 2))
	high, _ := Print(buzz(230, 1500, 3))
	if same, other := Similarity(low, again), Similarity(low, high); same < 0.9 || other > same-0.1 {
		t.Fatalf("the same voice %.2f, another %.2f", same, other)
	}
}

func TestPrintNeedsSpeech(t *testing.T) {
	for name, pcm := range map[string][]byte{"nothing": nil, "silence": make([]byte, Rate*4), "a word": buzz(140, 700, 0.6)} {
		if print, _ := Print(pcm); print != nil {
			t.Errorf("a voiceprint from %s", name)
		}
	}
}
