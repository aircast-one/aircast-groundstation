#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

NFPM=github.com/goreleaser/nfpm/v2/cmd/nfpm@v2.49.2
USAGE="Usage: $0 <VERSION, e.g. 5.6.5-beta.66> <OUT_DIR, absolute>"
export VERSION="${1:?$USAGE}"
OUT="${2:?$USAGE}"
[ -f dist/index.html ] || { echo "No web build in web/dist; run npm run build first." >&2; exit 1; }

WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT
export APP="$WORK/app"
cp -R dist "$APP"
find "$APP" -type f \( -name '*.wasm' -o -name '*.js' -o -name '*.mjs' -o -name '*.css' -o -name '*.html' -o -name '*.json' -o -name '*.svg' \) -size +1k -exec gzip -9 -k {} +
export SERVICE="$WORK/aircast-groundstation"
GOOS=linux GOARCH=arm64 CGO_ENABLED=0 GOWORK=off go build -C service -trimpath -ldflags="-s -w" -o "$SERVICE" .
MANIFEST="$(jq -c . debian/aircast-groundstation.json)"
export MANIFEST

go run "$NFPM" package -f debian/nfpm.yaml -p deb -t "$OUT/aircast-groundstation_${VERSION}_arm64.deb"
