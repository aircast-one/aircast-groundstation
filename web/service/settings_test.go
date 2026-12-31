package main

import (
	"encoding/json"
	"fmt"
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

func TestASaveOverSettingsSomeoneElseChangedIsRefused(t *testing.T) {
	address := settingsServer(t).URL + "/fly/settings"
	blank := send(t, http.MethodGet, address, "").header.Get("ETag")
	if r := send(t, http.MethodPut, address, `{"text":"a=1"}`, "If-Match", blank); r.status != http.StatusNoContent {
		t.Fatalf("PUT over what was read = %d %s", r.status, r.body)
	}
	if r := send(t, http.MethodPut, address, `{"text":"b=1"}`, "If-Match", blank); r.status != http.StatusPreconditionFailed {
		t.Errorf("PUT over an outdated copy = %d, want 412", r.status)
	}
	got := send(t, http.MethodGet, address, "")
	if strings.TrimSpace(got.body) != `{"text":"a=1"}` {
		t.Errorf("after the refused save = %q", got.body)
	}
	if r := send(t, http.MethodPut, address, `{"text":"a=1\nb=1"}`, "If-Match", "W/"+got.header.Get("ETag")); r.status != http.StatusNoContent {
		t.Errorf("PUT with a tag a proxy marked weak = %d", r.status)
	}
}

func TestOfSavesMadeAtOnceOverOneCopyOnlyOneLands(t *testing.T) {
	address := settingsServer(t).URL + "/fly/settings"
	blank := send(t, http.MethodGet, address, "").header.Get("ETag")
	const pages = 16
	statuses := make(chan int, pages)
	for page := range pages {
		go func() {
			req, err := http.NewRequestWithContext(t.Context(), http.MethodPut, address, strings.NewReader(fmt.Sprintf(`{"text":"page=%d"}`, page)))
			if err != nil {
				statuses <- 0
				return
			}
			req.Header.Set("If-Match", blank)
			resp, err := http.DefaultClient.Do(req)
			if err != nil {
				statuses <- 0
				return
			}
			_ = resp.Body.Close()
			statuses <- resp.StatusCode
		}()
	}
	count := map[int]int{}
	for range pages {
		count[<-statuses]++
	}
	if count[http.StatusNoContent] != 1 || count[http.StatusPreconditionFailed] != pages-1 {
		t.Errorf("answers = %v, want one 204 and the rest 412", count)
	}
}

func settingsAs(t *testing.T, srv *httptest.Server, method, origin, body string) string {
	t.Helper()
	req, err := http.NewRequestWithContext(t.Context(), method, srv.URL+"/fly/settings", strings.NewReader(body))
	if err != nil {
		t.Fatal(err)
	}
	proto, host, _ := strings.Cut(origin, "://")
	req.Host = host
	req.Header.Set(forwardedProto, proto)
	r := do(t, http.DefaultClient, req)
	if r.status >= http.StatusBadRequest {
		t.Fatalf("%s from %s = %d %s", method, origin, r.status, r.body)
	}
	return r.body
}

func TestSettingsSavedAtOneAddressOpenAtTheAddressEachVisitorUses(t *testing.T) {
	saved := func(page, mavlink, cameras string) string {
		return fmt.Sprintf(`[AircastDevice]
origin="%s"

[LinkConfigurations]
Link0\url="%s"
Link1\url="ws://10.0.0.7/fly/mavlink"

[Video]
cameras="[{\"name\":\"siyi\",\"url\":\"%ssiyi/whep\"},{\"name\":\"gate\",\"url\":\"rtsp://10.0.0.9/gate\"}]"
`, page, mavlink, cameras)
	}
	visitors := map[string]string{
		"http://192.168.1.101":       saved("http://192.168.1.101", "ws://192.168.1.101/fly/mavlink", "http://192.168.1.101:8889/"),
		"http://192.168.1.10":        saved("http://192.168.1.10", "ws://192.168.1.10/fly/mavlink", "http://192.168.1.10:8889/"),
		"http://127.0.0.1:18080":     saved("http://127.0.0.1:18080", "ws://127.0.0.1:18080/fly/mavlink", "http://127.0.0.1:8889/"),
		"http://[fe80::1]":           saved("http://[fe80::1]", "ws://[fe80::1]/fly/mavlink", "http://[fe80::1]:8889/"),
		"https://falcon.tail.ts.net": saved("https://falcon.tail.ts.net", "wss://falcon.tail.ts.net/fly/mavlink", "https://falcon.tail.ts.net/media/"),
	}
	srv := settingsServer(t)
	for writer, text := range visitors {
		body, err := json.Marshal(settingsText{Text: text})
		if err != nil {
			t.Fatal(err)
		}
		settingsAs(t, srv, http.MethodPut, writer, string(body))
		for reader, want := range visitors {
			var got settingsText
			if err := json.Unmarshal([]byte(settingsAs(t, srv, http.MethodGet, reader, "")), &got); err != nil {
				t.Fatal(err)
			}
			if got.Text != want {
				t.Errorf("saved at %s, opened at %s:\n%s\nwant\n%s", writer, reader, got.Text, want)
			}
		}
	}
}
