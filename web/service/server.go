package main

import (
	"encoding/json"
	"errors"
	"log/slog"
	"net"
	"net/http"
	"net/url"
	"path/filepath"
)

type Config struct {
	App      string
	State    string
	Core     *url.URL
	Hostname func() (string, error)
	Log      *slog.Logger
}

func Handler(cfg Config) http.Handler {
	mux := http.NewServeMux()
	mux.Handle("GET /fly/", http.StripPrefix("/fly", NewApp(cfg.App, cfg.Log)))
	mux.Handle("GET /fly/device.json", NewDevice(cfg.Hostname, cfg.Core, cfg.Log))
	mux.Handle("GET "+mavlinkPath, mavlink(cfg.Core))
	store := NewFileStore(filepath.Join(cfg.State, "data"))
	mux.Handle("GET /fly/files/{path...}", handler(store.Get))
	mux.Handle("PUT /fly/files/{path...}", handler(store.Put))
	mux.Handle("PATCH /fly/files/{path...}", handler(store.Write))
	mux.Handle("DELETE /fly/files/{path...}", handler(store.Delete))
	settings := NewSettings(filepath.Join(cfg.State, "settings.json"))
	mux.Handle("GET /fly/settings", handler(settings.Get))
	mux.Handle("PUT /fly/settings", handler(settings.Put))
	proxy := handler(NewProxy(cfg.Hostname, cfg.Log).Forward)
	mux.Handle("GET /fly/proxy", proxy)
	mux.Handle("POST /fly/proxy", proxy)
	mux.Handle("GET /fly/socket", NewRelay(net.JoinHostPort("", port(cfg.Core)), ":443"))
	return mux
}

func port(u *url.URL) string {
	if p := u.Port(); p != "" {
		return p
	}
	return map[string]string{"http": "80", "https": "443"}[u.Scheme]
}

type refusal struct {
	status int
	error
}

type handler func(w http.ResponseWriter, r *http.Request) error

func (h handler) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	err := h(w, r)
	if err == nil {
		return
	}
	status := http.StatusInternalServerError
	var refused refusal
	if errors.As(err, &refused) {
		status = refused.status
	}
	writeJSON(w, status, map[string]string{"error": err.Error()})
}

func refuse(status int, why string) error { return refusal{status: status, error: errors.New(why)} }

func writeJSON(w http.ResponseWriter, status int, v any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(v)
}
