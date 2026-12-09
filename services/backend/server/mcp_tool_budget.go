package server

import (
	"context"
	"fmt"
	"sort"
	"strings"
	"unicode/utf8"

	"github.com/google/uuid"

	"justai-backend/mcp"
	"justai-backend/provider"
)

// Every provider request carries the full tool list, and a tool loop sends it
// once per round. A server with a large catalog (Home Assistant exposes one
// schema per intent, each listing every entity and area) can cost ~80k input
// tokens per request on its own. Large attached servers therefore list only
// the tools that match the request; the rest stay callable and are found
// through discover_mcp_tools.
const (
	maxEagerMCPServerTools       = 20
	maxEagerMCPServerSchemaBytes = 40 * 1024
	maxEagerMCPToolsPerServer    = 8
	maxDeferredMCPToolMatches    = 8
)

// deferredMCPServer names the tools of one server that are callable but not
// listed in the current request.
type deferredMCPServer struct {
	ServerID   uuid.UUID
	ServerName string
	Tools      []string
}

// deferLargeMCPServerTools keeps every binding but drops the definitions of
// large attached servers that do not match the query. Tools named in keep (for
// example, tools already used in the conversation) are always listed.
func deferLargeMCPServerTools(definitions []provider.ToolDefinition, bindings map[string]voiceToolBinding, query string, keep map[string]bool) ([]provider.ToolDefinition, []deferredMCPServer) {
	type serverStats struct {
		name    string
		indexes []int
		bytes   int
	}
	servers := map[uuid.UUID]*serverStats{}
	order := []uuid.UUID{}
	for index, definition := range definitions {
		binding, ok := bindings[definition.Name]
		if !ok || binding.Builtin || binding.Automatic || binding.ServerID == uuid.Nil {
			continue
		}
		stats := servers[binding.ServerID]
		if stats == nil {
			stats = &serverStats{name: binding.ServerName}
			servers[binding.ServerID] = stats
			order = append(order, binding.ServerID)
		}
		stats.indexes = append(stats.indexes, index)
		stats.bytes += len(definition.Description) + len(definition.Parameters)
	}

	hidden := map[int]bool{}
	deferred := []deferredMCPServer{}
	for _, serverID := range order {
		stats := servers[serverID]
		if len(stats.indexes) <= maxEagerMCPServerTools && stats.bytes <= maxEagerMCPServerSchemaBytes {
			continue
		}
		type scored struct {
			index int
			score int
		}
		ranked := make([]scored, 0, len(stats.indexes))
		for _, index := range stats.indexes {
			definition := definitions[index]
			binding := bindings[definition.Name]
			ranked = append(ranked, scored{index: index, score: automaticMCPToolScore(query, "", mcp.Tool{Name: binding.ToolName, Description: definition.Description})})
		}
		sort.SliceStable(ranked, func(i, j int) bool { return ranked[i].score > ranked[j].score })
		listed := 0
		server := deferredMCPServer{ServerID: serverID, ServerName: stats.name}
		for _, item := range ranked {
			definition := definitions[item.index]
			if keep[definition.Name] || (item.score > 0 && listed < maxEagerMCPToolsPerServer) {
				if !keep[definition.Name] {
					listed++
				}
				continue
			}
			hidden[item.index] = true
			server.Tools = append(server.Tools, bindings[definition.Name].ToolName)
		}
		if len(server.Tools) > 0 {
			sort.Strings(server.Tools)
			deferred = append(deferred, server)
		}
	}
	if len(hidden) == 0 {
		return definitions, nil
	}
	listed := make([]provider.ToolDefinition, 0, len(definitions)-len(hidden))
	for index, definition := range definitions {
		if !hidden[index] {
			listed = append(listed, definition)
		}
	}
	return listed, deferred
}

// deferredMCPToolsPrompt tells the model which tools exist without paying for
// their schemas. Names alone cost a few tokens each.
func deferredMCPToolsPrompt(deferred []deferredMCPServer) string {
	if len(deferred) == 0 {
		return ""
	}
	var prompt strings.Builder
	prompt.WriteString("Some connected integrations have more tools than are listed, to save context. To use one, call discover_mcp_tools with its name or the capability you need; matching tools become callable in the next step.")
	for _, server := range deferred {
		fmt.Fprintf(&prompt, "\n- %s: %s", server.ServerName, strings.Join(server.Tools, ", "))
	}
	return prompt.String()
}

// toolNamesInHistory returns the provider tool names already called in the
// conversation, so a later round or turn can call them again.
func toolNamesInHistory(history []provider.ToolMessage) map[string]bool {
	names := map[string]bool{}
	for _, message := range history {
		for _, call := range message.ToolCalls {
			names[call.Name] = true
		}
	}
	return names
}

// matchDeferredMCPTools finds bound tools that are not listed yet and match
// the query.
func matchDeferredMCPTools(query string, definitions []provider.ToolDefinition, bindings map[string]voiceToolBinding) voiceToolDiscovery {
	result := voiceToolDiscovery{Definitions: []provider.ToolDefinition{}, Bindings: map[string]voiceToolBinding{}}
	listed := make(map[string]bool, len(definitions))
	for _, definition := range definitions {
		listed[definition.Name] = true
	}
	type candidate struct {
		name    string
		binding voiceToolBinding
		score   int
	}
	candidates := []candidate{}
	for name, binding := range bindings {
		if listed[name] || binding.Builtin || binding.Automatic || binding.ServerID == uuid.Nil {
			continue
		}
		score := automaticMCPToolScore(query, binding.ServerName, mcp.Tool{Name: binding.ToolName, Description: binding.Definition.Description})
		if score > 0 {
			candidates = append(candidates, candidate{name: name, binding: binding, score: score})
		}
	}
	sort.SliceStable(candidates, func(i, j int) bool {
		if candidates[i].score == candidates[j].score {
			return candidates[i].name < candidates[j].name
		}
		return candidates[i].score > candidates[j].score
	})
	if len(candidates) > maxDeferredMCPToolMatches {
		candidates = candidates[:maxDeferredMCPToolMatches]
	}
	for _, item := range candidates {
		result.Definitions = append(result.Definitions, item.binding.Definition)
		result.Bindings[item.name] = item.binding
	}
	return result
}

// discoverMCPToolsForQuery runs discover_mcp_tools: it lists matching tools of
// attached servers that were left out, then searches automatic servers.
func (a *App) discoverMCPToolsForQuery(ctx context.Context, userID, organizationID uuid.UUID, query string, definitions []provider.ToolDefinition, bindings map[string]voiceToolBinding) ([]provider.ToolDefinition, voiceToolDiscovery) {
	discovered := matchDeferredMCPTools(query, definitions, bindings)
	automatic := a.discoverAutomaticMCPTools(ctx, userID, organizationID, query, bindings)
	discovered.Definitions = append(discovered.Definitions, automatic.Definitions...)
	for name, binding := range automatic.Bindings {
		discovered.Bindings[name] = binding
	}
	discovered.Errors = automatic.Errors
	return mergeVoiceToolDiscovery(definitions, bindings, discovered), discovered
}

// Tool results go back to the model on every later round and turn. The full
// result stays in the conversation for the UI; the model gets a bounded copy.
const (
	maxCurrentToolResultBytes = 24 * 1024
	maxHistoryToolResultBytes = 2 * 1024
)

// boundedToolResult shortens a tool result for the model on a UTF-8 boundary.
func boundedToolResult(content string, limit int) string {
	if len(content) <= limit {
		return content
	}
	cut := limit
	for cut > 0 && !utf8.RuneStart(content[cut]) {
		cut--
	}
	return content[:cut] + fmt.Sprintf("\n… [result shortened from %d to %d bytes to save context; ask for a narrower query or the next page if more is needed]", len(content), cut)
}
