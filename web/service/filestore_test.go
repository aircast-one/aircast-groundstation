package main

import (
	"encoding/json"
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func deviceServer(t *testing.T, core http.Handler) (*httptest.Server, string) {
	t.Helper()
	aircastd := httptest.NewServer(core)
	t.Cleanup(aircastd.Close)
	address, err := url.Parse(aircastd.URL)
	if err != nil {
		t.Fatal(err)
	}
	state := t.TempDir()
	srv := httptest.NewServer(Handler(Config{
		App:      t.TempDir(),
		State:    state,
		Core:     address,
		Hostname: func() (string, error) { return "falcon", nil },
		Log:      slog.New(slog.DiscardHandler),
	}))
	t.Cleanup(srv.Close)
	return srv, state
}

func fileStoreServer(t *testing.T) (*httptest.Server, string) {
	t.Helper()
	srv, state := deviceServer(t, http.NotFoundHandler())
	return srv, filepath.Join(state, "data")
}

type reply struct {
	status int
	body   string
	header http.Header
}

func send(t *testing.T, method, address, body string, headers ...string) reply {
	t.Helper()
	req, err := http.NewRequestWithContext(t.Context(), method, address, strings.NewReader(body))
	if err != nil {
		t.Fatal(err)
	}
	for i := 0; i+1 < len(headers); i += 2 {
		req.Header.Set(headers[i], headers[i+1])
	}
	return do(t, http.DefaultClient, req)
}

func do(t *testing.T, client *http.Client, req *http.Request) reply {
	t.Helper()
	resp, err := client.Do(req)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = resp.Body.Close() }()
	b, err := io.ReadAll(resp.Body)
	if err != nil {
		t.Fatal(err)
	}
	return reply{status: resp.StatusCode, body: string(b), header: resp.Header}
}

func TestAFileWrittenToTheDeviceReadsBackAndIsListedInItsFolder(t *testing.T) {
	srv, dir := fileStoreServer(t)
	if r := send(t, http.MethodPut, srv.URL+"/fly/files/Aircast/Missions/survey.plan", `{"items":[]}`); r.status != http.StatusNoContent {
		t.Fatalf("PUT = %d", r.status)
	}
	if got := send(t, http.MethodGet, srv.URL+"/fly/files/Aircast/Missions/survey.plan", "").body; got != `{"items":[]}` {
		t.Errorf("read back %q", got)
	}
	var listed []storedFile
	if err := json.Unmarshal([]byte(send(t, http.MethodGet, srv.URL+"/fly/files/Aircast/Missions", "").body), &listed); err != nil {
		t.Fatal(err)
	}
	if len(listed) != 1 || listed[0].Name != "survey.plan" || listed[0].Size != 12 || listed[0].Dir {
		t.Errorf("folder lists %+v", listed)
	}
	if _, err := os.Stat(filepath.Join(dir, "Aircast", "Missions", ".survey.plan.part")); !os.IsNotExist(err) {
		t.Errorf("the partial upload was left behind: %v", err)
	}
}

func TestALogGrowsByWritesAtItsEnd(t *testing.T) {
	srv, _ := fileStoreServer(t)
	log := srv.URL + "/fly/files/Aircast/Logs/flight.ulg"
	for _, part := range []struct {
		offset, body string
	}{{"0", "ULog"}, {"4", "-data"}, {"4", "-DATA"}} {
		if r := send(t, http.MethodPatch, log+"?offset="+part.offset, part.body); r.status != http.StatusNoContent {
			t.Fatalf("PATCH at %s = %d", part.offset, r.status)
		}
	}
	if got := send(t, http.MethodGet, log, "").body; got != "ULog-DATA" {
		t.Errorf("log reads %q, want the later write to replace the bytes it covers", got)
	}
	if r := send(t, http.MethodPatch, log+"?offset=100", "gap"); r.status != http.StatusConflict {
		t.Errorf("writing past the end = %d, want 409", r.status)
	}
}

func TestDeletingAFolderRemovesEverythingInIt(t *testing.T) {
	srv, dir := fileStoreServer(t)
	send(t, http.MethodPut, srv.URL+"/fly/files/geotag/in/a.jpg", "jpeg")
	if r := send(t, http.MethodDelete, srv.URL+"/fly/files/geotag", ""); r.status != http.StatusNoContent {
		t.Fatalf("DELETE = %d", r.status)
	}
	if _, err := os.Stat(filepath.Join(dir, "geotag")); !os.IsNotExist(err) {
		t.Errorf("geotag folder survived: %v", err)
	}
	if r := send(t, http.MethodDelete, srv.URL+"/fly/files/", ""); r.status != http.StatusBadRequest {
		t.Errorf("deleting the whole store = %d, want 400", r.status)
	}
}

func TestTheStoreNeverReachesOutsideItsFolder(t *testing.T) {
	srv, dir := fileStoreServer(t)
	secret := filepath.Join(filepath.Dir(dir), "secret")
	if err := os.WriteFile(secret, []byte("token"), 0o600); err != nil {
		t.Fatal(err)
	}
	for _, path := range []string{"..%2Fsecret", "a/..%2F..%2Fsecret", ".hidden"} {
		if got := send(t, http.MethodGet, srv.URL+"/fly/files/"+path, "").body; got == "token" {
			t.Errorf("GET %s read the file outside the store", path)
		}
		send(t, http.MethodPut, srv.URL+"/fly/files/"+path, "overwritten")
	}
	if b, _ := os.ReadFile(secret); string(b) != "token" {
		t.Errorf("a file outside the store now reads %q", b)
	}
}

func TestAWriteThatWouldFillTheDiskIsRefused(t *testing.T) {
	dir := t.TempDir()
	store := NewFileStore(dir)
	store.free = func(string) (uint64, error) { return fileStoreHeadroom, nil }
	w := httptest.NewRecorder()
	r := httptest.NewRequest(http.MethodPut, "/fly/files/big.mbtiles", strings.NewReader("tiles"))
	r.SetPathValue("path", "big.mbtiles")
	handler(store.Put).ServeHTTP(w, r)
	if w.Code != http.StatusRequestEntityTooLarge {
		t.Errorf("PUT with no room = %d, want 413", w.Code)
	}
}
