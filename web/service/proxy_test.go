package main

import (
	"bufio"
	"io"
	"net/http"
	"net/http/httptest"
	"testing"
)

func proxyServer(t *testing.T) *httptest.Server {
	t.Helper()
	srv, _ := deviceServer(t, http.NotFoundHandler())
	return srv
}

func TestTheProxyForwardsAnUploadAndHandsBackTheAnswer(t *testing.T) {
	upstream := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		body, _ := io.ReadAll(r.Body)
		w.Header().Set("Content-Type", "text/plain")
		w.Header().Set("X-Upstream-Only", "dropped")
		w.WriteHeader(http.StatusCreated)
		_, _ = w.Write([]byte(r.Method + " " + r.URL.RequestURI() + " " + r.Header.Get("Content-Type") + " " + string(body)))
	}))
	t.Cleanup(upstream.Close)

	r := send(t, http.MethodPost, proxyServer(t).URL+"/fly/proxy", "log-bytes",
		ProxyTarget, upstream.URL+"/upload?x=1", "Content-Type", "multipart/form-data; boundary=b")
	if got := r.body; r.status != http.StatusCreated || got != "POST /upload?x=1 multipart/form-data; boundary=b log-bytes" {
		t.Errorf("answered %d %q", r.status, got)
	}
	if r.header.Get("X-Upstream-Only") != "" {
		t.Error("an upstream header outside the list came through")
	}
}

func TestTheProxyPassesCompressedAnswersThroughUntouched(t *testing.T) {
	upstream := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Encoding", "gzip")
		_, _ = w.Write([]byte("already-gzipped"))
	}))
	t.Cleanup(upstream.Close)
	req, _ := http.NewRequestWithContext(t.Context(), http.MethodGet, proxyServer(t).URL+"/fly/proxy", nil)
	req.Header.Set(ProxyTarget, upstream.URL)
	r := do(t, &http.Client{Transport: &http.Transport{DisableCompression: true}}, req)
	if r.header.Get("Content-Encoding") != "gzip" || r.body != "already-gzipped" {
		t.Errorf("got %q encoded %q", r.body, r.header.Get("Content-Encoding"))
	}
}

func TestTheProxyOnlyGoesToWebAddresses(t *testing.T) {
	srv := proxyServer(t)
	for _, target := range []string{"", "file:///etc/shadow", "gopher://x", "/relative"} {
		if r := send(t, http.MethodGet, srv.URL+"/fly/proxy", "", ProxyTarget, target); r.status != http.StatusBadRequest {
			t.Errorf("target %q = %d, want 400", target, r.status)
		}
	}
}

func TestTheProxySaysWhichHostItCouldNotReach(t *testing.T) {
	r := send(t, http.MethodGet, proxyServer(t).URL+"/fly/proxy", "", ProxyTarget, "http://127.0.0.1:1/tile.png")
	if got := r.body; r.status != http.StatusBadGateway || got != "could not reach 127.0.0.1:1\n" {
		t.Errorf("answered %d %q", r.status, got)
	}
}

func TestTheProxyHandsOnEachDetectionEventAsItArrives(t *testing.T) {
	release := make(chan struct{})
	upstream := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "text/event-stream")
		_, _ = w.Write([]byte("data: {\"boxes\":[]}\n\n"))
		w.(http.Flusher).Flush()
		<-release
	}))
	t.Cleanup(upstream.Close)
	t.Cleanup(func() { close(release) })

	srv := proxyServer(t)
	req, _ := http.NewRequestWithContext(t.Context(), http.MethodGet, srv.URL+"/fly/proxy", nil)
	req.Header.Set(ProxyTarget, upstream.URL+"/api/v1/cameras/front/detections/events")
	req.Header.Set("Accept-Encoding", "gzip")
	resp, err := (&http.Client{Transport: &http.Transport{DisableCompression: true}}).Do(req)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = resp.Body.Close() }()
	line, err := bufio.NewReader(resp.Body).ReadString('\n')
	if err != nil || line != "data: {\"boxes\":[]}\n" {
		t.Fatalf("first event %q, %v; want it before the upstream finishes", line, err)
	}
	if resp.Header.Get("Content-Encoding") == "gzip" {
		t.Error("an event stream was gzipped, which holds events back in the compressor")
	}
}

func TestTheProxyAlwaysSaysItCarriesSomeoneElsesCall(t *testing.T) {
	upstream := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		_, _ = io.WriteString(w, r.Header.Get(forwardedFor))
	}))
	t.Cleanup(upstream.Close)
	srv := proxyServer(t)

	if got := send(t, http.MethodGet, srv.URL+"/fly/proxy", "", ProxyTarget, upstream.URL, forwardedFor, "192.168.1.7").body; got != "192.168.1.7" {
		t.Errorf("the host was told the call came from %q, want the visitor", got)
	}
	if got := send(t, http.MethodGet, srv.URL+"/fly/proxy", "", ProxyTarget, upstream.URL).body; got == "" {
		t.Error("a call without a visitor's address passes for a program on the device")
	}
}
