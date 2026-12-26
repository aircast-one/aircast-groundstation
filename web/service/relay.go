package main

import (
	"context"
	"crypto/tls"
	"errors"
	"io"
	"net"
	"net/http"
	"slices"
	"strings"
	"sync"
	"time"

	"github.com/coder/websocket"
)

const (
	relayReadLimit   = 64 << 10
	relayDialTimeout = 10 * time.Second
	relayFailed      = websocket.StatusCode(4000)
	closeReasonLimit = 123
)

type dialFunc func(ctx context.Context, network, address string) (net.Conn, error)

var errRelayToSelf = errors.New("the relay does not lead back to aircastd")

type Relay struct {
	own            []string
	dial           dialFunc
	dialTLS        dialFunc
	dialSelfSigned dialFunc
	listen         func(ctx context.Context, network, address string) (net.PacketConn, error)
}

func NewRelay(ownListenAddrs ...string) *Relay {
	dialer := &net.Dialer{Timeout: relayDialTimeout}
	verified := &tls.Dialer{NetDialer: dialer}
	selfSigned := &tls.Dialer{NetDialer: dialer, Config: &tls.Config{InsecureSkipVerify: true}} //nolint:gosec // only when the operator accepts self-signed NTRIP casters
	var lc net.ListenConfig
	return &Relay{own: ownListenAddrs, dial: dialer.DialContext, dialTLS: verified.DialContext, dialSelfSigned: selfSigned.DialContext, listen: lc.ListenPacket}
}

func (rl *Relay) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	q := r.URL.Query()
	tcp, tlsAddress, udp := q.Get("tcp"), q.Get("tls"), q.Get("udp")
	if len(slices.DeleteFunc([]string{tcp, tlsAddress, udp}, func(s string) bool { return s == "" })) != 1 {
		http.Error(w, "give one of tcp=host:port, tls=host:port or udp=port", http.StatusBadRequest)
		return
	}
	ws, err := websocket.Accept(w, r, nil)
	if err != nil {
		return
	}
	ws.SetReadLimit(relayReadLimit)
	switch {
	case tcp != "":
		err = rl.pipeStream(r.Context(), ws, rl.dial, tcp)
	case tlsAddress != "" && q.Get("selfsigned") == "1":
		err = rl.pipeStream(r.Context(), ws, rl.dialSelfSigned, tlsAddress)
	case tlsAddress != "":
		err = rl.pipeStream(r.Context(), ws, rl.dialTLS, tlsAddress)
	default:
		err = rl.pipeUDP(r.Context(), ws, udp, q["to"])
	}
	closeWith(r.Context(), ws, err)
}

func (rl *Relay) pipeStream(ctx context.Context, ws *websocket.Conn, dial dialFunc, address string) error {
	conn, err := dial(ctx, "tcp", address)
	if err != nil {
		return err
	}
	defer func() { _ = conn.Close() }()
	if rl.leadsToSelf(conn.RemoteAddr()) {
		return errRelayToSelf
	}
	return relayPipe(ctx, ws, func(b []byte) error {
		_, err := conn.Write(b)
		return err
	}, conn.Read)
}

func (rl *Relay) leadsToSelf(reached net.Addr) bool {
	host, port, err := net.SplitHostPort(reached.String())
	return err == nil && net.ParseIP(host).IsLoopback() && slices.ContainsFunc(rl.own, func(addr string) bool {
		_, own, err := net.SplitHostPort(addr)
		return err == nil && own == port
	})
}

func (rl *Relay) pipeUDP(ctx context.Context, ws *websocket.Conn, port string, to []string) error {
	peers := make([]net.Addr, 0, len(to))
	for _, address := range to {
		peer, err := net.ResolveUDPAddr("udp", address)
		if err != nil {
			return err
		}
		peers = append(peers, peer)
	}
	pc, err := rl.listen(ctx, "udp", net.JoinHostPort("", port))
	if err != nil {
		return err
	}
	defer func() { _ = pc.Close() }()
	var mu sync.Mutex
	send := func(b []byte) error {
		mu.Lock()
		targets := slices.Clone(peers)
		mu.Unlock()
		for _, peer := range targets {
			_, _ = pc.WriteTo(b, peer)
		}
		return nil
	}
	receive := func(buf []byte) (int, error) {
		n, from, err := pc.ReadFrom(buf)
		if err == nil {
			mu.Lock()
			if !slices.ContainsFunc(peers, func(p net.Addr) bool { return p.String() == from.String() }) {
				peers = append(peers, from)
			}
			mu.Unlock()
		}
		return n, err
	}
	return relayPipe(ctx, ws, send, receive)
}

func relayPipe(ctx context.Context, ws *websocket.Conn, send func([]byte) error, receive func([]byte) (int, error)) error {
	ctx, cancel := context.WithCancel(ctx)
	defer cancel()
	errs := make(chan error, 2)
	go func() {
		for {
			_, data, err := ws.Read(ctx)
			if err == nil {
				err = send(data)
			}
			if err != nil {
				errs <- err
				return
			}
		}
	}()
	go func() {
		buf := make([]byte, relayReadLimit)
		for {
			n, err := receive(buf)
			if err == nil {
				err = ws.Write(ctx, websocket.MessageBinary, buf[:n])
			}
			if err != nil {
				errs <- err
				return
			}
		}
	}()
	return <-errs
}

func closeWith(ctx context.Context, ws *websocket.Conn, err error) {
	switch {
	case websocket.CloseStatus(err) != -1:
		_ = ws.CloseNow()
	case ctx.Err() != nil:
		_ = ws.Close(websocket.StatusGoingAway, "the ground station is stopping")
	case errors.Is(err, io.EOF):
		_ = ws.Close(websocket.StatusNormalClosure, "the host closed the connection")
	default:
		_ = ws.Close(relayFailed, closeReason(err))
	}
}

func closeReason(err error) string {
	reason := err.Error()
	return strings.ToValidUTF8(reason[:min(len(reason), closeReasonLimit)], "")
}
