use serde_json::Value;

use crate::cameras::Camera;
use crate::linkconfig::{Kind, LinkConfig};

pub const STREAM_CONFIG: &str = "/api/v1/settings/media";
pub const TELEMETRY_CONFIG: &str = "/api/v1/settings/telemetry";
pub const WATCH_VIA: &str = "/api/v1/watch/via";
const VIDEO_SOURCE_WEBRTC: &str = "WebRTC (WHEP) Video Stream";
const CLOUDFLARE: &str = "cloudflare";

pub fn bare_host(host: &str) -> &str {
    host.split(':').next().unwrap_or(host)
}

pub fn device_cameras(host: &str, config: &Value, via: &Value) -> Vec<Camera> {
    let bare = bare_host(host);
    let cams: Vec<&String> = config
        .get("paths")
        .and_then(Value::as_object)
        .map(|paths| {
            paths
                .iter()
                .filter(|(_, p)| {
                    p.get("source")
                        .and_then(Value::as_str)
                        .is_some_and(|s| !s.is_empty())
                })
                .map(|(name, _)| name)
                .collect()
        })
        .unwrap_or_default();
    cams.iter()
        .map(|cam| {
            let name = format!("{cam} ({bare})");
            match via.get(cam.as_str()).and_then(Value::as_str) == Some(CLOUDFLARE) {
                true => Camera::new(
                    &name,
                    VIDEO_SOURCE_WEBRTC,
                    &format!("http://{host}/whep/{CLOUDFLARE}/{cam}"),
                ),
                false => Camera::new(
                    &name,
                    VIDEO_SOURCE_WEBRTC,
                    &format!("http://{bare}:8889/{cam}/whep"),
                ),
            }
        })
        .collect()
}

pub fn telemetry_link(host: &str, config: &Value) -> Option<LinkConfig> {
    let bare = bare_host(host);
    let endpoints: Vec<&str> = config
        .get("endpoints")
        .and_then(Value::as_array)
        .map(|e| e.iter().filter_map(Value::as_str).collect())
        .unwrap_or_default();
    let port = |scheme: &str| {
        endpoints
            .iter()
            .filter(|spec| spec.starts_with(&format!("{scheme}:")))
            .find_map(|spec| {
                spec.rsplit(':')
                    .next()?
                    .parse::<u16>()
                    .ok()
                    .filter(|p| *p > 0)
            })
    };
    let kind = match (port("udps"), port("tcps")) {
        (Some(udp), _) => Kind::Udp {
            local_port: 0,
            hosts: vec![(bare.to_string(), udp)],
        },
        (None, Some(tcp)) => Kind::Tcp {
            host: bare.to_string(),
            port: tcp,
        },
        (None, None) => return None,
    };
    Some(LinkConfig {
        name: format!("Aircast {bare}"),
        auto_connect: true,
        high_latency: false,
        kind,
    })
}

pub fn fetch(host: &str, path: &str) -> Option<Value> {
    serde_json::from_str(
        &crate::http::get_text(
            &format!("http://{host}{path}"),
            std::time::Duration::from_secs(10),
        )
        .ok()?,
    )
    .ok()
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn every_device_camera_becomes_a_camera_of_the_same_kind() {
        let config = json!({ "paths": { "front": { "source": "rtsp://cam" }, "rear": { "source": "rtsp://cam2" }, "idle": { "source": "" } } });
        let direct = device_cameras("10.0.0.5:8080", &config, &json!({}));
        assert_eq!(
            direct,
            vec![
                Camera::new(
                    "front (10.0.0.5)",
                    VIDEO_SOURCE_WEBRTC,
                    "http://10.0.0.5:8889/front/whep"
                ),
                Camera::new(
                    "rear (10.0.0.5)",
                    VIDEO_SOURCE_WEBRTC,
                    "http://10.0.0.5:8889/rear/whep"
                )
            ],
            "each camera is watched over the device's WebRTC stream, which re-sends lost packets"
        );
        let cloud = device_cameras("10.0.0.5:8080", &config, &json!({ "front": "cloudflare" }));
        assert_eq!(
            cloud[0],
            Camera::new(
                "front (10.0.0.5)",
                VIDEO_SOURCE_WEBRTC,
                "http://10.0.0.5:8080/whep/cloudflare/front"
            ),
            "the cloudflare path goes through the device's own port"
        );
        assert_eq!(cloud[1].url, "http://10.0.0.5:8889/rear/whep");
        assert!(
            device_cameras("h", &json!({ "paths": {} }), &json!({})).is_empty(),
            "no camera, nothing added"
        );
    }

    #[test]
    fn telemetry_prefers_the_udp_server_endpoint() {
        let both =
            json!({ "endpoints": ["udps:0.0.0.0:14550", "tcps:0.0.0.0:5760", "udp:1.2.3.4:9"] });
        assert_eq!(
            telemetry_link("192.168.1.2:80", &both).unwrap().kind,
            Kind::Udp {
                local_port: 0,
                hosts: vec![("192.168.1.2".into(), 14550)]
            }
        );
        let tcp = telemetry_link(
            "192.168.1.2",
            &json!({ "endpoints": ["tcps:0.0.0.0:5760"] }),
        )
        .unwrap();
        assert_eq!(
            (tcp.name.as_str(), tcp.auto_connect, tcp.kind),
            (
                "Aircast 192.168.1.2",
                true,
                Kind::Tcp {
                    host: "192.168.1.2".into(),
                    port: 5760
                }
            )
        );
        assert_eq!(
            telemetry_link("h", &json!({ "endpoints": ["udp:1.2.3.4:9"] })),
            None
        );
    }
}
