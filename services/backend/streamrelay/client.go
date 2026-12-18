// Package streamrelay implements bounded audio-file polling across inspecting proxies.
package streamrelay

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"regexp"
	"strconv"
	"strings"
	"sync"
	"time"
)

// SegmentBytes is the default five-second segment: 16 kHz mono PCM16 little endian.
const SegmentBytes = 16000 * 2 * DefaultSegmentSeconds

var sourceID = regexp.MustCompile(`^[a-zA-Z0-9_-]{1,64}$`)

type Manifest struct {
	Epoch  string `json:"epoch"`
	Oldest uint64 `json:"oldest"`
	Latest uint64 `json:"latest"`
	// SegmentSeconds is the audio length of each segment; absent means 5 (older relays).
	SegmentSeconds int `json:"segmentSeconds,omitempty"`
	// Frames is set once the source served a still image; images are fetched per
	// segment from /frames/<seq>.
	Frames bool `json:"frames,omitempty"`
	// Unstable is set while the source delivers audio with gaps or repetitions.
	Unstable bool `json:"unstable,omitempty"`
}

func (m Manifest) segmentSeconds() int {
	if m.SegmentSeconds == 0 {
		return DefaultSegmentSeconds
	}
	return m.SegmentSeconds
}

type Client struct {
	URL, token, relay string
	http              *http.Client
	// OnUnstable, when set before opening, is called at most once per opened stream
	// when the relay reports the source as unstable. It must not block.
	OnUnstable func()
}

// ForSource recognizes only an operator-configured HTTPS origin and exact source path.
// Secrets never appear in source URLs, browser responses or FFmpeg arguments.
func ForSource(raw string) (*Client, error) {
	eps := endpoints()
	origins := make([]*url.URL, len(eps))
	for i, e := range eps {
		b, err := e.origin()
		if err != nil {
			return nil, err
		}
		origins[i] = b
	}
	u, err := url.Parse(raw)
	if err != nil {
		return nil, nil
	}
	for i, b := range origins {
		if !strings.EqualFold(u.Host, b.Host) || u.Scheme != b.Scheme {
			continue
		}
		id := strings.TrimPrefix(u.Path, "/v1/sources/")
		if !sourceID.MatchString(id) || u.Path != "/v1/sources/"+id || u.RawPath != "" || u.RawQuery != "" || u.Fragment != "" || u.User != nil {
			return nil, fmt.Errorf("invalid stream relay source URL")
		}
		return newClient(eps[i], b.String()+u.Path)
	}
	return nil, nil
}

// RelaySourceID returns the source ID when raw is a source URL of a configured
// relay. It needs no token, so it can be used to recognise relay links cheaply.
func RelaySourceID(raw string) (string, bool) {
	u, err := url.Parse(strings.TrimSpace(raw))
	if err != nil {
		return "", false
	}
	for _, e := range endpoints() {
		b, originErr := e.origin()
		if originErr != nil || !strings.EqualFold(u.Host, b.Host) || u.Scheme != b.Scheme {
			continue
		}
		id := strings.TrimPrefix(u.Path, "/v1/sources/")
		if sourceID.MatchString(id) && u.Path == "/v1/sources/"+id && u.RawQuery == "" && u.Fragment == "" && u.User == nil {
			return id, true
		}
	}
	return "", false
}

func newClient(e Endpoint, target string) (*Client, error) {
	token, err := e.readToken()
	if err != nil || len(strings.TrimSpace(string(token))) < 32 {
		return nil, fmt.Errorf("stream relay token file must contain at least 32 characters")
	}
	tr := http.DefaultTransport.(*http.Transport).Clone()
	tr.MaxConnsPerHost = 16
	tr.ResponseHeaderTimeout = 10 * time.Second
	return &Client{URL: target, relay: e.displayName(), token: strings.TrimSpace(string(token)), http: &http.Client{Transport: tr, Timeout: 15 * time.Second, CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}}, nil
}

// Source is a relay source as offered to JustAI users.
type Source struct {
	ID     string `json:"id"`
	Name   string `json:"name"`
	URL    string `json:"url"`
	Relay  string `json:"relay"`
	Status string `json:"status"`
	// Health is nil for relays that do not report it.
	Health *Health `json:"health,omitempty"`
}

// SourceList is the result of listing every configured relay.
type SourceList struct {
	Enabled     bool     `json:"enabled"`
	Sources     []Source `json:"sources"`
	Unavailable []string `json:"unavailable"` // relays that could not be reached
}

// ListSources returns the sources offered by every configured relay. It fails
// only when relays are configured and none of them could be listed. Each
// source's URL is the value users enter as the livestream link.
func ListSources(ctx context.Context) (SourceList, error) {
	eps := endpoints()
	result := SourceList{Sources: []Source{}, Unavailable: []string{}}
	if len(eps) == 0 {
		return result, nil
	}
	result.Enabled = true
	var firstErr error
	for _, e := range eps {
		list, err := listEndpoint(ctx, e)
		if err != nil {
			countClient("justai_stream_relay_list_errors_total", e.displayName())
			result.Unavailable = append(result.Unavailable, e.displayName())
			if firstErr == nil {
				firstErr = err
			}
			continue
		}
		markClientSuccess(e.displayName())
		result.Sources = append(result.Sources, list...)
	}
	if len(result.Unavailable) == len(eps) {
		return SourceList{}, firstErr
	}
	return result, nil
}

// known returns the health if its state is one this version understands.
func (h *Health) known() *Health {
	if h == nil {
		return nil
	}
	switch h.State {
	case HealthReady, HealthStarting, HealthRunning, HealthUnstable, HealthSilent:
		return h
	}
	return nil
}

// RelayHealth is the state of one relay and its sources.
type RelayHealth struct {
	URL       string   `json:"url"`
	Reachable bool     `json:"reachable"`
	Sources   []Source `json:"sources"`
}

// CheckHealth asks every relay in use for the state of its sources. Asking does not
// count as demand, so it never starts a capture.
func CheckHealth(ctx context.Context) []RelayHealth {
	eps := endpoints()
	result := make([]RelayHealth, len(eps))
	var wg sync.WaitGroup
	for i, e := range eps {
		wg.Go(func() {
			list, err := listEndpoint(ctx, e)
			if list == nil {
				list = []Source{}
			}
			result[i] = RelayHealth{URL: e.Origin(), Reachable: err == nil, Sources: list}
		})
	}
	wg.Wait()
	return result
}

func listEndpoint(ctx context.Context, e Endpoint) ([]Source, error) {
	b, err := e.origin()
	if err != nil {
		return nil, err
	}
	c, err := newClient(e, b.String()+"/v1/sources")
	if err != nil {
		return nil, err
	}
	defer c.Close()
	body, _, err := c.get(ctx, "", 64*1024)
	if err != nil {
		return nil, err
	}
	var payload struct {
		Sources []SourceInfo `json:"sources"`
	}
	if err := json.Unmarshal(body, &payload); err != nil || len(payload.Sources) > 64 {
		return nil, fmt.Errorf("stream relay source list unavailable or invalid")
	}
	out := make([]Source, 0, len(payload.Sources))
	for _, s := range payload.Sources {
		if !sourceID.MatchString(s.ID) {
			continue
		}
		name := strings.TrimSpace(s.Name)
		if name == "" || len(name) > 80 {
			name = s.ID
		}
		status := s.Status
		if status != "live" && status != "idle" {
			status = "offline"
		}
		out = append(out, Source{ID: s.ID, Name: name, URL: b.String() + "/v1/sources/" + s.ID, Relay: e.displayName(), Status: status, Health: s.Health.known()})
	}
	return out, nil
}

func (c *Client) get(ctx context.Context, path string, limit int64) ([]byte, int, error) {
	req, err := http.NewRequestWithContext(ctx, "GET", c.URL+path, nil)
	if err != nil {
		return nil, 0, fmt.Errorf("invalid relay request")
	}
	req.Header.Set("Authorization", "Bearer "+c.token)
	req.Header.Set("X-Request-ID", randomEpoch()[:16])
	resp, err := c.http.Do(req)
	if err != nil {
		return nil, 0, fmt.Errorf("stream relay connection failed (check TLS, proxy and connectivity)")
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return nil, resp.StatusCode, fmt.Errorf("stream relay returned HTTP %d", resp.StatusCode)
	}
	body, err := io.ReadAll(io.LimitReader(resp.Body, limit+1))
	if err != nil || int64(len(body)) > limit {
		return nil, resp.StatusCode, fmt.Errorf("invalid stream relay response")
	}
	return body, resp.StatusCode, nil
}

func (c *Client) Manifest(ctx context.Context) (Manifest, error) {
	body, _, err := c.get(ctx, "", 4096)
	var m Manifest
	if err == nil {
		err = json.Unmarshal(body, &m)
	}
	if err != nil || m.Epoch == "" || m.Latest < m.Oldest || m.SegmentSeconds < 0 || m.SegmentSeconds > 10 {
		countClient("justai_stream_relay_manifest_errors_total", c.relay)
		return m, fmt.Errorf("stream relay manifest unavailable or invalid")
	}
	markClientSuccess(c.relay)
	return m, nil
}

func (c *Client) Open(ctx context.Context) io.ReadCloser { return c.OpenWithFrames(ctx, nil) }

// OpenWithFrames is Open that also hands over the still image of each segment when
// the relay serves them. position is the number of PCM bytes delivered before the
// segment the image belongs to; it is called before that segment's audio is
// written. Missing images are skipped silently.
func (c *Client) OpenWithFrames(ctx context.Context, onFrame func(position int64, jpeg []byte)) io.ReadCloser {
	ctx, cancel := context.WithCancel(ctx)
	r, w := io.Pipe()
	go func() {
		err := c.copy(ctx, w, onFrame)
		if err != nil && ctx.Err() == nil {
			countClient("justai_stream_relay_reconnects_total", c.relay)
		}
		_ = w.CloseWithError(err)
		c.http.CloseIdleConnections()
	}()
	return &audioReader{PipeReader: r, cancel: cancel}
}
func (c *Client) copy(ctx context.Context, w io.Writer, onFrame func(int64, []byte)) error {
	var epoch string
	var next uint64
	var written int64
	lastAudio := time.Now()
	unstable := false
	for {
		m, err := c.Manifest(ctx)
		if err != nil {
			return err
		}
		if m.Unstable && !unstable && c.OnUnstable != nil {
			unstable = true
			c.OnUnstable()
		}
		segBytes := 32000 * m.segmentSeconds()
		if epoch == "" {
			epoch = m.Epoch
			next = m.Latest
			if next == 0 {
				next = 1
			}
		}
		if m.Epoch != epoch || (m.Oldest > 0 && next < m.Oldest) {
			return fmt.Errorf("stream relay restarted or audio expired; reconnect required")
		}
		for next <= m.Latest {
			body, status, err := c.get(ctx, "/segments/"+strconv.FormatUint(next, 10)+"?epoch="+url.QueryEscape(epoch), int64(segBytes+44))
			if err != nil {
				countClient("justai_stream_relay_segment_errors_total", c.relay)
				return fmt.Errorf("stream relay audio unavailable (HTTP %d)", status)
			}
			if len(body) != segBytes+44 || !bytes.Equal(body[:44], wavHeader(segBytes)) {
				countClient("justai_stream_relay_segment_errors_total", c.relay)
				return fmt.Errorf("stream relay returned invalid PCM audio")
			}
			countClient("justai_stream_relay_segments_received_total", c.relay)
			markClientSuccess(c.relay)
			if onFrame != nil && m.Frames {
				frame, _, err := c.get(ctx, "/frames/"+strconv.FormatUint(next, 10)+"?epoch="+url.QueryEscape(epoch), MaxFrameBytes)
				if err == nil && IsJPEG(frame) {
					onFrame(written, frame)
				}
			}
			if _, err := w.Write(body[44:]); err != nil {
				return err
			}
			written += int64(segBytes)
			lastAudio = time.Now()
			next++
		}
		if time.Since(lastAudio) > 30*time.Second {
			return fmt.Errorf("stream relay audio timed out")
		}
		select {
		case <-ctx.Done():
			return ctx.Err()
		case <-time.After(pollInterval(m.segmentSeconds())):
		}
	}
}

// pollInterval checks about four times per segment, between 250 ms and 1 s.
func pollInterval(segmentSeconds int) time.Duration {
	d := time.Duration(segmentSeconds) * time.Second / 4
	if d < 250*time.Millisecond {
		d = 250 * time.Millisecond
	}
	if d > time.Second {
		d = time.Second
	}
	return d
}

type audioReader struct {
	*io.PipeReader
	cancel context.CancelFunc
}

func (r *audioReader) Close() error { r.cancel(); return r.PipeReader.Close() }

func (c *Client) Close() { c.http.CloseIdleConnections() }

// mediaTransport replaces the relay transport in tests.
var mediaTransport http.RoundTripper

// FetchMedia asks the configured relays for the first seconds of a recorded MP3,
// as a WAV file. offered is false when no relay offers the URL, so the caller
// can fetch it some other way.
func FetchMedia(ctx context.Context, mediaURL string, seconds int) (wav []byte, offered bool, err error) {
	if seconds < 1 || seconds > MaxMediaSeconds {
		return nil, false, fmt.Errorf("media excerpt must be 1-%d seconds", MaxMediaSeconds)
	}
	query := url.Values{"url": {mediaURL}, "seconds": {strconv.Itoa(seconds)}}.Encode()
	limit := int64(seconds)*32000 + 44
	for _, e := range endpoints() {
		b, originErr := e.origin()
		if originErr != nil {
			continue
		}
		c, clientErr := newClient(e, b.String()+"/v1/media?"+query)
		if clientErr != nil {
			return nil, true, clientErr
		}
		// Fetching and decoding a speech takes far longer than a live segment.
		c.http.Timeout = mediaTimeout + time.Minute
		c.http.Transport.(*http.Transport).ResponseHeaderTimeout = mediaTimeout + 30*time.Second
		if mediaTransport != nil {
			c.http.Transport = mediaTransport
		}
		body, status, getErr := c.get(ctx, "", limit)
		c.Close()
		if status == http.StatusNotFound {
			continue
		}
		if getErr != nil {
			return nil, true, fmt.Errorf("stream relay %s could not deliver the media: %w", e.displayName(), getErr)
		}
		if len(body) < 44 || string(body[:4]) != "RIFF" || string(body[8:12]) != "WAVE" {
			return nil, true, fmt.Errorf("stream relay %s returned no WAV file", e.displayName())
		}
		return body, true, nil
	}
	return nil, false, nil
}
