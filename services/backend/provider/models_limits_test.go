package provider

import (
	"context"
	"net/http"
	"net/http/httptest"
	"testing"
)

func TestModelCatalogsReportTokenLimits(t *testing.T) {
	for name, test := range map[string]struct {
		provider, path, body string
		context, output      int
	}{
		"openrouter":     {"openai-compatible", "/models", `{"data":[{"id":"m","context_length":200000,"top_provider":{"max_completion_tokens":64000}}]}`, 200000, 64000},
		"vllm":           {"openai-compatible", "/models", `{"data":[{"id":"m","max_model_len":8192}]}`, 8192, 0},
		"no limits":      {"openai-compatible", "/models", `{"data":[{"id":"m","context_length":null,"top_provider":null}]}`, 0, 0},
		"unusual values": {"openai-compatible", "/models", `{"data":[{"id":"m","context_length":"8k","top_provider":"x"}]}`, 0, 0},
		"gemini":         {"gemini", "/v1beta/models", `{"models":[{"name":"models/m","inputTokenLimit":1048576,"outputTokenLimit":65536}]}`, 1048576, 65536},
		"anthropic":      {"anthropic", "/v1/models", `{"data":[{"id":"m","max_input_tokens":200000,"max_tokens":64000}]}`, 200000, 64000},
	} {
		t.Run(name, func(t *testing.T) {
			server := httptest.NewServer(http.HandlerFunc(func(writer http.ResponseWriter, request *http.Request) {
				if request.URL.Path != test.path {
					writer.WriteHeader(http.StatusNotFound)
					return
				}
				_, _ = writer.Write([]byte(test.body))
			}))
			defer server.Close()
			models, err := DiscoverChatModels(context.Background(), Endpoint{ProviderType: test.provider, BaseURL: server.URL, AllowPrivate: true})
			if err != nil {
				t.Fatal(err)
			}
			if len(models) != 1 || models[0].ID != "m" || models[0].ContextWindow != test.context || models[0].MaxOutputTokens != test.output {
				t.Fatalf("unexpected models: %+v", models)
			}
		})
	}
}
