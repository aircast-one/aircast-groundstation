#!/bin/sh
set -e

if [ "$1" = purge ]; then
    rm -rf "/var/lib/$DPKG_MAINTSCRIPT_PACKAGE" "/var/lib/private/$DPKG_MAINTSCRIPT_PACKAGE"
fi
