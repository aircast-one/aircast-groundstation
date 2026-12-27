package main

import (
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"testing"
	"time"
)

func install(t *testing.T, dir string, built time.Time, files map[string]string) {
	t.Helper()
	if err := os.RemoveAll(dir); err != nil {
		t.Fatal(err)
	}
	for name, body := range files {
		path := filepath.Join(dir, name)
		if err := os.MkdirAll(filepath.Dir(path), 0o755); err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(path, []byte(body), 0o644); err != nil {
			t.Fatal(err)
		}
	}
	if err := os.Chtimes(filepath.Join(dir, "index.html"), built, built); err != nil {
		t.Fatal(err)
	}
}

func fetch(t *testing.T, h http.Handler, path string) (int, string) {
	t.Helper()
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, httptest.NewRequestWithContext(t.Context(), http.MethodGet, path, nil))
	body, err := io.ReadAll(rec.Body)
	if err != nil {
		t.Fatal(err)
	}
	return rec.Code, string(body)
}

func TestFilesServeANewBuildWithoutARestart(t *testing.T) {
	dir := filepath.Join(t.TempDir(), "qgc-web")
	first := time.Date(2026, 10, 18, 12, 0, 0, 0, time.UTC)
	install(t, dir, first, map[string]string{"index.html": "first", "assets/first.js": "1"})
	files := NewApp(dir, slog.New(slog.DiscardHandler))
	if code, _ := fetch(t, files, "/assets/first.js"); code != http.StatusOK {
		t.Fatalf("first build asset: %d", code)
	}

	install(t, dir, first.Add(time.Minute), map[string]string{"index.html": "second", "assets/second.js": "2"})

	if code, body := fetch(t, files, "/assets/second.js"); code != http.StatusOK || body != "2" {
		t.Fatalf("second build asset: %d %q", code, body)
	}
	if _, body := fetch(t, files, "/"); body != "second" {
		t.Fatalf("index.html = %q, want the second build", body)
	}
}

func TestFilesAnswerNotFoundUntilInstalled(t *testing.T) {
	files := NewApp(filepath.Join(t.TempDir(), "app"), slog.New(slog.DiscardHandler))
	if code, _ := fetch(t, files, "/index.html"); code != http.StatusNotFound {
		t.Fatalf("missing install: %d", code)
	}
}
