#!/bin/sh
set -eu

ios="$(cd "$(dirname "$0")" && pwd)"
repository="$(dirname "$ios")"
out="$ios/Vendor/Modules"
mkdir -p "$out"

listed=$(sed 's/^[[:space:]]*//; s/[[:space:]]*$//; /^$/d' "$repository/modules.txt")

core_of() {
    case "$1" in
        /*) echo "$1/core" ;;
        */*) echo "$repository/$1/core" ;;
        *) echo "$repository/groundstation/src/modules/$1" ;;
    esac
}

part_of() {
    case "$1" in
        */*) echo "Vendor/Modules/$(basename "$1")" ;;
        *) echo "Modules/$1" ;;
    esac
}

each() {
    echo "$listed" | while IFS= read -r line; do
        if [ -n "$line" ] && [ -d "$ios/$(part_of "$line")/$1" ]; then "$2" "$line" "$(part_of "$line")/$1"; fi
    done
}

check() {
    echo "$listed" | while IFS= read -r line; do
        [ -z "$line" ] || [ -d "$(core_of "$line")" ] || { echo "modules.txt names $line, but there is no $(core_of "$line")" >&2; exit 1; }
    done
}

installed() { echo "    $(basename "$1")Module,"; }

link() {
    find "$out" -type l -delete
    echo "$listed" | while IFS= read -r line; do
        case "$line" in */*) ln -s "$(dirname "$(core_of "$line")")/ios" "$ios/$(part_of "$line")" ;; esac
    done
}

source_path() { echo "      - path: $2"; }

check
link

{
    echo "let MODULES: [AppModule] = ["
    each Sources installed
    echo "]"
} > "$out/Installed.swift"

{
    echo "targets:"
    echo "  Aircast:"
    echo "    sources:"
    echo "      - path: Vendor/Modules/Installed.swift"
    each Sources source_path
    tests=$(each Tests source_path)
    if [ -n "$tests" ]; then
        echo "  AircastTests:"
        echo "    sources:"
        echo "$tests"
    fi
} > "$out/project.yml"
