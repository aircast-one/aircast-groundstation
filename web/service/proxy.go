package main

import (
	"context"
	"io"
	"log/slog"
	"net"
	"net/http"
	"net/url"
	"strings"
	"time"
)

const (
	ProxyTarget  = "Aircast-Target"
	proxyLimit   = 64 << 20
	proxyTimeout = 5 * time.Minute
)

var (
	proxiedRequestHeaders  = []string{"Accept", "Authorization", "Content-Type", "Range", "User-Agent"}
	proxiedResponseHeaders = []string{"Cache-Control", "Content-Encoding", "Content-Length", "Content-Range", "Content-Type", "ETag", "Last-Modified"}
)

type Proxy struct {
	log    *slog.Logger
	client *http.Client
}

func NewProxy(hostname func() (string, error), log *slog.Logger) *Proxy {
	transport := http.DefaultTransport.(*http.Transport).Clone()
	transport.DisableCompression = true
	dial := transport.DialContext
	transport.DialContext = func(ctx context.Context, network, address string) (net.Conn, error) {
		return dial(ctx, network, ownAddress(hostname, address))
	}
	return &Proxy{log: log, client: &http.Client{Timeout: proxyTimeout, Transport: transport}}
}

func ownAddress(hostname func() (string, error), address string) string {
	host, port, err := net.SplitHostPort(address)
	if err != nil {
		return address
	}
	name, err := hostname()
	if err != nil || !strings.EqualFold(host, name+".local") {
		return address
	}
	return net.JoinHostPort("127.0.0.1", port)
}

func (p *Proxy) Forward(w http.ResponseWriter, r *http.Request) error {
	target, err := url.Parse(r.Header.Get(ProxyTarget))
	if err != nil || (target.Scheme != "http" && target.Scheme != "https") || target.Host == "" {
		return refuse(http.StatusBadRequest, ProxyTarget+" must be an http or https address")
	}
	out, err := http.NewRequestWithContext(r.Context(), r.Method, target.String(), http.MaxBytesReader(w, r.Body, proxyLimit)) //nolint:gosec // G704: reaching the host the page names is this proxy's job; aircastd lets only same-origin pages get here
	if err != nil {
		return refuse(http.StatusBadRequest, err.Error())
	}
	out.ContentLength = r.ContentLength
	for _, header := range proxiedRequestHeaders {
		if value := r.Header.Get(header); value != "" {
			out.Header.Set(header, value)
		}
	}
	out.Header.Set(forwardedFor, visitor(r))
	resp, err := p.client.Do(out) //nolint:gosec // G704: same reason as the request above
	if err != nil {
		p.log.Warn("the proxy could not reach a host", "host", target.Host, "err", err)
		http.Error(w, "could not reach "+target.Host, http.StatusBadGateway)
		return nil
	}
	defer func() { _ = resp.Body.Close() }()
	for _, header := range proxiedResponseHeaders {
		if value := resp.Header.Get(header); value != "" {
			w.Header().Set(header, value)
		}
	}
	w.WriteHeader(resp.StatusCode)
	streamed(w, resp.Body)
	return nil
}

func streamed(w http.ResponseWriter, body io.Reader) {
	flush := http.NewResponseController(w)
	buf := make([]byte, 32<<10)
	for {
		n, err := body.Read(buf)
		if n > 0 {
			if _, werr := w.Write(buf[:n]); werr != nil {
				return
			}
			_ = flush.Flush()
		}
		if err != nil {
			return
		}
	}
}
