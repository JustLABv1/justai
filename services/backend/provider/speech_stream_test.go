package provider

import (
	"bytes"
	"strings"
	"testing"
	"testing/iotest"
)

func TestReadSpeechPCM(t *testing.T) {
	audio := bytes.Repeat([]byte{1, 2, 3, 4}, 12000)
	collect := func(input []byte) ([]byte, error) {
		var got []byte
		// One byte at a time: samples must not be torn apart by the network.
		err := readSpeechPCM(iotest.OneByteReader(bytes.NewReader(input)), func(pcm []byte) error {
			if len(pcm)%2 != 0 {
				t.Fatalf("half a sample in %d bytes", len(pcm))
			}
			got = append(got, pcm...)
			return nil
		})
		return got, err
	}
	if got, err := collect(audio); err != nil || !bytes.Equal(got, audio) {
		t.Fatalf("raw audio: %d bytes, %v", len(got), err)
	}
	if got, err := collect(wavPCM16(audio, SpeechPCMRate, 1)); err != nil || !bytes.Equal(got, audio) {
		t.Fatalf("WAV: %d bytes, %v", len(got), err)
	}
	if got, err := collect(wavPCM16(audio, 12000, 1)); err != nil || len(got) != 2*len(audio) {
		t.Fatalf("WAV at half the rate: %d bytes, %v", len(got), err)
	}
	if _, err := collect(wavPCM16(audio, SpeechPCMRate, 2)); err == nil || !strings.Contains(err.Error(), "unsupported") {
		t.Fatalf("stereo: %v", err)
	}
	if _, err := collect([]byte("ID3\x04 and so on")); err == nil {
		t.Fatal("MP3 would be played as noise")
	}
	if got, err := collect(nil); err != nil || len(got) != 0 {
		t.Fatalf("nothing: %d bytes, %v", len(got), err)
	}
}
