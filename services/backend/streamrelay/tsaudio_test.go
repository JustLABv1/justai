package streamrelay

import (
	"context"
	"fmt"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"
)

func TestTSAudioSpanFollowsTheTimeline(t *testing.T) {
	segments := encodeTSSegments(t, 3, 4)
	var prevLast int64
	for i, seg := range segments {
		first, last, ok := tsAudioSpan(seg)
		if !ok {
			t.Fatalf("segment %d: no audio timestamps", i)
		}
		if span := float64(last-first) / 90000; span < 3.5 || span > 4.5 {
			t.Fatalf("segment %d spans %.2fs", i, span)
		}
		if i > 0 && ptsAfter(prevLast, first) <= 0 {
			t.Fatalf("segment %d starts before the previous one ends", i)
		}
		prevLast = last
	}
	if _, _, ok := tsAudioSpan([]byte("not a transport stream")); ok {
		t.Fatal("timestamps read from garbage")
	}
}

func TestAudioTimelineRepeats(t *testing.T) {
	var tl audioTimeline
	if tl.repeats(0, 100) {
		t.Fatal("nothing fed yet")
	}
	tl.fed(6 * 90000)
	cases := []struct {
		name        string
		first, last int64
		want        bool
	}{
		{"next segment", 6*90000 + 1920, 12 * 90000, false},
		{"same segment again", 0, 6 * 90000, true},
		{"older segment", -6 * 90000, 0, true},
		{"partly new", 3 * 90000, 9 * 90000, false},
		{"restarted far back", -10 * 60 * 90000, -10*60*90000 + 6*90000, false},
	}
	for _, c := range cases {
		if got := tl.repeats(c.first, c.last); got != c.want {
			t.Errorf("%s: repeats=%v", c.name, got)
		}
	}
	// Across the 33-bit wrap.
	tl = audioTimeline{}
	tl.fed(ptsWrap - 90000)
	if tl.repeats(1920, 6*90000) {
		t.Error("segment after the wrap taken for a repeat")
	}
	if !tl.repeats(ptsWrap-6*90000, ptsWrap-90000) {
		t.Error("repeat before the wrap missed")
	}
}

// A segment that comes round again under a new sequence number and URI, as a
// CDN edge lagging behind may list it, must not be decoded twice.
func TestHLSSkipsRepeatedTransportStreamAudio(t *testing.T) {
	segments := encodeTSSegments(t, 3, 4)
	order := []int{0, 1, 1, 2}
	var mux http.ServeMux
	mux.HandleFunc("/live.m3u8", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/vnd.apple.mpegurl")
		var b strings.Builder
		b.WriteString("#EXTM3U\n#EXT-X-TARGETDURATION:4\n#EXT-X-MEDIA-SEQUENCE:40\n")
		for i := range order {
			fmt.Fprintf(&b, "#EXTINF:4.0,\nseg%d.ts\n", i)
		}
		b.WriteString("#EXT-X-ENDLIST\n")
		fmt.Fprint(w, b.String())
	})
	for i, seg := range order {
		mux.HandleFunc(fmt.Sprintf("/seg%d.ts", i), func(w http.ResponseWriter, r *http.Request) {
			w.Header().Set("Content-Type", "video/mp2t")
			_, _ = w.Write(segments[seg])
		})
	}
	upstream := httptest.NewTLSServer(&mux)
	defer upstream.Close()
	ctx, cancel := context.WithTimeout(context.Background(), 20*time.Second)
	defer cancel()
	count := 0
	_ = captureWithClient(ctx, upstream.URL+"/live.m3u8", func([]byte) { count++ }, nil, upstream.Client(), SegmentBytes)
	// 12 s of distinct audio make two 5 s segments; decoding the repeat as well
	// would make three.
	if count != 2 {
		t.Fatalf("decoded %d complete segments, want 2", count)
	}
}
