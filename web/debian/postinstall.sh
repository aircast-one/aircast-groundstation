#!/bin/sh
set -e

unit=$DPKG_MAINTSCRIPT_PACKAGE.service
if [ "$1" = configure ] && [ -z "$2" ]; then
    file=/usr/lib/systemd/system/$unit
    [ -e "$file" ] || file=/etc/systemd/system/$unit
    mkdir -p /etc/systemd/system/multi-user.target.wants
    ln -sf "$file" "/etc/systemd/system/multi-user.target.wants/$unit"
fi
state=/var/lib/$DPKG_MAINTSCRIPT_PACKAGE
files=/var/lib/aircastd/qgc
settings=/var/lib/aircastd/qgc-settings.ini
if [ "$1" = configure ] && { [ -e "$files" ] || [ -e "$settings" ]; }; then
    [ -e "$state" ] || mkdir -m 700 "$state"
    if [ -e "$files" ] && [ ! -e "$state/data" ]; then
        mv "$files" "$state/data"
    fi
    if [ -e "$settings" ] && [ ! -e "$state/settings.json" ]; then
        /usr/local/bin/aircast-groundstation import-settings <"$settings" >"$state/settings.json.part"
        mv "$state/settings.json.part" "$state/settings.json"
        rm "$settings"
    fi
    chown -R --reference="$state/." "$state/."
fi
[ -d /run/systemd/system ] || exit 0
systemctl daemon-reload
if systemctl is-enabled --quiet "$unit"; then
    systemctl restart "$unit" || echo "Warning: $unit failed to start (journalctl -u $unit)"
fi
