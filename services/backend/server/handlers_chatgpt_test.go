package server

import (
	"testing"

	"github.com/google/uuid"

	"justai-backend/provider"
)

func TestChatGPTEndpointAlwaysTargetsOpenAI(t *testing.T) {
	request := endpointRequest{ProviderType: provider.ChatGPTProviderType, Name: "My ChatGPT", BaseURL: "https://attacker.example/v1", APIPath: "x"}
	if err := validateEndpointRequest(&request); err != nil {
		t.Fatal(err)
	}
	if request.BaseURL != provider.ChatGPTBaseURL || request.APIPath != "" {
		t.Fatalf("a ChatGPT token must only go to OpenAI, got %q %q", request.BaseURL, request.APIPath)
	}
}

func TestChatGPTEndpointCapabilities(t *testing.T) {
	if err := validateProviderCapabilities(provider.ChatGPTProviderType, map[string]bool{"chat": true, "vision": true, "tool-calling": true}); err != nil {
		t.Fatal(err)
	}
	for _, unsupported := range []string{"embeddings", "transcription", "tts", "image-generation"} {
		if err := validateProviderCapabilities(provider.ChatGPTProviderType, map[string]bool{unsupported: true}); err == nil {
			t.Fatalf("%s is not available with a ChatGPT plan", unsupported)
		}
	}
}

func TestChatGPTCallbackParams(t *testing.T) {
	for _, pasted := range []string{
		"http://127.0.0.1:1455/auth/callback?code=abc&state=xyz&client_id=oaiapp_1",
		"  ?code=abc&state=xyz&client_id=oaiapp_1#frag ",
		"code=abc&state=xyz&client_id=oaiapp_1",
	} {
		params, err := chatGPTCallbackParams(pasted)
		if err != nil {
			t.Fatal(err)
		}
		if params.Get("code") != "abc" || params.Get("state") != "xyz" || params.Get("client_id") != "oaiapp_1" {
			t.Fatalf("%q parsed as %v", pasted, params)
		}
	}
	if _, err := chatGPTCallbackParams(" "); err == nil {
		t.Fatal("an empty paste must be rejected")
	}
}

func TestChatGPTFlowHandle(t *testing.T) {
	id := uuid.New()
	parsed, ok := parseChatGPTFlowHandle(chatGPTFlowHandle(id))
	if !ok || parsed != id {
		t.Fatal("flow handle round trip failed")
	}
	if _, ok := parseChatGPTFlowHandle(`{"access_token":"x"}`); ok {
		t.Fatal("a raw record is not a flow handle")
	}
}
