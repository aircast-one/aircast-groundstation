#!/bin/sh
set -e

unit=$DPKG_MAINTSCRIPT_PACKAGE.service
if [ "$1" = configure ] && [ -z "$2" ]; then
    file=/usr/lib/systemd/system/$unit
    [ -e "$file" ] || file=/etc/systemd/system/$unit
    mkdir -p /etc/systemd/system/multi-user.target.wants
    ln -sf "$file" "/etc/systemd/system/multi-user.target.wants/$unit"
fi
[ -d /run/systemd/system ] || exit 0
systemctl daemon-reload
if systemctl is-enabled --quiet "$unit"; then
    systemctl restart "$unit" || echo "Warning: $unit failed to start (journalctl -u $unit)"
fi
