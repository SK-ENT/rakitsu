package mcp

import (
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"slices"
	"strings"
	"testing"
)

func TestHTTPDiscoveryNegotiatesAndReadsEveryPage(t *testing.T) {
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var req rpcRequest
		if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
			t.Error(err)
			w.WriteHeader(http.StatusBadRequest)
			return
		}
		params, _ := req.Params.(map[string]any)
		if req.Method != "initialize" {
			if got := r.Header.Get("MCP-Protocol-Version"); got != "2025-06-18" {
				t.Errorf("MCP-Protocol-Version = %q, want negotiated version", got)
			}
			if got := r.Header.Get("Mcp-Session-Id"); got != "discovery-session" {
				t.Errorf("Mcp-Session-Id = %q, want initialized session", got)
			}
		}
		w.Header().Set("Content-Type", "application/json")
		switch req.Method {
		case "initialize":
			if len(params["capabilities"].(map[string]any)) != 0 {
				t.Error("client advertises capabilities it does not implement")
			}
			w.Header().Set("Mcp-Session-Id", "discovery-session")
			fmt.Fprintf(w, `{"jsonrpc":"2.0","id":%d,"result":{"protocolVersion":"2025-06-18"}}`, *req.ID)
		case "notifications/initialized":
			w.WriteHeader(http.StatusAccepted)
		case "tools/list":
			switch params["cursor"] {
			case nil:
				w.Header().Set("Content-Type", "text/event-stream; charset=utf-8")
				fmt.Fprint(w, "data: {\"jsonrpc\":\"2.0\",\"method\":\"notifications/message\"}\n\n")
				fmt.Fprintf(w, "data: {\"jsonrpc\":\"2.0\",\"id\":%d,\ndata: \"result\":{\"tools\":[{\"name\":\"first\"}],\"nextCursor\":\"page + /= 2\"}}\n\n", *req.ID)
			case "page + /= 2":
				fmt.Fprintf(w, `{"jsonrpc":"2.0","id":%d,"result":{"tools":[],"nextCursor":"next"}}`, *req.ID)
			case "next":
				fmt.Fprintf(w, `{"jsonrpc":"2.0","id":%d,"result":{"tools":[{"name":"last"}]}}`, *req.ID)
			default:
				t.Errorf("unexpected discovery cursor: %v", params["cursor"])
				w.WriteHeader(http.StatusBadRequest)
			}
		default:
			t.Errorf("unexpected request: %q", req.Method)
			w.WriteHeader(http.StatusBadRequest)
		}
	}))
	defer server.Close()

	client, err := NewHTTPClient(server.URL, 5, 0)
	if err != nil {
		t.Fatal(err)
	}
	if err := client.Initialize(t.Context()); err != nil {
		t.Fatal(err)
	}
	defs, err := client.ListTools(t.Context())
	if err != nil {
		t.Fatal(err)
	}
	var names []string
	for _, def := range defs {
		names = append(names, def.Name)
	}
	if !slices.Equal(names, []string{"first", "last"}) {
		t.Fatalf("discovered tools = %v, want first and last", names)
	}
}

func TestHTTPDiscoveryRejectsUnsupportedProtocol(t *testing.T) {
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var req rpcRequest
		if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
			t.Error(err)
			w.WriteHeader(http.StatusBadRequest)
			return
		}
		if req.Method != "initialize" {
			t.Errorf("request after unsupported initialize: %s", req.Method)
			w.WriteHeader(http.StatusBadRequest)
			return
		}
		fmt.Fprintf(w, `{"jsonrpc":"2.0","id":%d,"result":{"protocolVersion":"2099-01-01"}}`, *req.ID)
	}))
	defer server.Close()
	client, err := NewHTTPClient(server.URL, 5, 0)
	if err != nil {
		t.Fatal(err)
	}
	if err := client.Initialize(t.Context()); err == nil || !strings.Contains(err.Error(), "unsupported MCP protocol version") {
		t.Fatalf("initialize error = %v, want unsupported version", err)
	}
}

func TestHTTPDiscoveryRejectsRepeatedCursor(t *testing.T) {
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var req rpcRequest
		if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
			t.Error(err)
			w.WriteHeader(http.StatusBadRequest)
			return
		}
		fmt.Fprintf(w, `{"jsonrpc":"2.0","id":%d,"result":{"tools":[{"name":"first"}],"nextCursor":"repeat"}}`, *req.ID)
	}))
	defer server.Close()
	client, err := NewHTTPClient(server.URL, 5, 0)
	if err != nil {
		t.Fatal(err)
	}
	defs, err := client.ListTools(t.Context())
	if defs != nil || err == nil || !strings.Contains(err.Error(), "repeated cursor") {
		t.Fatalf("discovery returned %v, %v; want no partial tools and a repeated cursor error", defs, err)
	}
}

func TestHTTPDiscoverySSELimitIncludesEarlierEventsAndCRLF(t *testing.T) {
	frame := "data: \r\n\r\ndata: {\"jsonrpc\":\"2.0\",\"id\":7,\"result\":{}}\r\n\r\n"
	response := func() *http.Response {
		return &http.Response{
			Header: http.Header{"Content-Type": {"text/event-stream"}},
			Body:   io.NopCloser(strings.NewReader(frame)),
		}
	}
	if _, err := decodeMCPBody(response(), len(frame), 7); err != nil {
		t.Fatalf("valid stream at limit: %v", err)
	}
	if _, err := decodeMCPBody(response(), len(frame)-1, 7); err == nil || !strings.Contains(err.Error(), "max_response_bytes") {
		t.Fatalf("stream exceeding limit returned %v", err)
	}
}
