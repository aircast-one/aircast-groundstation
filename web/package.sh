#!/bin/sh
set -eu

cd "$(dirname "$0")"
VERSION="${1:?Usage: $0 <VERSION, e.g. 5.6.5> [check|publish]}"
[ -f dist/index.html ] || { echo "No web build in web/dist; run npm run build first." >&2; exit 1; }

rm -rf package
mkdir -p package/arm64 package/armhf
cp -R dist package/app
find package/app -type f \( -name '*.wasm' -o -name '*.js' -o -name '*.mjs' -o -name '*.css' -o -name '*.html' -o -name '*.json' -o -name '*.svg' \) -size +1k -exec gzip -9 -n -k {} +
export CGO_ENABLED=0 GOOS=linux GOWORK=off
GOARCH=arm64 go build -C service -trimpath -ldflags='-s -w' -o ../package/arm64/aircast-groundstation .
GOARCH=arm GOARM=7 go build -C service -trimpath -ldflags='-s -w' -o ../package/armhf/aircast-groundstation .
unset CGO_ENABLED GOOS
jq --arg version "$VERSION" '{id, version: $version} + .' extension.json > package/extension.json
cp icon.svg package/
go run github.com/aircast-one/aircast-cli/cmd/aircast-cli@v0.1.1-0.20261228194339-46d1c960bc27 "${2:-check}" package
