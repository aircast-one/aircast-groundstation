# Aircast Ground Station

<p align="center">
  <a href="https://github.com/aircast-one/aircast-groundstation/releases/latest">
    <img src="https://img.shields.io/github/v/release/aircast-one/aircast-groundstation?filter=aircast-v*&label=release" alt="Latest Release">
  </a>
</p>

**Aircast Ground Station** is [Aircast](https://aircast.one)'s ground control station for drones over cellular links: an Android app and a desktop app for macOS and Windows on one Rust flight core. It grew out of [Aircast QGC](https://github.com/aircast-one/qgroundcontrol), Aircast's [QGroundControl](https://github.com/mavlink/qgroundcontrol) fork, which ships the stable 5.5 line.

---

## What Aircast adds

<p align="center">
  <img src=".github/readme/desktop-fly.jpg" alt="Aircast desktop app flying a simulated vehicle at 50 m over a satellite map, with nearby air traffic and the camera controls on the right" width="720">
</p>

- **Multiple cameras** — configure any number of video cameras in a unified camera list, mixing RTSP, WHEP/WebRTC, UDP, and TCP sources. Switch the active camera from an in-view button, or view several at once.
- **Multi-camera video UX** — draggable, resizable, collapsible picture-in-picture and per-camera video tiles; drag the instrument and telemetry panels anywhere. Layout persists across restarts.
- **Zero-restart camera switching** — switching the active camera keeps every stream playing, with no RTSP/WHEP renegotiation and no black-frame wait.
- **WHEP / WebRTC video** — low-latency WebRTC (WHEP) video source alongside the standard RTSP/UDP/TCP inputs, for cellular streaming.
- **Per-camera connection status** — live status plus decoded-frame and bitrate counters, on tiles and in camera settings.
- **Android hardware video decode** — MediaCodec hardware-accelerated decoding on Android for smoother, lower-CPU video.
- **One-tap device setup** — open `aircast-qgc://setup?host=<device>` and the app configures itself from an aircastd device: every camera (primary RTSP + extra WHEP sources) and a connected MAVLink telemetry link.
- **Debug API + MCP automation** *(opt-in, localhost only)* — a header-authenticated 127.0.0.1 API and a Model Context Protocol server for driving the app from tests, CI, and tooling. Off by default; no flight commands exposed.

See the [release notes](https://github.com/aircast-one/aircast-groundstation/releases) for what shipped in each version.

## Beta apps: Android and desktop

The 5.6 line, published as pre-releases tagged `aircast-v5.6.*`, adds two ground stations on the shared Rust flight core: **Aircast Android** (Kotlin + Compose) and the **Aircast desktop app** for macOS and Windows (a Tauri shell around the web app). Stable installers stay on the 5.5 line in [Aircast QGC](https://github.com/aircast-one/qgroundcontrol/releases/latest).

<p align="center">
  <img src=".github/readme/beta-android-fly.jpg" alt="Aircast Android: synthetic 3D view above the map with heading and speed readouts and a Take off button" width="166">
  <img src=".github/readme/beta-android-plan.jpg" alt="Aircast Android Plan view: mission, fence and rally tabs over the map with altitude and speed in a bottom sheet" width="166">
</p>

| Platform | Asset on the newest [pre-release](https://github.com/aircast-one/aircast-groundstation/releases) | Notes |
| --- | --- | --- |
| Android 9 or newer | `AircastAndroidCore-<version>.apk` | Sideload; arm64; the same app as Google Play |
| macOS on Apple silicon | `AircastQGCNative-<version>.dmg` | Signed and notarized |
| Windows 10/11 x64 | `AircastQGCNative-<version>-windows-x64-setup.exe` | Per-user install, no admin rights |
| Windows 11 ARM64 | `AircastQGCNative-<version>-windows-arm64-setup.exe` | Snapdragon and other ARM laptops |

No drone yet? Fly → **Add a link** → **Simulated vehicle** runs the whole app against a built-in vehicle.

## Download

Installers for macOS, Windows, and Android are on the [**Releases**](https://github.com/aircast-one/aircast-groundstation/releases/latest) page. Every asset ships with a `.sha256` checksum.

## Build

| Part | Where | Run it |
| --- | --- | --- |
| Rust flight core | `groundstation/` | `cd groundstation && cargo test` |
| Web app | `web/` | `just web`, `just web-checks` |
| Desktop app (Tauri) | `web/src-tauri/` | `just desktop`, `just desktop-bundle` |
| Android | `android/` | `just android`, `just android-checks` |
| iOS | `ios/` | `just ios`, `just ios-checks` |

### Run the web app on your own server

You can host the web app at your own address and reach your drones over your own VPN, without Aircast Cloud. Docker is all you need to build it:

```bash
docker build -f web/selfhost.Dockerfile -t ground-station .
docker run -d --name ground-station -p 127.0.0.1:8080:80 ground-station
```

The app is now at `http://localhost:8080`. A drone accepts only fly.aircast.one until you add your address to it, and your address needs HTTPS. [**Run the web ground station on your own server**](https://aircast.one/docs/fly/self-host?utm_source=github&utm_medium=readme&utm_campaign=aircast-groundstation) has all the steps.

### Build with your own modules

`modules.txt` lists the modules compiled into the app, one per line. Remove a line to leave that module out, then build any of the apps above.

| Module | What it adds |
| --- | --- |
| `aircastcloud` | The Aircast account: sign-in, the backup link through the Aircast relay, and video from cloud cameras |
| `gcsbattery` | The battery level of the phone, tablet or laptop in the status bar |
| `geotag` | Matches photos to a flight log and writes the position into them |
| `gpsresilience` | GPS jamming, spoofing and authentication marks in the status bar |
| `inspector` | The MAVLink inspector: live message rates, field values and charts |
| `map3d` | The 3D map: terrain and buildings around the aircraft |
| `packetradio` | Video over a wfb-ng USB Wi-Fi adapter. Not in a browser or on iOS, which cannot drive one |
| `routerecorder` | Records the flown route and opens it as a plan. Android and iOS only |
| `traffic` | Nearby aircraft from ADS-B: the map layer, the warning banner, the aircraft list and the server settings |
| `viewer3d` | The 3D view of the plan, with buildings from an OpenStreetMap file |

A module named `<name>` has one folder per part, and each is compiled only when `modules.txt` lists it:

| Part | Folder | What it exports |
| --- | --- | --- |
| Rust flight core | `groundstation/src/modules/<name>/` | `MODULE` from `mod.rs` |
| Web and desktop, if it has a web part | `web/src/modules/<name>/` | `module` from `index.ts` or `index.tsx` |
| Android | `android/modules/<name>/{main,test}/` | `module` in `one.aircast.android.modules.<name>` |
| iOS, if it has an iOS part | `ios/Modules/<name>/{Sources,Tests}/` | `<name>Module` |

Several modules can each bring a cloud link or a map view: the app offers one row or button for each.

A module can also live outside this repository. Put its path in `modules.txt` instead of a name, absolute or relative to this repository, such as `../my-modules/hello`. The folder's name is the module's name, in lower-case letters and digits, and it holds `core/`, `web/`, `android/{main,test}/` and `ios/{Sources,Tests}/`. Only `core/` is required. Copy [`examples/hello`](examples/hello) to start, and point `web/tsconfig.json` at this repository.

Releases are cut with `make release.<patch|minor|major>`, which tags `aircast-v*` and triggers the release workflow.

---

## About QGroundControl

Aircast QGC is built on *QGroundControl* (QGC), a powerful Ground Control Station for UAVs, providing full flight control and mission planning for any *MAVLink-enabled drone* running *PX4* or *ArduPilot*.

- [Official Website](http://qgroundcontrol.com)
- [User Manual](https://docs.qgroundcontrol.com/en/)
- [Developer Guide](https://dev.qgroundcontrol.com/en/)
- [Contributing to upstream](https://dev.qgroundcontrol.com/en/contribute/)
- [License](https://github.com/mavlink/qgroundcontrol/blob/master/.github/COPYING.md)

QGroundControl is open-source under a dual Apache 2.0 / GPLv3 license. Aircast QGC inherits that license; upstream contributions are welcome at [mavlink/QGroundControl](https://github.com/mavlink/qgroundcontrol).
