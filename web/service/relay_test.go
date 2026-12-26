package main

import (
	"bufio"
	"bytes"
	"context"
	"errors"
	"net"
	"net/http"
	"net/http/httptest"
	"net/url"
	"strings"
	"testing"
	"time"

	"github.com/coder/websocket"
)

func relaySocket(t *testing.T, query url.Values) *websocket.Conn {
	t.Helper()
	return relaySocketOn(t, NewRelay(), query)
}

func relaySocketOn(t *testing.T, relay *Relay, query url.Values) *websocket.Conn {
	t.Helper()
	srv := httptest.NewServer(relay)
	t.Cleanup(srv.Close)
	ws, resp, err := websocket.Dial(t.Context(), "ws"+strings.TrimPrefix(srv.URL, "http")+"/fly/socket?"+query.Encode(), nil)
	if resp != nil && resp.Body != nil {
		_ = resp.Body.Close()
	}
	if err != nil {
		t.Fatalf("dial relay: %v", err)
	}
	t.Cleanup(func() { _ = ws.CloseNow() })
	return ws
}

func TestTheRelayCarriesBytesBothWaysToATCPHost(t *testing.T) {
	ln, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = ln.Close() })
	go func() {
		conn, acceptErr := ln.Accept()
		if acceptErr != nil {
			return
		}
		buf := make([]byte, 64)
		n, _ := conn.Read(buf)
		_, _ = conn.Write(bytes.ToUpper(buf[:n]))
	}()

	ws := relaySocket(t, url.Values{"tcp": {ln.Addr().String()}})
	if err = ws.Write(t.Context(), websocket.MessageBinary, []byte("$gpgga")); err != nil {
		t.Fatal(err)
	}
	_, got, err := ws.Read(t.Context())
	if err != nil || string(got) != "$GPGGA" {
		t.Fatalf("read %q, %v; want the host's reply", got, err)
	}
}

func TestTheRelaySendsDatagramsToItsTargetsAndHearsTheirReplies(t *testing.T) {
	target, err := net.ListenPacket("udp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = target.Close() })

	ws := relaySocket(t, url.Values{"udp": {"0"}, "to": {target.LocalAddr().String()}})
	if err = ws.Write(t.Context(), websocket.MessageBinary, []byte("heartbeat")); err != nil {
		t.Fatal(err)
	}
	buf := make([]byte, 64)
	_ = target.SetReadDeadline(time.Now().Add(5 * time.Second))
	n, from, err := target.ReadFrom(buf)
	if err != nil || string(buf[:n]) != "heartbeat" {
		t.Fatalf("target got %q, %v", buf[:n], err)
	}
	if _, err = target.WriteTo([]byte("ack"), from); err != nil {
		t.Fatal(err)
	}
	_, got, err := ws.Read(t.Context())
	if err != nil || string(got) != "ack" {
		t.Fatalf("browser got %q, %v; want the target's reply", got, err)
	}
}

func TestTheRelayAnswersAnyoneWhoSendsToItsListeningPort(t *testing.T) {
	relay := NewRelay()
	listening := make(chan net.Addr, 1)
	listen := relay.listen
	relay.listen = func(ctx context.Context, network, address string) (net.PacketConn, error) {
		pc, err := listen(ctx, network, "127.0.0.1:0")
		if err == nil {
			listening <- pc.LocalAddr()
		}
		return pc, err
	}
	ws := relaySocketOn(t, relay, url.Values{"udp": {"14550"}})
	vehicle, err := net.Dial("udp", (<-listening).String())
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = vehicle.Close() })

	if _, err = vehicle.Write([]byte("from vehicle")); err != nil {
		t.Fatal(err)
	}
	_, got, err := ws.Read(t.Context())
	if err != nil || string(got) != "from vehicle" {
		t.Fatalf("browser got %q, %v", got, err)
	}
	if err = ws.Write(t.Context(), websocket.MessageBinary, []byte("to vehicle")); err != nil {
		t.Fatal(err)
	}
	buf := make([]byte, 64)
	_ = vehicle.SetReadDeadline(time.Now().Add(5 * time.Second))
	n, err := vehicle.Read(buf)
	if err != nil || string(buf[:n]) != "to vehicle" {
		t.Fatalf("vehicle got %q, %v", buf[:n], err)
	}
}

func TestTheRelayClosesWithTheReasonWhenTheHostCannotBeReached(t *testing.T) {
	ln, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	closed := ln.Addr().String()
	_ = ln.Close()

	ws := relaySocket(t, url.Values{"tcp": {closed}})
	_, _, err = ws.Read(t.Context())
	var ce websocket.CloseError
	if !errors.As(err, &ce) || ce.Code != relayFailed || !strings.Contains(ce.Reason, "refused") {
		t.Fatalf("closed with %v; want code 4000 naming the refusal", err)
	}
}

func TestTheRelayRefusesPagesFromAnotherSite(t *testing.T) {
	srv := httptest.NewServer(NewRelay())
	t.Cleanup(srv.Close)
	_, resp, err := websocket.Dial(t.Context(), "ws"+strings.TrimPrefix(srv.URL, "http")+"/fly/socket?tcp=127.0.0.1:1", &websocket.DialOptions{
		HTTPHeader: http.Header{"Origin": {"https://evil.example"}},
	})
	if resp != nil && resp.Body != nil {
		_ = resp.Body.Close()
	}
	if err == nil || resp == nil || resp.StatusCode != http.StatusForbidden {
		t.Fatalf("cross-site dial = %v, %v; want 403", resp, err)
	}
}

func TestTheRelayNeedsExactlyOneAddress(t *testing.T) {
	for _, query := range []string{"", "tcp=a:1&udp=2", "tcp=a:1&tls=a:2"} {
		w := httptest.NewRecorder()
		NewRelay().ServeHTTP(w, httptest.NewRequest(http.MethodGet, "/fly/socket?"+query, nil))
		if w.Code != http.StatusBadRequest {
			t.Errorf("?%s answered %d, want 400", query, w.Code)
		}
	}
}

func TestTheRelayReachesATLSCasterOnlyWhenItsCertificateIsTrustedOrAccepted(t *testing.T) {
	caster := httptest.NewUnstartedServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		_, _ = w.Write([]byte("SOURCETABLE"))
	}))
	caster.StartTLS()
	t.Cleanup(caster.Close)
	address := strings.TrimPrefix(caster.URL, "https://")

	refused := relaySocket(t, url.Values{"tls": {address}})
	_, _, err := refused.Read(t.Context())
	var ce websocket.CloseError
	if !errors.As(err, &ce) || ce.Code != relayFailed || !strings.Contains(ce.Reason, "certificate") {
		t.Fatalf("an untrusted caster closed with %v; want the certificate refusal", err)
	}

	accepted := relaySocket(t, url.Values{"tls": {address}, "selfsigned": {"1"}})
	if err := accepted.Write(t.Context(), websocket.MessageBinary, []byte("GET / HTTP/1.0\r\n\r\n")); err != nil {
		t.Fatal(err)
	}
	var answer bytes.Buffer
	for !strings.Contains(answer.String(), "SOURCETABLE") {
		_, got, err := accepted.Read(t.Context())
		if err != nil {
			t.Fatalf("after %q: %v", answer.String(), err)
		}
		answer.Write(got)
	}
	if status, _ := bufio.NewReader(&answer).ReadString('\n'); !strings.HasPrefix(status, "HTTP/1.0 200") {
		t.Errorf("caster answered %q", status)
	}
}

func TestTheRelayDoesNotLeadBackToAircastd(t *testing.T) {
	own := httptest.NewServer(http.NotFoundHandler())
	t.Cleanup(own.Close)
	_, port, _ := net.SplitHostPort(own.Listener.Addr().String())

	ws := relaySocketOn(t, NewRelay(":"+port), url.Values{"tcp": {"localhost:" + port}})
	_, _, err := ws.Read(t.Context())
	var closed websocket.CloseError
	if !errors.As(err, &closed) || closed.Reason != errRelayToSelf.Error() {
		t.Fatalf("read = %v, want the relay to refuse", err)
	}
}
