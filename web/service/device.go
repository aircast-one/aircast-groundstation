package main

import (
	"context"
	"encoding/json"
	"fmt"
	"io"
	"log/slog"
	"maps"
	"net"
	"net/http"
	"net/http/httputil"
	"net/url"
	"slices"
	"strings"
	"time"
)

const (
	hostedApp      = "https://fly.aircast.one"
	farHeader      = "Aircast-Far"
	forwardedFor   = "X-Forwarded-For"
	forwardedProto = "X-Forwarded-Proto"
	webrtcPort     = "8889"
	mavlinkPath    = "/fly/mavlink"
	coreTimeout    = 5 * time.Second
	coreLimit      = 4 << 20
)

type Device struct {
	hostname func() (string, error)
	core     *url.URL
	log      *slog.Logger
}

type deviceInfo struct {
	Name    string         `json:"name"`
	Cameras []deviceCamera `json:"cameras"`
	App     string         `json:"app,omitempty"`
}

type deviceCamera struct {
	Name string `json:"name"`
	URL  string `json:"url"`
}

func NewDevice(hostname func() (string, error), core *url.URL, log *slog.Logger) *Device {
	return &Device{hostname: hostname, core: core, log: log}
}

func (d *Device) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	name, err := d.hostname()
	if err != nil {
		name = ""
	}
	names, trusted, err := d.cameras(r.Context())
	if err != nil {
		d.log.Warn("could not read the cameras from aircastd", "err", err)
	}
	cameras := make([]deviceCamera, len(names))
	for i, n := range names {
		cameras[i] = deviceCamera{Name: n, URL: cameraURL(r, n)}
	}
	app := ""
	if trusted && r.Header.Get(farHeader) != "" {
		app = hostedApp
	}
	w.Header().Set("Cache-Control", revalidate)
	writeJSON(w, http.StatusOK, deviceInfo{Name: name, Cameras: cameras, App: app})
}

func (d *Device) cameras(ctx context.Context) (names []string, trustsHostedApp bool, err error) {
	ctx, cancel := context.WithTimeout(ctx, coreTimeout)
	defer cancel()
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, d.core.JoinPath("/api/v1/settings/media").String(), nil)
	if err != nil {
		return nil, false, err
	}
	req.Header.Set("Origin", hostedApp)
	resp, err := http.DefaultClient.Do(req) //nolint:gosec // G704: aircastd on this device
	if err != nil {
		return nil, false, err
	}
	defer func() { _ = resp.Body.Close() }()
	if resp.StatusCode != http.StatusOK {
		return nil, false, fmt.Errorf("aircastd answered %s", resp.Status)
	}
	var media struct {
		Paths map[string]json.RawMessage `json:"paths"`
	}
	if err := json.NewDecoder(io.LimitReader(resp.Body, coreLimit)).Decode(&media); err != nil {
		return nil, false, err
	}
	names = slices.DeleteFunc(slices.Sorted(maps.Keys(media.Paths)), catchAll)
	return names, resp.Header.Get("Access-Control-Allow-Origin") == hostedApp, nil
}

func catchAll(path string) bool {
	return path == "all" || path == "all_others" || strings.HasPrefix(path, "~")
}

func cameraURL(r *http.Request, name string) string {
	return addressUsed(r).cameras + url.PathEscape(name) + "/whep"
}

type address struct {
	page, mavlink, cameras string
}

func addressUsed(r *http.Request) address {
	if r.Header.Get(forwardedProto) == "https" {
		return address{page: "https://" + r.Host, mavlink: "wss://" + r.Host + mavlinkPath, cameras: "https://" + r.Host + "/media/"}
	}
	return address{page: "http://" + r.Host, mavlink: "ws://" + r.Host + mavlinkPath, cameras: "http://" + net.JoinHostPort(hostOnly(r.Host), webrtcPort) + "/"}
}

func hostOnly(hostport string) string {
	host, _, err := net.SplitHostPort(hostport)
	if err != nil {
		host = hostport
	}
	return strings.Trim(host, "[]")
}

func mavlink(core *url.URL) http.Handler {
	return &httputil.ReverseProxy{
		Rewrite: func(r *httputil.ProxyRequest) {
			r.SetURL(core)
			r.Out.URL.Path = "/api/v1/telemetry/mavlink"
			r.Out.Host = r.In.Host
			r.Out.Header.Set(forwardedFor, visitor(r.In))
		},
		ErrorHandler: func(w http.ResponseWriter, _ *http.Request, _ error) {
			http.Error(w, "telemetry is not running on this device", http.StatusBadGateway)
		},
	}
}

func visitor(r *http.Request) string {
	if from := r.Header.Get(forwardedFor); from != "" {
		return from
	}
	return "unknown"
}
