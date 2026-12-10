package server

import (
	"bytes"
	"image"
	"image/color"
	"image/jpeg"
	"testing"
)

func TestFramePlacerPutsImagesOnTheSessionTimeline(t *testing.T) {
	frames := make(chan liveFrame, 8)
	placer := framePlacer{frames: frames}
	type stored struct {
		offset int64
		tag    byte
	}
	var got []stored
	store := func(offset int64, jpeg []byte) { got = append(got, stored{offset, jpeg[0]}) }

	frames <- liveFrame{pcmPosition: 0, jpeg: []byte{1}}
	frames <- liveFrame{pcmPosition: 160_000, jpeg: []byte{2}} // 5 s in
	frames <- liveFrame{pcmPosition: 320_000, jpeg: []byte{3}} // 10 s in
	// First 64 KiB chunk starts at session offset 60 s.
	placer.place(0, 65_536, 60_000, true, store)
	if len(got) != 1 || got[0] != (stored{60_000, 1}) {
		t.Fatalf("first chunk placed %v", got)
	}
	// The chunk holding byte 160000 was read while the session was paused.
	placer.place(131_072, 196_608, 0, false, store)
	// The next counted chunk continues the timeline at 62.048 s; image 2 is stale.
	placer.place(196_608, 340_000, 62_048, true, store)
	if len(got) != 2 || got[1] != (stored{62_048 + (320_000-196_608)/32, 3}) {
		t.Fatalf("placed %v", got)
	}
}

func TestLiveCaptionViewCropsAndEnlarges(t *testing.T) {
	img := image.NewRGBA(image.Rect(0, 0, 640, 360))
	for y := 180; y < 360; y++ {
		for x := range 640 {
			img.Set(x, y, color.White)
		}
	}
	var source bytes.Buffer
	if err := jpeg.Encode(&source, img, nil); err != nil {
		t.Fatal(err)
	}
	for view, want := range map[string]image.Point{"": {640, 180}, "sharp": {1280, 360}, "full": {640, 360}} {
		out, err := liveCaptionView(source.Bytes(), view)
		if err != nil {
			t.Fatal(err)
		}
		config, err := jpeg.DecodeConfig(bytes.NewReader(out))
		if err != nil || config.Width != want.X || config.Height != want.Y {
			t.Fatalf("view %q: %dx%d, want %v (%v)", view, config.Width, config.Height, want, err)
		}
	}
	if _, err := liveCaptionView([]byte("nope"), ""); err == nil {
		t.Fatal("expected an error for a broken image")
	}
}
