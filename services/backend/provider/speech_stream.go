package provider

import (
	"bufio"
	"bytes"
	"context"
	"encoding/binary"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
)

// SpeechPCMRate is the sample rate of StreamSpeechPCM's output.
const SpeechPCMRate = 24000

// StreamSpeechPCM speaks text and hands over the audio while it is still being
// made: 16-bit little-endian mono at SpeechPCMRate. OpenAI returns that for
// response_format "pcm". Compatible servers that answer with a WAV file instead
// are read as well and brought to the same rate.
func StreamSpeechPCM(ctx context.Context, endpoint Endpoint, text, voice string, onAudio func([]byte) error) error {
	speech := NewSpeech(endpoint, voice)
	defer speech.Close()
	return speech.Say(ctx, text, onAudio)
}

func streamSpeechHTTP(ctx context.Context, endpoint Endpoint, text, voice string, onAudio func([]byte) error) error {
	if endpoint.ProviderType != "openai" && endpoint.ProviderType != "openai-compatible" {
		return fmt.Errorf("provider %s does not expose compatible text to speech", endpoint.ProviderType)
	}
	body, err := json.Marshal(map[string]any{
		"model":           firstNonEmpty(endpoint.SpeechModel, defaultSpeechModel(endpoint)),
		"voice":           firstNonEmpty(voice, "alloy"),
		"input":           text,
		"response_format": "pcm",
	})
	if err != nil {
		return err
	}
	request, err := http.NewRequestWithContext(ctx, http.MethodPost, joinURL(endpoint, "/audio/speech"), bytes.NewReader(body))
	if err != nil {
		return err
	}
	request.Header.Set("Content-Type", "application/json")
	if endpoint.Credential != "" {
		request.Header.Set("Authorization", "Bearer "+endpoint.Credential)
	}
	response, err := doRequest(request, endpoint.TimeoutSeconds, endpoint.AllowPrivate)
	if err != nil {
		return err
	}
	defer response.Body.Close()
	if response.StatusCode >= 300 {
		return responseError(response)
	}
	return readSpeechPCM(response.Body, onAudio)
}

func readSpeechPCM(source io.Reader, onAudio func([]byte) error) error {
	reader := bufio.NewReaderSize(source, 32*1024)
	// Peek returns what there is when the audio is shorter than the header.
	head, _ := reader.Peek(4)
	switch {
	case bytes.HasPrefix(head, []byte("ID3")), len(head) >= 2 && head[0] == 0xff && head[1]&0xe0 == 0xe0 && head[1] != 0xff:
		return fmt.Errorf("the speech endpoint returned MP3 although raw audio was requested")
	case bytes.HasPrefix(head, []byte("OggS")), bytes.HasPrefix(head, []byte("fLaC")):
		return fmt.Errorf("the speech endpoint returned compressed audio although raw audio was requested")
	case !bytes.Equal(head, []byte("RIFF")):
		return forwardPCM(reader, SpeechPCMRate, onAudio)
	}
	header := make([]byte, 12)
	if _, err := io.ReadFull(reader, header); err != nil || string(header[8:]) != "WAVE" {
		return fmt.Errorf("the speech endpoint returned an invalid WAV file")
	}
	rate := 0
	for {
		chunk := make([]byte, 8)
		if _, err := io.ReadFull(reader, chunk); err != nil {
			return fmt.Errorf("the speech endpoint returned an invalid WAV file")
		}
		size := int64(binary.LittleEndian.Uint32(chunk[4:]))
		switch string(chunk[:4]) {
		case "fmt ":
			if size < 16 || size > 1024 {
				return fmt.Errorf("the speech endpoint returned an invalid WAV file")
			}
			format := make([]byte, size)
			if _, err := io.ReadFull(reader, format); err != nil {
				return fmt.Errorf("the speech endpoint returned an invalid WAV file")
			}
			channels, bits := binary.LittleEndian.Uint16(format[2:]), binary.LittleEndian.Uint16(format[14:])
			rate = int(binary.LittleEndian.Uint32(format[4:]))
			if channels != 1 || bits != 16 || rate < 8000 || rate > 96000 {
				return fmt.Errorf("the speech endpoint returned an unsupported WAV format (%d channels, %d bits, %d Hz)", channels, bits, rate)
			}
		case "data":
			if rate == 0 {
				return fmt.Errorf("the speech endpoint returned an invalid WAV file")
			}
			// A streamed WAV states no usable length: 0 or the largest number.
			if size == 0 || size >= 0x7fffffff {
				return forwardPCM(reader, rate, onAudio)
			}
			return forwardPCM(io.LimitReader(reader, size), rate, onAudio)
		default:
			// Chunks are padded to an even length.
			if _, err := io.CopyN(io.Discard, reader, size+size%2); err != nil {
				return fmt.Errorf("the speech endpoint returned an invalid WAV file")
			}
		}
	}
}

// forwardPCM hands audio over in pieces of a fifth of a second. Pieces are
// always whole samples, however the network splits them.
func forwardPCM(reader io.Reader, rate int, onAudio func([]byte) error) error {
	piece := make([]byte, rate/5*2)
	for {
		count, err := io.ReadFull(reader, piece)
		if count -= count % 2; count > 0 {
			audio := append([]byte(nil), piece[:count]...)
			if sendErr := onAudio(ResamplePCM16(audio, rate, SpeechPCMRate)); sendErr != nil {
				return sendErr
			}
		}
		if err == io.EOF || err == io.ErrUnexpectedEOF {
			return nil
		}
		if err != nil {
			return err
		}
	}
}
