#!/usr/bin/env python3
from __future__ import annotations

import json
import os
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
ANDROID_DIR = ROOT / "android"
BUILD_CONFIG = ROOT / ".github" / "build-config.json"
ANDROID_ABI = "arm64-v8a"
RELEASE_TAG = re.compile(r"^aircast-v(\d+)\.(\d+)\.(\d+)")
JAVAC_VERSION = re.compile(r"javac (\d+)")
SDK_DIR_LINE = re.compile(r"^\s*sdk\.dir\s*[=:]\s*(.*)$")


def die(*lines: str) -> None:
    print("\n".join(lines), file=sys.stderr)
    sys.exit(1)


def env(name: str) -> str:
    return os.environ.get(name, "").strip()


def pinned(key: str) -> str:
    value = str(json.loads(BUILD_CONFIG.read_text())["android"].get(key, "")).strip()
    return value or die(f"{BUILD_CONFIG} has no android.{key}")


def sdk_root() -> Path:
    local = ANDROID_DIR / "local.properties"
    declared = (
        [m.group(1).strip() for m in map(SDK_DIR_LINE.match, local.read_text().splitlines()) if m]
        if local.is_file()
        else []
    )
    root = Path(
        env("ANDROID_SDK_ROOT")
        or env("ANDROID_HOME")
        or next(iter(declared), str(Path.home() / "Library/Android/sdk"))
    )
    return (
        root
        if (root / "platform-tools").is_dir()
        else die(
            f"no Android SDK at {root}",
            "set ANDROID_SDK_ROOT, or put sdk.dir in android/local.properties",
        )
    )


def check_ndk(sdk: Path, version: str) -> None:
    root = Path(env("ANDROID_NDK_ROOT") or sdk / "ndk" / version)
    if not root.is_dir():
        die(f"NDK {version} (pinned in .github/build-config.json) is not at {root}")


def java_home(version: str) -> Path:
    root = Path(env("JAVA_HOME") or f"/opt/homebrew/opt/openjdk@{version}")
    javac = (
        subprocess.run([str(root / "bin/javac"), "-version"], capture_output=True, text=True)
        if (root / "bin/javac").is_file()
        else None
    )
    found = JAVAC_VERSION.search(javac.stdout + javac.stderr) if javac else None
    installed = found.group(1) if found else ""
    return (
        root
        if installed == version
        else die(
            f"{root} is JDK {installed or 'missing'}, but .github/build-config.json pins {version}",
            f"brew install openjdk@{version}, or set JAVA_HOME to it",
        )
    )


def tagged_version() -> tuple[int, int, int]:
    tag = subprocess.run(
        ["git", "-C", str(ROOT), "describe", "--tags", "--abbrev=0", "--match", "aircast-v*"],
        capture_output=True,
        text=True,
    ).stdout.strip()
    found = RELEASE_TAG.match(tag)
    return (
        (int(found.group(1)), int(found.group(2)), int(found.group(3)))
        if found
        else die(
            "no aircast-v* tag to version the build from",
            "set AIRCAST_VERSION_NAME and AIRCAST_VERSION_CODE",
        )
    )


def main() -> int:
    sdk = sdk_root()
    check_ndk(sdk, pinned("ndk_full_version"))
    java = java_home(pinned("java_version"))
    major, minor, patch = tagged_version()
    settings = {
        "versionName": env("AIRCAST_VERSION_NAME") or f"{major}.{minor}.{patch}",
        "versionCode": env("AIRCAST_VERSION_CODE") or str(major * 1000000 + minor * 10000 + patch),
        "abi": ANDROID_ABI,
        "javaHome": str(java),
    }
    (ANDROID_DIR / "qgc.properties").write_text("".join(f"{k}={v}\n" for k, v in settings.items()))
    print(
        f"android/qgc.properties written for {settings['versionName']} ({settings['versionCode']})"
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
