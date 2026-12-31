# The drone's side of the web app

`aircast-groundstation` is the extension with the `ground-station` role. aircastd forwards everything under `/fly/` to
its socket, `/run/aircast-groundstation/api.sock`.

| Call | What it does |
| --- | --- |
| `GET /fly/` | The web app from `/usr/lib/aircast-groundstation/app`. A new build is served without a restart. |
| `GET /fly/device.json` | `{"name", "cameras": [{"name", "url"}], "app"?}`. `app` is set for a visitor who is far away over the tailnet. |
| `GET /fly/mavlink` | WebSocket with the vehicle's MAVLink, from aircastd's `/api/v1/telemetry/mavlink`. |
| `GET /fly/files/{path}` | A file, or a folder as `[{"name", "size", "dir", "modified"}]`. |
| `PUT /fly/files/{path}` | Stores a file, at most 1 GiB. 512 MiB always stay free. |
| `PATCH /fly/files/{path}?offset=` | Writes at a position in a file, for logs that grow. |
| `DELETE /fly/files/{path}` | Deletes a file or a folder. |
| `GET`, `PUT /fly/settings` | The app's settings, `{"text"}`, at most 4 MiB. The drone's own address in them reads as the one the visitor used. A `PUT` with the `ETag` of a `GET` in `If-Match` is refused with 412 when someone else saved in between. |
| `GET`, `POST /fly/proxy` | Calls the web address in the `Aircast-Target` header, for hosts a browser may not call. The drone's own `.local` name leads to the drone itself. |
| `GET /fly/socket?tcp=`, `?tls=`, `?udp=&to=` | WebSocket to a TCP, TLS or UDP address. It does not lead back to aircastd. |

aircastd refuses writes from other websites before they get here, so the socket must stay closed to everyone but root.

Settings are in `/var/lib/aircast-groundstation/settings.json`, which the device's backup takes. Files are in
`/var/lib/aircast-groundstation/data`, which it does not. In fight mode both live in memory.

```sh
go test -race ./...
go run github.com/golangci/golangci-lint/v2/cmd/golangci-lint@v2.15.0 run ./...
```

## Release

It is sent to the Aircast store the way any author sends theirs, with [aircast-cli](https://github.com/aircast-one/aircast-cli).
After `npm run build`, `../package.sh 5.6.5` builds the service for both kinds of boards, packs it with the web app and
checks it as the store does. `../package.sh 5.6.5 publish` sends it.

The release workflow publishes every release without a suffix, like `aircast-v5.6.5`. It needs the secret
`AIRCAST_TOKEN`, made with `aircast-cli token github`. The variable `AIRCAST_API_URL` picks another store, like the one
for development.
