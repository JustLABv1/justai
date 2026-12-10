package streamrelay

import (
	"bufio"
	"bytes"
	"context"
	"errors"
	"io"
	"os/exec"
	"strconv"
)

// Still images from video sources. Parliament TV keeps the speaker's name on the
// lectern in view, so JustAI can name the voices of a live capture the way it does
// for uploaded videos. One JPEG per audio segment is taken at the segment's start and
// served next to it; the audio path never waits for it.

const (
	// MaxFrameBytes bounds one served JPEG.
	MaxFrameBytes = 512 << 10
	// frameQueue is how many transport stream segments may wait for the frame
	// decoder before newer ones are dropped.
	frameQueue = 4
)

// frameExtractor decodes the video of an MPEG transport stream into one JPEG every
// interval seconds. It runs in its own FFmpeg process beside the audio decoder:
// a stream without video, a decoder error or a slow decoder only costs images.
type frameExtractor struct {
	in   chan []byte
	done chan struct{}
}

func frameFFmpegArgs(interval int) []string {
	return []string{"-hide_banner", "-loglevel", "error", "-nostdin", "-protocol_whitelist", "pipe", "-threads", "1",
		"-fflags", "+discardcorrupt", "-f", "mpegts", "-i", "pipe:0",
		"-map", "0:v:0", "-an", "-sn", "-dn", "-threads", "1", "-filter_threads", "1",
		"-vf", "fps=1/" + strconv.Itoa(interval) + ",scale=-2:'min(720,ih)'",
		"-c:v", "mjpeg", "-q:v", "4", "-f", "image2pipe", "pipe:1"}
}

// startFrames starts the frame decoder. emit receives the frame index counted from
// the start of the stream, so frame i shows the moment i*interval seconds in.
func startFrames(ctx context.Context, interval int, emit func(index uint64, jpeg []byte)) *frameExtractor {
	f := &frameExtractor{in: make(chan []byte, frameQueue), done: make(chan struct{})}
	go func() {
		defer close(f.done)
		// Keep draining after a failure so write never blocks.
		defer func() {
			for range f.in {
			}
		}()
		cmd := exec.CommandContext(ctx, "ffmpeg", frameFFmpegArgs(interval)...)
		input, err := cmd.StdinPipe()
		if err != nil {
			return
		}
		output, err := cmd.StdoutPipe()
		if err != nil {
			return
		}
		if err = cmd.Start(); err != nil {
			return
		}
		go func() {
			defer input.Close()
			for data := range f.in {
				if _, err := input.Write(data); err != nil {
					for range f.in {
					}
					return
				}
			}
		}()
		_ = readJPEGs(output, func(index uint64, jpeg []byte) { emit(index, jpeg) })
		_ = output.Close()
		_ = cmd.Wait()
	}()
	return f
}

// write hands one transport stream segment to the decoder, dropping it when the
// decoder is behind.
func (f *frameExtractor) write(data []byte) {
	if f == nil {
		return
	}
	select {
	case f.in <- data:
	default:
	}
}

// close ends the input and waits for the decoder to finish.
func (f *frameExtractor) close() {
	if f == nil {
		return
	}
	close(f.in)
	<-f.done
}

var errFrameTooLarge = errors.New("frame exceeds size limit")

// readJPEGs splits FFmpeg's image2pipe MJPEG output into single JPEG images. The
// encoder writes no embedded thumbnails and stuffs 0xFF in entropy-coded data, so
// the first end-of-image marker after a start-of-image marker ends the image.
func readJPEGs(r io.Reader, emit func(index uint64, jpeg []byte)) error {
	reader := bufio.NewReaderSize(r, 64<<10)
	var index uint64
	for {
		// Find the start of image.
		var prev byte
		started := false
		for !started {
			b, err := reader.ReadByte()
			if err != nil {
				return err
			}
			started = prev == 0xFF && b == 0xD8
			prev = b
		}
		image := bytes.NewBuffer(make([]byte, 0, 64<<10))
		image.Write([]byte{0xFF, 0xD8})
		prev = 0
		for {
			b, err := reader.ReadByte()
			if err != nil {
				return err
			}
			image.WriteByte(b)
			if image.Len() > MaxFrameBytes {
				return errFrameTooLarge
			}
			if prev == 0xFF && b == 0xD9 {
				break
			}
			prev = b
		}
		emit(index, image.Bytes())
		index++
	}
}

// IsJPEG reports whether data looks like one complete JPEG image.
func IsJPEG(data []byte) bool {
	return len(data) > 4 && len(data) <= MaxFrameBytes && data[0] == 0xFF && data[1] == 0xD8 && data[len(data)-2] == 0xFF && data[len(data)-1] == 0xD9
}
