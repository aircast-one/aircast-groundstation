aircast_tokens := "8c85a9aca6f88520fb3b79db15f7bdd84a0b594e"

# Default: show available commands
default:
    @just --list --unsorted

# Run pre-commit checks
lint:
    pre-commit run --all-files

# Write the Android head's Gradle settings and open Android Studio
android:
    ./tools/android/studio.py
    if [ -d "/Applications/Android Studio.app" ]; then open -a "Android Studio" android; else echo "Android Studio is not installed; open the android/ folder in it once it is"; fi

# Run the Android head's Kotlin unit tests
android-checks:
    ./tools/android/studio.py
    ./tools/android/gradle.sh :app:testCoreDebugUnitTest :map:test

# Fetch the pinned iOS dependencies, generate the Xcode project and open it
ios:
    ./ios/fetch-deps.sh
    cd ios && xcodegen generate
    open ios/Aircast.xcodeproj

# Build the iOS head for the simulator and run its unit tests
ios-checks:
    ./ios/fetch-deps.sh
    cd ios && xcodegen generate
    cd ios && xcodebuild -project Aircast.xcodeproj -scheme Aircast -destination 'platform=iOS Simulator,name=iPhone 17 Pro' -derivedDataPath {{justfile_directory()}}/build-ios/dd test

# Build the core for the browser and run the web head at http://localhost:8800, or with hot reload against DEVICE's aircastd at http://localhost:8801
web DEVICE=env("AIRCAST_DEVICE", ""):
    ./web/build-core.sh
    cd web && { [ node_modules/.package-lock.json -nt package-lock.json ] || npm ci; }
    @[ -z "{{DEVICE}}" ] || echo "device.json, mavlink, socket, files and proxy go to {{DEVICE}}"
    cd web && QGC_WEB_DEVICE="{{DEVICE}}" npx vite

# Build the web head and install it on DEVICE's aircastd at http://DEVICE/fly/
[no-exit-message]
device DEVICE=env("AIRCAST_DEVICE", ""):
    @./web/scripts/device.sh "{{DEVICE}}"

# Run the desktop head: the web UI in a native window over the native core, with hot reload
desktop:
    cd web && { [ node_modules/.package-lock.json -nt package-lock.json ] || npm ci; }
    cd web && npx tauri dev

# Bundle the desktop head for this machine: Aircast.app on macOS, a setup .exe on Windows
desktop-bundle:
    ./web/build-core.sh
    cd web && npm ci && npx tauri build

# Compile the desktop app's macOS icon from its Icon Composer source (needs Xcode 26 or newer)
desktop-icon:
    #!/usr/bin/env bash
    set -euo pipefail
    out=$(mktemp -d)
    xcrun actool web/src-tauri/icons/AppIcon.icon --compile "$out" --app-icon AppIcon --include-all-app-icons --enable-on-demand-resources NO --development-region en --target-device mac --platform macosx --minimum-deployment-target 11.0 --output-partial-info-plist "$out/info.plist" < /dev/null > /dev/null
    cp "$out/Assets.car" web/src-tauri/icons/Assets.car
    cp "$out/AppIcon.icns" web/src-tauri/icons/icon.icns
    rm -rf "$out"

# Type-check, unit-test and bundle the web head
web-checks:
    ./web/build-core.sh
    cd web && npm ci && npm run check

# Regenerate the Android, iOS and web colour schemes from the pinned aircast-tokens commit
tokens:
    GOWORK=off go run github.com/aircast-one/aircast-tokens/cmd/aircast-tokens@{{aircast_tokens}} -format kotlin -package one.aircast.map > android/map/src/main/java/one/aircast/map/AircastTokens.kt
    GOWORK=off go run github.com/aircast-one/aircast-tokens/cmd/aircast-tokens@{{aircast_tokens}} -format swift > ios/Sources/Theme/AircastTokens.swift
    GOWORK=off go run github.com/aircast-one/aircast-tokens/cmd/aircast-tokens@{{aircast_tokens}} -format material-css > web/src/theme/AircastTokens.css
