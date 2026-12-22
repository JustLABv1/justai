package provider

import (
	"errors"
	"testing"
)

func TestOutputFallback(t *testing.T) {
	refused := errors.New("provider request failed (400): max_tokens is too large: 16384")
	for _, tc := range []struct {
		name     string
		err      error
		deliver  bool
		fallback int
		calls    int
	}{
		{"refused", refused, false, 2048, 2},
		{"already streaming", refused, true, 2048, 1},
		{"other error", errors.New("provider request failed (500): down"), false, 2048, 1},
		{"disabled", refused, false, 0, 1},
	} {
		t.Run(tc.name, func(t *testing.T) {
			calls := 0
			_ = withOutputFallback(Endpoint{MaxOutputTokens: 16384, FallbackOutputTokens: tc.fallback}, func(e Endpoint, delivered *bool) error {
				calls++
				if calls == 2 {
					if e.MaxOutputTokens != 2048 {
						t.Fatalf("retried with %d", e.MaxOutputTokens)
					}
					return nil
				}
				*delivered = tc.deliver
				return tc.err
			})
			if calls != tc.calls {
				t.Fatalf("got %d calls", calls)
			}
		})
	}
}
