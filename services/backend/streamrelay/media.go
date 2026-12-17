package streamrelay

import (
	"context"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"os/exec"
	"path"
	"strconv"
	"strings"
	"time"
)

// Recorded media, such as the single speeches of the Bundestag Mediathek, are
// fetched on request: the relay downloads one MP3 below an operator-configured
// URL prefix and answers with the start of it as a finished WAV file, so JustAI
// behind a firewall can analyse speeches it cannot download itself.
const (
	DefaultMediaSeconds = 600
	MaxMediaSeconds     = 900
	maxMediaPrefixes    = 4
	// Two at a time: each holds a download and an FFmpeg process.
	mediaConcurrency = 2
	// A Mediathek speech is a few MB; a whole sitting stays well below this.
	maxMediaUpstreamBytes = 512 << 20
	mediaTimeout          = 4 * time.Minute
)

var errMediaNotOffered = errors.New("media URL is not below a configured prefix")

// mediaPrefix validates one configured prefix: an HTTPS URL on port 443 without
// credentials, query or fragment, whose path ends in "/".
func mediaPrefix(id, raw string) (*url.URL, error) {
	u, err := url.Parse(strings.TrimSpace(raw))
	if !sourceID.MatchString(id) || err != nil || u.Scheme != "https" || u.Hostname() == "" || u.User != nil || u.RawQuery != "" || u.Fragment != "" || (u.Port() != "" && u.Port() != "443") || !strings.HasSuffix(u.Path, "/") {
		return nil, fmt.Errorf("media %q requires an HTTPS URL prefix on port 443 ending in / without credentials or query", id)
	}
	return u, nil
}

// matchMedia accepts raw only below one of the prefixes, with nothing that could
// leave it: no credentials, query, fragment, other port or dot segments.
func matchMedia(prefixes []*url.URL, raw string) (*url.URL, error) {
	u, err := url.Parse(raw)
	if err != nil || u.Scheme != "https" || u.User != nil || u.RawQuery != "" || u.Fragment != "" || u.Opaque != "" || (u.Port() != "" && u.Port() != "443") {
		return nil, errMediaNotOffered
	}
	if path.Clean(u.Path) != u.Path || strings.Contains(u.Path, "//") || u.RawPath != "" {
		return nil, errMediaNotOffered
	}
	for _, p := range prefixes {
		if strings.EqualFold(u.Hostname(), p.Hostname()) && strings.HasPrefix(u.Path, p.Path) && len(u.Path) > len(p.Path) {
			return u, nil
		}
	}
	return nil, errMediaNotOffered
}

func (r *Relay) serveMedia(w *recorder, req *http.Request) {
	w.endpoint = "media"
	query := req.URL.Query()
	seconds := DefaultMediaSeconds
	if raw := query.Get("seconds"); raw != "" {
		n, err := strconv.Atoi(raw)
		if err != nil || n < 1 || n > MaxMediaSeconds {
			http.Error(w, "seconds must be between 1 and "+strconv.Itoa(MaxMediaSeconds), 400)
			return
		}
		seconds = n
	}
	target, err := matchMedia(r.media, query.Get("url"))
	if err != nil {
		// 404 tells the backend this relay does not offer the media, so it can
		// try another relay. Never echo the URL.
		w.quiet = true
		http.Error(w, "media not offered", 404)
		return
	}
	select {
	case r.mediaSlots <- struct{}{}:
		defer func() { <-r.mediaSlots }()
	default:
		w.Header().Set("Retry-After", "30")
		http.Error(w, "busy", 503)
		return
	}
	// Downloading, decoding and sending a ten-minute excerpt takes longer than
	// the server's write timeout for live segments.
	_ = http.NewResponseController(w.ResponseWriter).SetWriteDeadline(time.Now().Add(mediaTimeout + time.Minute))
	ctx, cancel := context.WithTimeout(req.Context(), mediaTimeout)
	defer cancel()
	pcm, err := fetchExcerpt(ctx, target.String(), seconds)
	if err != nil {
		r.metrics.add("relay_media_failures_total", 1)
		r.log.Warn("media excerpt failed", "error", err.Error())
		http.Error(w, "media unavailable", 502)
		return
	}
	body := wavFile(pcm)
	w.Header().Set("Content-Type", "audio/wav")
	w.Header().Set("Content-Length", strconv.Itoa(len(body)))
	_, _ = w.Write(body)
}

// fetchExcerpt downloads one MP3 and decodes its first seconds to 16 kHz mono PCM.
func fetchExcerpt(ctx context.Context, raw string, seconds int) ([]byte, error) {
	tr := &http.Transport{DialContext: guardedDial, TLSHandshakeTimeout: 10 * time.Second, ResponseHeaderTimeout: 15 * time.Second, MaxResponseHeaderBytes: 32 * 1024}
	defer tr.CloseIdleConnections()
	client := &http.Client{Transport: tr, CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}
	return fetchExcerptWithClient(ctx, client, raw, seconds)
}

func fetchExcerptWithClient(ctx context.Context, client *http.Client, raw string, seconds int) ([]byte, error) {
	req, err := http.NewRequestWithContext(ctx, "GET", raw, nil)
	if err != nil {
		return nil, err
	}
	resp, err := client.Do(req)
	if err != nil {
		return nil, fmt.Errorf("upstream request failed")
	}
	defer resp.Body.Close()
	contentType := strings.ToLower(strings.TrimSpace(strings.Split(resp.Header.Get("Content-Type"), ";")[0]))
	if resp.StatusCode != 200 || contentType != "audio/mpeg" {
		return nil, fmt.Errorf("upstream answered HTTP %d with %q; an MP3 file is required", resp.StatusCode, contentType)
	}
	return decodeExcerpt(ctx, io.LimitReader(resp.Body, maxMediaUpstreamBytes), seconds)
}

// decodeExcerpt feeds MP3 bytes into FFmpeg and keeps at most seconds of audio.
// As for live sources, FFmpeg only reads the pipe and cannot open anything else.
func decodeExcerpt(ctx context.Context, input io.Reader, seconds int) ([]byte, error) {
	ctx, cancel := context.WithCancel(ctx)
	defer cancel()
	cmd := exec.CommandContext(ctx, "ffmpeg", "-hide_banner", "-loglevel", "error", "-nostdin", "-protocol_whitelist", "pipe", "-threads", "1", "-f", "mp3", "-i", "pipe:0", "-map", "0:a:0", "-t", strconv.Itoa(seconds), "-vn", "-ac", "1", "-ar", "16000", "-f", "s16le", "pipe:1")
	stdin, err := cmd.StdinPipe()
	if err != nil {
		return nil, err
	}
	stdout, err := cmd.StdoutPipe()
	if err != nil {
		return nil, err
	}
	if err = cmd.Start(); err != nil {
		return nil, fmt.Errorf("ffmpeg could not start")
	}
	feedErr := make(chan error, 1)
	go func() {
		// FFmpeg stops reading once it has the excerpt; the broken pipe is expected.
		_, err := io.Copy(stdin, input)
		_ = stdin.Close()
		feedErr <- err
	}()
	limit := int64(seconds) * 32000
	pcm, readErr := io.ReadAll(io.LimitReader(stdout, limit))
	// Drain what is left so FFmpeg can exit; it ends after -t anyway.
	_, _ = io.Copy(io.Discard, stdout)
	waitErr := cmd.Wait()
	cancel()
	<-feedErr
	if readErr != nil {
		return nil, readErr
	}
	if len(pcm) < 32000 {
		if waitErr != nil {
			return nil, fmt.Errorf("the media could not be decoded")
		}
		return nil, fmt.Errorf("the media holds less than one second of audio")
	}
	// Whole samples only.
	return pcm[:len(pcm)&^1], nil
}
