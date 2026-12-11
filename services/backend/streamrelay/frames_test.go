package streamrelay

import (
	"bytes"
	"context"
	"fmt"
	"image/jpeg"
	"io"
	"net/http"
	"net/http/httptest"
	"os/exec"
	"strings"
	"sync"
	"testing"
	"time"
)

func TestReadJPEGsSplitsConcatenatedImages(t *testing.T) {
	first := []byte{0xFF, 0xD8, 1, 0xFF, 0x00, 2, 0xFF, 0xD9}
	second := []byte{0xFF, 0xD8, 3, 0xFF, 0xD9}
	var got [][]byte
	var indices []uint64
	err := readJPEGs(bytes.NewReader(append(append([]byte{9, 9}, first...), second...)), func(i uint64, image []byte) {
		indices = append(indices, i)
		got = append(got, append([]byte(nil), image...))
	})
	if err == nil {
		t.Fatal("expected EOF at the end of the stream")
	}
	if len(got) != 2 || !bytes.Equal(got[0], first) || !bytes.Equal(got[1], second) || indices[0] != 0 || indices[1] != 1 {
		t.Fatalf("unexpected images %x (indices %v)", got, indices)
	}
}

func TestFrameEndpointServesStoredImagesOnly(t *testing.T) {
	r := testRelay(t)
	s := r.sources["radio"]
	image := []byte{0xFF, 0xD8, 1, 2, 3, 0xFF, 0xD9}
	s.putFrame(1, image)
	s.putFrame(1, []byte("not a jpeg")) // ignored
	s.putFrame(99, image)               // too far ahead of the audio
	for _, tc := range []struct {
		path   string
		status int
	}{
		{"/v1/sources/radio/frames/1?epoch=test-epoch", 200},
		{"/v1/sources/radio/frames/2?epoch=test-epoch", 404},
		{"/v1/sources/radio/frames/99?epoch=test-epoch", 404},
		{"/v1/sources/radio/frames/1?epoch=old", 404},
		{"/v1/sources/radio/frames/x?epoch=test-epoch", 404},
	} {
		req := httptest.NewRequest("GET", tc.path, nil)
		req.Header.Set("Authorization", "Bearer "+testToken)
		w := httptest.NewRecorder()
		r.ServeHTTP(w, req)
		if w.Code != tc.status {
			t.Errorf("%s: %d", tc.path, w.Code)
		}
		if tc.status == 200 && (!bytes.Equal(w.Body.Bytes(), image) || w.Header().Get("Content-Type") != "image/jpeg" || w.Header().Get("Content-Length") == "") {
			t.Errorf("%s: unexpected frame response", tc.path)
		}
	}
	if !s.manifest.Frames {
		t.Fatal("manifest must announce frames once one is stored")
	}
	// Frames leave the ring together with their segment.
	for range RetainedSegments + 1 {
		s.append(make([]byte, SegmentBytes))
	}
	if _, ok := s.frames[1]; ok {
		t.Fatal("frame of an evicted segment is still stored")
	}
}

// encodeTSSegments renders a test picture with a tone as consecutive transport
// stream segments with continuous timestamps, like a TV HLS channel.
func encodeTSSegments(t *testing.T, count, seconds int) [][]byte {
	t.Helper()
	allowLoopbackHLS(t)
	if _, err := exec.LookPath("ffmpeg"); err != nil {
		t.Skip("ffmpeg not installed")
	}
	segments := make([][]byte, count)
	for i := range segments {
		cmd := exec.Command("ffmpeg", "-hide_banner", "-loglevel", "error",
			"-f", "lavfi", "-i", fmt.Sprintf("testsrc2=size=640x360:rate=25:duration=%d", seconds),
			"-f", "lavfi", "-i", fmt.Sprintf("sine=frequency=%d:duration=%d", 300+100*i, seconds),
			"-c:v", "libx264", "-preset", "ultrafast", "-g", "25", "-c:a", "aac",
			"-output_ts_offset", fmt.Sprint(i*seconds), "-f", "mpegts", "pipe:1")
		out, err := cmd.Output()
		if err != nil {
			t.Skipf("ffmpeg cannot encode a test video: %v", err)
		}
		segments[i] = out
	}
	return segments
}

func TestHLSVideoSourceYieldsOneFramePerSegment(t *testing.T) {
	segments := encodeTSSegments(t, 3, 5)
	var mux http.ServeMux
	mux.HandleFunc("/chunks.m3u8", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/vnd.apple.mpegurl")
		var b strings.Builder
		b.WriteString("#EXTM3U\n#EXT-X-TARGETDURATION:5\n#EXT-X-MEDIA-SEQUENCE:1\n")
		for i := range segments {
			fmt.Fprintf(&b, "#EXTINF:5.0,\nseg%d.ts\n", i)
		}
		b.WriteString("#EXT-X-ENDLIST\n")
		fmt.Fprint(w, b.String())
	})
	for i, seg := range segments {
		mux.HandleFunc(fmt.Sprintf("/seg%d.ts", i), func(w http.ResponseWriter, r *http.Request) {
			w.Header().Set("Content-Type", "video/mp2t")
			_, _ = w.Write(seg)
		})
	}
	upstream := httptest.NewTLSServer(&mux)
	defer upstream.Close()
	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()

	var mu sync.Mutex
	audio := 0
	frames := map[uint64][]byte{}
	_ = captureWithClient(ctx, upstream.URL+"/chunks.m3u8", func([]byte) { audio++ }, func(i uint64, image []byte) {
		mu.Lock()
		frames[i] = image
		mu.Unlock()
	}, upstream.Client(), SegmentBytes)

	mu.Lock()
	defer mu.Unlock()
	if audio != 3 {
		t.Fatalf("decoded %d audio segments, want 3", audio)
	}
	if len(frames) < 3 {
		t.Fatalf("got %d frames, want one per segment", len(frames))
	}
	for i := range uint64(3) {
		image, ok := frames[i]
		if !ok || !IsJPEG(image) {
			t.Fatalf("frame %d missing or not a JPEG", i)
		}
		config, err := jpeg.DecodeConfig(bytes.NewReader(image))
		if err != nil || config.Height != 360 {
			t.Fatalf("frame %d: %v %+v", i, err, config)
		}
	}
}

func TestAudioOnlyHLSWithFramesStillDecodes(t *testing.T) {
	segments := encodeADTSSegments(t, 2)
	var mux http.ServeMux
	mux.HandleFunc("/chunks.m3u8", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/vnd.apple.mpegurl")
		fmt.Fprint(w, "#EXTM3U\n#EXT-X-TARGETDURATION:4\n#EXT-X-MEDIA-SEQUENCE:1\n#EXTINF:4.0,\nseg0.aac\n#EXTINF:4.0,\nseg1.aac\n#EXT-X-ENDLIST\n")
	})
	for i, seg := range segments {
		mux.HandleFunc(fmt.Sprintf("/seg%d.aac", i), func(w http.ResponseWriter, r *http.Request) { _, _ = w.Write(seg) })
	}
	upstream := httptest.NewTLSServer(&mux)
	defer upstream.Close()
	ctx, cancel := context.WithTimeout(context.Background(), 20*time.Second)
	defer cancel()
	audio, frames := 0, 0
	_ = captureWithClient(ctx, upstream.URL+"/chunks.m3u8", func([]byte) { audio++ }, func(uint64, []byte) { frames++ }, upstream.Client(), SegmentBytes)
	if audio == 0 || frames != 0 {
		t.Fatalf("audio-only source: %d audio segments, %d frames", audio, frames)
	}
}

func TestClientDeliversFramesBeforeTheirAudio(t *testing.T) {
	relay := testRelay(t)
	s := relay.sources["radio"]
	image := []byte{0xFF, 0xD8, 7, 0xFF, 0xD9}
	s.putFrame(1, image)
	srv := httptest.NewTLSServer(relay)
	defer srv.Close()
	configureClient(t, srv.URL)
	c, err := ForSource(srv.URL + "/v1/sources/radio")
	if err != nil {
		t.Fatal(err)
	}
	c.http = srv.Client()
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()
	var mu sync.Mutex
	var positions []int64
	reader := c.OpenWithFrames(ctx, func(position int64, jpeg []byte) {
		mu.Lock()
		defer mu.Unlock()
		if !bytes.Equal(jpeg, image) {
			t.Error("frame changed")
		}
		positions = append(positions, position)
	})
	defer reader.Close()
	if _, err := io.ReadFull(reader, make([]byte, SegmentBytes)); err != nil {
		t.Fatal(err)
	}
	mu.Lock()
	defer mu.Unlock()
	if len(positions) != 1 || positions[0] != 0 {
		t.Fatalf("frame positions %v, want [0]", positions)
	}
}

func TestIdleStopForgetsImagesOfTheOldCapture(t *testing.T) {
	r := testRelay(t)
	s := r.sources["radio"]
	s.putFrame(1, []byte{0xFF, 0xD8, 1, 0xFF, 0xD9})
	s.idleStopped(r.log, time.Now(), 0)
	s.RLock()
	defer s.RUnlock()
	if len(s.frames) != 0 || s.manifest.Frames {
		t.Fatalf("the next capture would serve an old image: %d images, frames=%v", len(s.frames), s.manifest.Frames)
	}
}
