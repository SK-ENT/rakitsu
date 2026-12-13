package main

import (
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/SK-ENT/rakitsu/internal/config"
)

func TestGlobalMCPToolSelectionUsesConfiguredServerName(t *testing.T) {
	peer := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var request struct {
			ID     int    `json:"id"`
			Method string `json:"method"`
		}
		if err := json.NewDecoder(r.Body).Decode(&request); err != nil {
			t.Error(err)
			w.WriteHeader(http.StatusBadRequest)
			return
		}
		w.Header().Set("Content-Type", "application/json")
		switch request.Method {
		case "initialize":
			fmt.Fprintf(w, `{"jsonrpc":"2.0","id":%d,"result":{"protocolVersion":"2025-06-18"}}`, request.ID)
		case "notifications/initialized":
			w.WriteHeader(http.StatusAccepted)
		case "tools/list":
			fmt.Fprintf(w, `{"jsonrpc":"2.0","id":%d,"result":{"tools":[{"name":"status"}]}}`, request.ID)
		default:
			t.Errorf("unexpected request %q", request.Method)
			w.WriteHeader(http.StatusBadRequest)
		}
	}))
	defer peer.Close()

	builder := &runtimeBuilder{
		ctx: t.Context(),
		cfg: &config.Config{Tools: []config.ToolDefinition{
			{Name: "remote-kit", Type: "mcp_server", URL: peer.URL},
			{Name: "remote_kit_hidden", Type: "fs", Operation: "read"},
		}},
	}
	defer builder.cleanupAll()

	registry := builder.buildAgentToolRegistry(&config.AgentDefinition{Tools: []string{"remote-kit"}})
	defer registry.CloseAll()
	if got := registry.GetTool("remote_kit_status"); got == nil {
		t.Fatal("documented server name did not expose its discovered tool")
	}
	if registry.GetTool("remote_kit_hidden") != nil || len(registry.GetAllTools()) != 1 {
		t.Fatal("selecting a server also registered a different global tool")
	}
}
