# AGENTS.md

Instructions for AI coding agents working on the Aircast ground station.

## Layout

```text
groundstation/   Rust flight core: MAVLink, vehicles, plans, settings, video, maps
  assets/        data files the core bundles (fact metadata, parameters, icons)
  bridge/        C ABI headers the native heads link against, plus the GStreamer and wfb glue
  tests/fixtures shared test fixtures
web/             web app; web/src-tauri is the desktop app for macOS and Windows
web/service/     the drone's side of the web app: a Go service that aircastd forwards /fly/ to
android/         Android app (Kotlin + Compose, flavor `core`) over the Rust core
ios/             iOS app over the Rust core
libs/wfb/        packet radio library the Android video build links
tools/edgetx/    EdgeTX radio scripts
```

## Build and test

```bash
cd groundstation && cargo fmt --check && cargo test --locked
cd groundstation && cargo test --locked --features synthetic
just web-checks          # web typecheck, unit tests and bundle
just android-checks      # Android unit tests (writes android/qgc.properties first)
just ios-checks          # iOS simulator build and tests
just lint                # pre-commit, including actionlint and zizmor
```

The core's ArduPilot parameter tests read `.cache/CPM/ardupilotparams/main`, a clone of
`https://github.com/ArduPilot/ParameterRepository`; `QGC_APM_PARAMS_DIR` overrides the path.

## Releases

`make release.<patch|minor|major>` tags `aircast-v*`, which runs
`.github/workflows/aircast-release.yml`. Never create tags by hand.

## Commits

Conventional Commits (`feat`, `fix`, `refactor`, `chore`, `ci`, `test`, `docs`, ...).
