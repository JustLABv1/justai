package streamrelay

import (
	"context"
	"fmt"
	"strings"
)

// Relays set up by a platform admin in the frontend come in addition to those in
// the server configuration. A configured relay always wins: an admin relay with
// the same host is ignored, and the configuration counts first towards the limit.

// MinTokenLength is the shortest relay token the backend accepts.
const MinTokenLength = 32

// MaxEndpoints is the number of relays the backend uses at most.
const MaxEndpoints = maxEndpoints

var managed []Endpoint

// SetManaged replaces the relays set up in the frontend. Invalid entries are
// skipped; Validate reports why.
func SetManaged(list []Endpoint) {
	valid := make([]Endpoint, 0, len(list))
	for _, e := range list {
		if Validate(e) == nil {
			valid = append(valid, e)
		}
	}
	settingsMu.Lock()
	managed = valid
	settingsMu.Unlock()
	for _, e := range valid {
		initClientMetrics(e.displayName())
	}
}

// Configured returns the relays from the server configuration and environment,
// without the ones set up in the frontend.
func Configured() []Endpoint {
	return configuredEndpoints()
}

// Validate checks an admin relay: an HTTPS origin without path and a token of at
// least MinTokenLength characters.
func Validate(e Endpoint) error {
	if _, err := e.origin(); err != nil {
		return fmt.Errorf("the relay address must be an HTTPS origin without path, for example https://relay.example.org")
	}
	if len(strings.TrimSpace(e.Token)) < MinTokenLength {
		return fmt.Errorf("the relay token must be at least %d characters", MinTokenLength)
	}
	return nil
}

// Host returns the relay's host in lower case, or "" for an invalid address.
func (e Endpoint) Host() string {
	b, err := e.origin()
	if err != nil {
		return ""
	}
	return strings.ToLower(b.Host)
}

// Origin returns the relay's normalised HTTPS origin, or "" for an invalid address.
func (e Endpoint) Origin() string {
	b, err := e.origin()
	if err != nil {
		return ""
	}
	return b.String()
}

// Probe lists one relay's sources with its token, to test a connection.
func Probe(ctx context.Context, e Endpoint) (int, error) {
	if err := Validate(e); err != nil {
		return 0, err
	}
	list, err := listEndpoint(ctx, e)
	if err != nil {
		return 0, err
	}
	return len(list), nil
}
