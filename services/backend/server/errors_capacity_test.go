package server

import (
	"errors"
	"fmt"
	"testing"

	"justai-backend/provider"
)

func TestChatProviderErrorExplainsCapacity(t *testing.T) {
	litellm := `{"error":{"message":"Model is at capacity or rate-limited - please retry shortly.","type":"rate_limit_error","param":null,"code":"429"}}`
	cases := []error{
		fmt.Errorf("provider request failed (429): %s", litellm),
		fmt.Errorf("tool round: %w", fmt.Errorf("provider request failed (429): too many requests")),
		fmt.Errorf("%w: %s", provider.ErrNoChatContent, "Model is at capacity or rate-limited - please retry shortly."),
	}
	for _, input := range cases {
		got := chatProviderError(input)
		var public PublicError
		if !errors.As(got, &public) || public.Code != "model_capacity_reached" || public.Message != modelCapacityMessage {
			t.Fatalf("chatProviderError(%q) = %v, want the capacity message", input, got)
		}
	}
	other := fmt.Errorf("provider request failed (400): context too long")
	if got := chatProviderError(other); got != other {
		t.Fatalf("non rate-limit errors must pass through, got %v", got)
	}
	if chatProviderError(nil) != nil {
		t.Fatal("nil must stay nil")
	}
}
