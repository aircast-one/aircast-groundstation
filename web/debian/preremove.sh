#!/bin/sh
set -e

if [ "$1" = remove ]; then
    systemctl disable --now "$DPKG_MAINTSCRIPT_PACKAGE.service" || true
fi
