<p align="center">
  <img src="web/public/icon-192.png" alt="Aircast app icon" width="96">
</p>

<h1 align="center">Aircast Ground Station</h1>

<p align="center">
  <b>The ground station you can make your own.</b><br>
  Fly and plan ArduPilot and PX4 aircraft from a phone, a laptop or a browser tab. It is free, open source, and built from modules you can remove or replace.
</p>

<p align="center">
  <a href="https://github.com/aircast-one/aircast-groundstation/releases"><img src="https://img.shields.io/badge/Download-Android%20%C2%B7%20macOS%20%C2%B7%20Windows-2563eb?style=for-the-badge" alt="Download for Android, macOS and Windows"></a>
  <a href="https://fly.aircast.one/?utm_source=github&utm_medium=readme&utm_campaign=aircast-groundstation&utm_content=button-browser"><img src="https://img.shields.io/badge/Open%20in%20your%20browser-no%20install-f97316?style=for-the-badge" alt="Open in your browser, no install"></a>
  <a href="#build-with-your-own-modules"><img src="https://img.shields.io/badge/Make%20it%20yours-modules-111827?style=for-the-badge" alt="Make it yours with modules"></a>
</p>

<p align="center">
  <a href="https://github.com/aircast-one/aircast-groundstation/releases"><img src="https://img.shields.io/github/v/release/aircast-one/aircast-groundstation?include_prereleases&filter=aircast-v*&label=latest%20beta" alt="Latest beta"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-Apache%202.0%20%2B%20branding%20terms-blue" alt="Apache 2.0 with branding terms"></a>
  <img src="https://img.shields.io/badge/autopilots-ArduPilot%20%7C%20PX4-brightgreen" alt="ArduPilot and PX4">
  <img src="https://img.shields.io/badge/core-Rust-b7410e" alt="Rust flight core">
</p>

<p align="center">
  <a href="https://aircast.one/?utm_source=github&utm_medium=readme&utm_campaign=aircast-groundstation&utm_content=nav-site"><b>aircast.one</b></a> ·
  <a href="https://aircast.one/docs/fly/aircast-ground-station?utm_source=github&utm_medium=readme&utm_campaign=aircast-groundstation&utm_content=nav-docs">Docs</a> ·
  <a href="https://aircast.one/extensions?utm_source=github&utm_medium=readme&utm_campaign=aircast-groundstation&utm_content=nav-extensions">Extension store</a> ·
  <a href="https://aircast.one/drone-makers?utm_source=github&utm_medium=readme&utm_campaign=aircast-groundstation&utm_content=nav-makers">For drone makers</a> ·
  <a href="https://aircast.one/contact?utm_source=github&utm_medium=readme&utm_campaign=aircast-groundstation&utm_content=nav-contact">Ask a question</a>
</p>

<p align="center">
  <img src=".github/readme/tablet-mission.jpg" alt="Aircast Ground Station flying a mission over a satellite map: the route, the aircraft near waypoint 7 of 8, nearby air traffic, and Pause, Return and Land buttons" width="820">
</p>

> **No drone yet?** Open the app, go to Fly → **Add a link** → **Simulated vehicle**, and you can fly a built-in aircraft without any hardware.

## What it does

It is a complete ground station as it ships. When your aircraft needs something it does not have, you change the app yourself.

### Fly

Slide to take off and watch the climb on the map. Nearby aircraft from ADS-B are drawn with their distance, and the app warns you when one gets close. This clip is the simulated vehicle, recorded in a browser.

<p align="center">
  <img src=".github/readme/clip-takeoff.webp" alt="Clip: the pilot slides to take off, the copter climbs to 50 m on the satellite map and three nearby aircraft move across it" width="720">
</p>

### Plan, see and set up

<table>
<tr>
<td width="50%" valign="top">
<img src=".github/readme/feature-plan.jpg" alt="Mission plan: six waypoints on a satellite map with altitude, speed and the item list">
<br>
<b>Plan a mission</b><br>
Click the map to add waypoints, then set altitude, speed and actions for each. Takeoff, return, patterns and payload drops are one button each.
</td>
<td width="50%" valign="top">
<img src=".github/readme/feature-rally.jpg" alt="Plan view in Rally mode with a rally point and its coordinates">
<br>
<b>Geofence and rally points</b><br>
Draw a polygon or circle fence and place rally points on the same map as the mission.
</td>
</tr>
<tr>
<td width="50%" valign="top">
<img src=".github/readme/feature-map3d.jpg" alt="3D map with buildings, the aircraft at 50 m and a line down to its ground position">
<br>
<b>3D map</b><br>
Terrain and buildings around the aircraft, with its height drawn as a line to the ground.
</td>
<td width="50%" valign="top">
<img src=".github/readme/feature-synthetic.jpg" alt="Synthetic view: the city ahead drawn in 3D behind pitch and altitude ladders">
<br>
<b>Synthetic view</b><br>
When a camera has no picture, the app draws the view ahead from terrain and buildings, so you still see where the nose points.
</td>
</tr>
<tr>
<td width="50%" valign="top">
<img src=".github/readme/feature-setup.jpg" alt="Setup: frame type picker for an ArduPilot quadcopter, with sensors, radio, flight modes and failsafes in the list">
<br>
<b>Set up the aircraft</b><br>
Frame, sensors, radio, flight modes, power and failsafes for ArduPilot and PX4, without opening another program.
</td>
<td width="50%" valign="top">
<img src=".github/readme/feature-inspector.jpg" alt="MAVLink inspector listing messages by system and component with their rates">
<br>
<b>MAVLink inspector</b><br>
Every message the aircraft sends, with its rate and field values, filtered by system and component. Console, vibration and flight logs sit next to it.
</td>
</tr>
<tr>
<td width="50%" valign="top">
<img src=".github/readme/feature-cameras.jpg" alt="Camera settings: video fit, a backup camera, recording format and the list of video sources">
<br>
<b>Every camera at once</b><br>
Add any number of cameras over RTSP, WebRTC (WHEP), UDP or TCP and watch several side by side. When you switch the main camera the other streams keep playing, so nothing reconnects.
</td>
<td width="50%" valign="top">
<img src=".github/readme/feature-links.jpg" alt="Add a link: network, USB telemetry radio, Aircast Cloud, RC transmitter, flight log replay and simulated vehicle">
<br>
<b>Any link</b><br>
USB telemetry radio, UDP, TCP or a network bridge. You can also replay a flight log or fly a simulated vehicle. 4G and Starlink work too if you want the range.
</td>
</tr>
</table>

### The same app everywhere

It runs on Android, macOS, Windows, iPhone, iPad and in a browser. All of them share one Rust flight core, so they behave the same.

<p align="center">
  <img src=".github/readme/tablet-synthetic.jpg" alt="iPad: synthetic 3D view of terrain and buildings ahead of the aircraft, with a small map in the corner" width="400">
  <img src=".github/readme/beta-android-fly.jpg" alt="Android phone: synthetic 3D view above the map with heading and speed readouts and a Take off button" width="126">
  <img src=".github/readme/beta-android-plan.jpg" alt="Android phone, Plan view: mission, fence and rally tabs over the map with altitude and speed in a bottom sheet" width="126">
</p>

### Make it yours

Each feature is a module, and `modules.txt` lists the ones compiled into the app:

```text
aircastcloud
gcsbattery
geotag
gpsresilience
inspector
map3d
packetradio
routerecorder
traffic
viewer3d
```

Delete a line to leave a module out, or add the path of your own. [`examples/hello`](examples/hello) is a module to copy, and [Build with your own modules](#build-with-your-own-modules) has the details.

| | |
| --- | --- |
| **Free to change** | Fork the app and fit it to your aircraft at no cost, or host the web app on your own server. The Aircast name and logo stay in the app. To ship it under your own brand, [ask about a licence](https://aircast.one/drone-makers?utm_source=github&utm_medium=readme&utm_campaign=aircast-groundstation&utm_content=features-brand). |
| **Scriptable** | A local API and an MCP server let tests, CI and AI assistants drive the app. Both are off until you turn them on, and neither can send flight commands. |

## Get it

The app is in beta.

| Device | How to get it | Notes |
| --- | --- | --- |
| **Any browser** | [fly.aircast.one](https://fly.aircast.one/?utm_source=github&utm_medium=readme&utm_campaign=aircast-groundstation&utm_content=get-browser) | Runs without installing anything |
| **Android 9 or newer** | [Google Play beta](https://aircast.one/android-beta?utm_source=github&utm_medium=readme&utm_campaign=aircast-groundstation&utm_content=get-android) or `AircastAndroidCore-<version>.apk` from [Releases](https://github.com/aircast-one/aircast-groundstation/releases) | arm64; the APK is the same app as Google Play |
| **iPhone and iPad** | [TestFlight beta](https://aircast.one/ios-beta?utm_source=github&utm_medium=readme&utm_campaign=aircast-groundstation&utm_content=get-ios) | |
| **macOS on Apple silicon** | `AircastQGCNative-<version>.dmg` from [Releases](https://github.com/aircast-one/aircast-groundstation/releases) | Signed and notarized by Apple |
| **Windows 10/11 x64** | `AircastQGCNative-<version>-windows-x64-setup.exe` from [Releases](https://github.com/aircast-one/aircast-groundstation/releases) | Installs for one user without admin rights |
| **Windows 11 ARM64** | `AircastQGCNative-<version>-windows-arm64-setup.exe` from [Releases](https://github.com/aircast-one/aircast-groundstation/releases) | Snapdragon and other ARM laptops |

The [ground station guide](https://aircast.one/docs/fly/aircast-ground-station?utm_source=github&utm_medium=readme&utm_campaign=aircast-groundstation&utm_content=get-guide) on aircast.one walks through each screen. Every file ships with a `.sha256` checksum. See the [release notes](https://github.com/aircast-one/aircast-groundstation/releases) for what changed in each version.

## Ground Station or QGroundControl?

This app grew out of [QGroundControl](https://github.com/mavlink/qgroundcontrol), and QGroundControl is still the right choice for many pilots.

| | Aircast Ground Station | QGroundControl |
| --- | --- | --- |
| Made with | Rust core, native and web apps | C++ and Qt |
| Cameras on screen | Any number, side by side | One |
| WebRTC (WHEP) video | Yes | No |
| Runs in a browser | Yes, and you can host it yourself | No |
| Leave a feature out of your build | Delete a line in `modules.txt` | A custom C++ build |
| Maturity | Beta | Stable, years in the field |

If you need a stable app today, [Aircast QGC 5.5](https://github.com/aircast-one/qgroundcontrol/releases/latest) is our QGroundControl build with multi-camera and WHEP video, and it sets itself up from an Aircast drone the same way.

## Optional: fly beyond radio range with Aircast

You do not need any of this to use the app. It is here for when a radio link stops being enough.

[**Aircast**](https://aircast.one/?utm_source=github&utm_medium=readme&utm_campaign=aircast-groundstation&utm_content=aircast-home) is free software for a small computer on your drone, such as a Raspberry Pi. It sends live video and telemetry over 4G or Starlink, and you pay only for your own hardware and SIM card. Open one link from the drone and this app adds every camera and the telemetry link, so you never type an IP address.

| If you want to | Start here |
| --- | --- |
| Build it this weekend | [Build your own 4G drone camera for free with a Raspberry Pi](https://aircast.one/blog/build-your-own-4g-drone-for-free?utm_source=github&utm_medium=readme&utm_campaign=aircast-groundstation&utm_content=aircast-guide) |
| See the parts list first | [What you need](https://aircast.one/docs/start/what-you-need?utm_source=github&utm_medium=readme&utm_campaign=aircast-groundstation&utm_content=aircast-parts) |
| Add a gimbal, detection or a VPN | [Extension store](https://aircast.one/extensions?utm_source=github&utm_medium=readme&utm_campaign=aircast-groundstation&utm_content=aircast-extensions) |
| Put it on drones you sell | [Aircast for drone makers](https://aircast.one/drone-makers?utm_source=github&utm_medium=readme&utm_campaign=aircast-groundstation&utm_content=aircast-makers) |
| Ask before you start | [Message Pavlo](https://aircast.one/contact?utm_source=github&utm_medium=readme&utm_campaign=aircast-groundstation&utm_content=aircast-contact) directly; the author of this app answers |

## Star it

If the app is useful to you, star this repository. Stars are how other pilots find it. Flight news and new guides are on the [Aircast blog](https://aircast.one/blog?utm_source=github&utm_medium=readme&utm_campaign=aircast-groundstation&utm_content=star-blog).

## Build it yourself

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

The app is now at `http://localhost:8080`. A drone accepts only fly.aircast.one until you add your address to it, and your address needs HTTPS. [**Run the web ground station on your own server**](https://aircast.one/docs/fly/self-host?utm_source=github&utm_medium=readme&utm_campaign=aircast-groundstation&utm_content=selfhost-docs) has all the steps.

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
- [QGroundControl license](https://github.com/mavlink/qgroundcontrol/blob/master/.github/COPYING.md)

QGroundControl is open source under a dual Apache 2.0 / GPLv3 license, and the parts of this app that come from it are used under Apache 2.0. Aircast Ground Station itself is under the Apache License 2.0 with additional branding terms: see [LICENSE](LICENSE) and the [summary](.github/COPYING.md).
