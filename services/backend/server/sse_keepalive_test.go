package server

import (
	"bytes"
	"strings"
	"sync"
	"testing"
	"time"
)

type lockedBuffer struct {
	mu  sync.Mutex
	buf bytes.Buffer
}

func (b *lockedBuffer) Write(p []byte) (int, error) {
	b.mu.Lock()
	defer b.mu.Unlock()
	return b.buf.Write(p)
}

func (b *lockedBuffer) String() string {
	b.mu.Lock()
	defer b.mu.Unlock()
	return b.buf.String()
}

func TestSSEKeepAliveWritesCommentsUntilStopped(t *testing.T) {
	var out lockedBuffer
	k := startSSEKeepAlive(&out, nil, 5*time.Millisecond)
	time.Sleep(30 * time.Millisecond)
	k.Stop()
	k.Stop() // idempotent
	written := out.String()
	if !strings.HasPrefix(written, ": keep-alive\n\n") {
		t.Fatalf("no keep-alive comment written: %q", written)
	}
	time.Sleep(20 * time.Millisecond)
	if out.String() != written {
		t.Fatal("keep-alive wrote after Stop")
	}
}
