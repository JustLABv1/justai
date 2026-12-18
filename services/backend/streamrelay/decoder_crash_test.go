package streamrelay

import (
	"context"
	"errors"
	"io"
	"os"
	"path/filepath"
	"testing"
	"time"
)

// A decoder that dies after its first output must not look like a source that ended:
// the relay would reconnect every few seconds and repeat or drop audio unnoticed.
func TestDecodePCMReportsCrashedDecoder(t *testing.T) {
	dir := t.TempDir()
	script := "#!/bin/sh\nhead -c 4\nkill -SEGV $$\n"
	if err := os.WriteFile(filepath.Join(dir, "ffmpeg"), []byte(script), 0o755); err != nil {
		t.Fatal(err)
	}
	t.Setenv("PATH", dir+string(os.PathListSeparator)+os.Getenv("PATH"))
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	segments := 0
	err := decodePCM(ctx, "mpegts", func(feedCtx context.Context, w io.Writer) error {
		_, _ = w.Write([]byte("abcd"))
		<-feedCtx.Done() // a live source that is waiting for its next segment
		return feedCtx.Err()
	}, func([]byte) { segments++ }, 4)
	if !errors.Is(err, errDecoderCrashed) || segments != 1 {
		t.Fatalf("err = %v after %d segments, want errDecoderCrashed after 1", err, segments)
	}
}
