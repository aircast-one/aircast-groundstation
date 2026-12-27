package main

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func settingsServer(t *testing.T) *httptest.Server {
	t.Helper()
	srv, _ := deviceServer(t, http.NotFoundHandler())
	return srv
}

func TestADeviceWithoutSettingsAnswersEmptyText(t *testing.T) {
	r := send(t, http.MethodGet, settingsServer(t).URL+"/fly/settings", "")
	if r.status != http.StatusOK || strings.TrimSpace(r.body) != `{"text":""}` {
		t.Fatalf("GET = %d %q", r.status, r.body)
	}
	if r.header.Get("Content-Type") != "application/json" || r.header.Get("Cache-Control") != "no-store" {
		t.Errorf("headers = %v", r.header)
	}
}

func TestSettingsWrittenByOneBrowserReadBackInAnother(t *testing.T) {
	srv := settingsServer(t)
	ini := "[LogManager]\nremoteLoggingEnabled=true\n[App]\nfirstRunPromptIdsShown=3,1000\n"
	body, err := json.Marshal(settingsText{Text: ini})
	if err != nil {
		t.Fatal(err)
	}
	if r := send(t, http.MethodPut, srv.URL+"/fly/settings", string(body)); r.status != http.StatusNoContent {
		t.Fatalf("PUT = %d %s", r.status, r.body)
	}
	var got settingsText
	if err := json.Unmarshal([]byte(send(t, http.MethodGet, srv.URL+"/fly/settings", "").body), &got); err != nil {
		t.Fatal(err)
	}
	if got.Text != ini {
		t.Fatalf("read back %q, want %q", got.Text, ini)
	}
	if r := send(t, http.MethodPut, srv.URL+"/fly/settings", `{"text":""}`); r.status != http.StatusNoContent {
		t.Fatalf("clearing PUT = %d", r.status)
	}
	if after := send(t, http.MethodGet, srv.URL+"/fly/settings", ""); strings.TrimSpace(after.body) != `{"text":""}` {
		t.Errorf("after clearing = %q", after.body)
	}
}

func TestSettingsRefuseMalformedBodiesAndHugeOnes(t *testing.T) {
	srv := settingsServer(t)
	if r := send(t, http.MethodPut, srv.URL+"/fly/settings", "x=1"); r.status != http.StatusBadRequest {
		t.Errorf("raw text PUT = %d, want 400", r.status)
	}
	if r := send(t, http.MethodPut, srv.URL+"/fly/settings", `{"texts":"x=1"}`); r.status != http.StatusBadRequest {
		t.Errorf("PUT without text = %d, want 400, not cleared settings", r.status)
	}
	if r := send(t, http.MethodPut, srv.URL+"/fly/settings", `{"text":"`+strings.Repeat("a", settingsLimit)+`"}`); r.status != http.StatusRequestEntityTooLarge {
		t.Errorf("oversized PUT = %d, want 413", r.status)
	}
	if got := send(t, http.MethodGet, srv.URL+"/fly/settings", ""); strings.TrimSpace(got.body) != `{"text":""}` {
		t.Errorf("a refused write landed: %q", got.body)
	}
}
