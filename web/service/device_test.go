package main

import (
	"encoding/json"
	"io"
	"net/http"
	"strings"
	"testing"

	"github.com/coder/websocket"
)

const media = `{"paths":{"thermal":{"source":"publisher"},"siyi":{"source":"rtsp://user:secret@10.0.0.9"},"all_others":{},"all":{},"~^live":{}}}`

func aircastd(trusts string) http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("GET /api/v1/settings/media", func(w http.ResponseWriter, r *http.Request) {
		if r.Header.Get("Origin") == trusts {
			w.Header().Set("Access-Control-Allow-Origin", trusts)
		}
		_, _ = io.WriteString(w, media)
	})
	mux.HandleFunc("GET /api/v1/telemetry/mavlink", func(w http.ResponseWriter, r *http.Request) {
		if r.Header.Get(forwardedFor) == "" {
			w.WriteHeader(http.StatusTeapot)
			return
		}
		ws, err := websocket.Accept(w, r, nil)
		if err != nil {
			return
		}
		_ = ws.Write(r.Context(), websocket.MessageBinary, []byte("heartbeat"))
		_, _, _ = ws.Read(r.Context())
	})
	return mux
}

func deviceInfoFor(t *testing.T, core http.Handler, host string, headers map[string]string) deviceInfo {
	t.Helper()
	srv, _ := deviceServer(t, core)
	req, err := http.NewRequestWithContext(t.Context(), http.MethodGet, srv.URL+"/fly/device.json", nil)
	if err != nil {
		t.Fatal(err)
	}
	req.Host = host
	for name, value := range headers {
		req.Header.Set(name, value)
	}
	r := do(t, http.DefaultClient, req)
	if strings.Contains(r.body, "secret") {
		t.Errorf("a camera's password is in %s", r.body)
	}
	var info deviceInfo
	if err := json.Unmarshal([]byte(r.body), &info); err != nil {
		t.Fatalf("device.json %q: %v", r.body, err)
	}
	return info
}

func TestTheDeviceHandsTheBrowserEachCameraOnTheAddressItUsed(t *testing.T) {
	core := aircastd(hostedApp)
	lan := deviceInfoFor(t, core, "192.168.1.100", nil)
	if lan.Name != "falcon" || len(lan.Cameras) != 2 || lan.Cameras[0] != (deviceCamera{Name: "siyi", URL: "http://192.168.1.100:8889/siyi/whep"}) {
		t.Errorf("device on the LAN = %+v", lan)
	}
	for host, want := range map[string]string{
		"falcon.local":          "http://falcon.local:8889/thermal/whep",
		"192.168.1.100:80":      "http://192.168.1.100:8889/thermal/whep",
		"[fe80::1]:80":          "http://[fe80::1]:8889/thermal/whep",
		"[fe80::1]":             "http://[fe80::1]:8889/thermal/whep",
		"falcon.tail.ts.net:80": "http://falcon.tail.ts.net:8889/thermal/whep",
	} {
		if got := deviceInfoFor(t, core, host, nil).Cameras[1].URL; got != want {
			t.Errorf("reached as %q: camera at %q, want %q", host, got, want)
		}
	}
}

func TestAPageServedOverHttpsGetsItsCamerasOnTheSameOrigin(t *testing.T) {
	info := deviceInfoFor(t, aircastd(hostedApp), "falcon.local", map[string]string{forwardedProto: "https"})
	if want := "https://falcon.local/media/siyi/whep"; len(info.Cameras) != 2 || info.Cameras[0].URL != want {
		t.Errorf("cameras %+v, want one at %s: an http camera on an https page is blocked as mixed content", info.Cameras, want)
	}
}

func TestOnlyABrowserFarAwayIsSentToAHostedAppTheDeviceTrusts(t *testing.T) {
	far := map[string]string{farHeader: "1"}
	if got := deviceInfoFor(t, aircastd(hostedApp), "falcon", far).App; got != hostedApp {
		t.Errorf("a far browser is sent to %q, want the hosted app", got)
	}
	if got := deviceInfoFor(t, aircastd(hostedApp), "falcon", nil).App; got != "" {
		t.Errorf("a nearby browser is sent to %q, want to stay on the device", got)
	}
	if got := deviceInfoFor(t, aircastd("https://elsewhere.example.com"), "falcon", far).App; got != "" {
		t.Errorf("a far browser is sent to %q, which this device would refuse", got)
	}
}

func TestADeviceWithoutAnAnswerFromAircastdStillHasAName(t *testing.T) {
	info := deviceInfoFor(t, http.NotFoundHandler(), "falcon", nil)
	if info.Name != "falcon" || info.Cameras == nil || len(info.Cameras) != 0 {
		t.Errorf("device = %+v, want its name and an empty camera list", info)
	}
}

func TestTheVehiclesMavlinkComesFromAircastd(t *testing.T) {
	srv, _ := deviceServer(t, aircastd(hostedApp))
	address := "ws" + strings.TrimPrefix(srv.URL, "http") + "/fly/mavlink"
	dial := func(origin string) (*websocket.Conn, *http.Response, error) {
		return websocket.Dial(t.Context(), address, &websocket.DialOptions{HTTPHeader: http.Header{"Origin": {origin}}})
	}
	ws, resp, err := dial(srv.URL)
	if resp != nil && resp.Body != nil {
		_ = resp.Body.Close()
	}
	if err != nil {
		t.Fatalf("the device's own page: %v", err)
	}
	defer func() { _ = ws.CloseNow() }()
	if _, got, readErr := ws.Read(t.Context()); readErr != nil || string(got) != "heartbeat" {
		t.Fatalf("read %q, %v", got, readErr)
	}

	_, resp, err = dial("https://evil.example")
	if resp != nil && resp.Body != nil {
		_ = resp.Body.Close()
	}
	if err == nil || resp == nil || resp.StatusCode != http.StatusForbidden {
		t.Fatalf("another site's page = %v, %v; want aircastd's refusal passed on", resp, err)
	}
}
