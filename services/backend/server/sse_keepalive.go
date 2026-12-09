package server

import (
	"io"
	"net/http"
	"sync"
	"time"
)

// sseKeepAliveInterval stays well below the common proxy idle read timeout
// (ingress-nginx and nginx default to 60 seconds).
const sseKeepAliveInterval = 15 * time.Second

// sseKeepAlive writes an SSE comment while a stream is otherwise silent. A model can
// take minutes to read a long prompt (a sitting's full transcript) before its first
// token; without traffic a proxy drops the connection and the browser reports a
// network error ("Load failed" in Safari). Every write to the stream must hold mu.
type sseKeepAlive struct {
	mu   sync.Mutex
	stop chan struct{}
	done chan struct{}
	once sync.Once
}

func startSSEKeepAlive(w io.Writer, flusher http.Flusher, interval time.Duration) *sseKeepAlive {
	k := &sseKeepAlive{stop: make(chan struct{}), done: make(chan struct{})}
	go func() {
		defer close(k.done)
		ticker := time.NewTicker(interval)
		defer ticker.Stop()
		for {
			select {
			case <-k.stop:
				return
			case <-ticker.C:
				k.mu.Lock()
				_, err := io.WriteString(w, ": keep-alive\n\n")
				if err == nil && flusher != nil {
					flusher.Flush()
				}
				k.mu.Unlock()
				if err != nil {
					return
				}
			}
		}
	}()
	return k
}

// Stop ends the heartbeat and waits for it, so nothing writes after the handler returns.
func (k *sseKeepAlive) Stop() {
	k.once.Do(func() { close(k.stop) })
	<-k.done
}
