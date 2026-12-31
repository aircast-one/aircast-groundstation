use serde_json::{Value, json};

use crate::linkconfig::{Kind, LinkConfig};
use crate::linkhost::Failure;
use crate::modules::{Cloud, Module, Properties};

pub mod account;
pub mod video;

const SERVICE: &str = "aircastcloud";
const DEVICE_LINK: &str = "/api/v1/extensions/@aircast/cloud/link";
const CREATE_LINK: &str = "links.createAircastCloudLink";

pub const MODULE: Module = Module {
    cloud: Some(&Cloud {
        service: SERVICE,
        title: "Aircast Cloud Link Settings",
        name: "Aircast cloud",
        relay,
        sign_in: |api_base| {
            account::set_api_base(api_base);
            account::sign_in(&account::post_json);
            true
        },
        backup_link: |host| {
            let (api_base, link) =
                cloud_link(host, &crate::devicesetup::fetch(host, DEVICE_LINK)?)?;
            account::set_api_base(&api_base);
            Some(link)
        },
        reachable_drones: account::reachable_drones,
        sign_in_progress: account::sign_in_progress,
        viewer_token: video::token_for,
    }),
    properties: Properties {
        get: account::get,
        set: account::set,
        invoke: |_, path, args| match path {
            CREATE_LINK => Some(json!({ "ok": true, "result": created(args) })),
            _ => account::invoke(path),
        },
        ..Properties::BARE
    },
    ..Module::BARE
};

#[cfg(test)]
pub const SOURCES: &[(&str, &str)] = &[
    ("aircastcloud", include_str!("mod.rs")),
    ("account", include_str!("account.rs")),
    ("video", include_str!("video.rs")),
];

fn created(args: &str) -> bool {
    let given: Vec<Value> = serde_json::from_str(args).unwrap_or_default();
    let text = |i: usize| given.get(i).and_then(Value::as_str).unwrap_or_default();
    create_cloud(text(0), text(1), text(2))
}

fn create_cloud(name: &str, api_base: &str, device_id: &str) -> bool {
    if name.is_empty() || !crate::corelinks::cloud_settings_valid(api_base, device_id) {
        return false;
    }
    crate::corelinks::replace_and_connect(LinkConfig {
        name: name.to_string(),
        auto_connect: true,
        high_latency: false,
        kind: Kind::AircastCloud {
            service: SERVICE.to_string(),
            api_base: api_base.trim().to_string(),
            device_id: device_id.trim().to_string(),
        },
    })
}

pub fn relay_url(api_base: &str, device_id: &str) -> Option<String> {
    let parsed = url::Url::parse(api_base.trim())
        .ok()
        .filter(|u| u.host_str().is_some_and(|h| !h.is_empty()))?;
    let device = device_id.trim();
    if device.is_empty() {
        return None;
    }
    let scheme = if parsed.scheme() == "http" {
        "ws"
    } else {
        "wss"
    };
    let host = parsed.host_str()?;
    let port = parsed.port().map(|p| format!(":{p}")).unwrap_or_default();
    let path = parsed.path().trim_end_matches('/');
    Some(format!(
        "{scheme}://{host}{port}{path}/v1/mavlink/web/{device}/ws"
    ))
}

pub fn token_key(api_base: &str) -> Option<String> {
    let host = url::Url::parse(api_base.trim())
        .ok()?
        .host_str()?
        .to_string();
    Some(format!("AircastAccount/tokens/{host}"))
}

fn relay(name: &str, api_base: &str, device_id: &str) -> Result<(String, String), Failure> {
    let url = relay_url(api_base, device_id)
        .ok_or_else(|| Failure::edit_address(format!("{name} has no device to reach.")))?;
    let token = token_key(api_base)
        .and_then(|key| crate::settingsstore::stored_text(&key))
        .filter(|t| !t.is_empty())
        .ok_or_else(|| {
            Failure::sign_in("Sign in to your Aircast account to use the cloud backup link.")
        })?;
    Ok((url, token))
}

fn cloud_link(host: &str, cloud: &Value) -> Option<(String, LinkConfig)> {
    let text = |key: &str| {
        cloud
            .get(key)
            .and_then(Value::as_str)
            .map(str::trim)
            .filter(|v| !v.is_empty())
            .map(str::to_string)
    };
    let (api_base, device_id) = (text("api")?, text("deviceId")?);
    let link = LinkConfig {
        name: format!("Aircast {} (cloud)", crate::devicesetup::bare_host(host)),
        auto_connect: true,
        high_latency: false,
        kind: Kind::AircastCloud {
            service: SERVICE.to_string(),
            api_base: api_base.clone(),
            device_id,
        },
    };
    Some((api_base, link))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_relay_url_follows_aircast_cloud_configuration() {
        assert_eq!(
            relay_url("https://api.aircast.one", "d-1").as_deref(),
            Some("wss://api.aircast.one/v1/mavlink/web/d-1/ws")
        );
        assert_eq!(
            relay_url("http://10.0.0.5:8080/base/", " d-2 ").as_deref(),
            Some("ws://10.0.0.5:8080/base/v1/mavlink/web/d-2/ws")
        );
        assert_eq!(relay_url("https://api.aircast.one", ""), None);
        assert_eq!(relay_url("not a url", "d"), None);
        assert_eq!(
            token_key("https://api.aircast.one/").as_deref(),
            Some("AircastAccount/tokens/api.aircast.one")
        );
    }

    #[test]
    fn a_device_with_a_cloud_account_names_its_backup_link() {
        let (api, link) = cloud_link(
            "10.0.0.5:8080",
            &json!({ "api": " https://api.aircast.one ", "deviceId": "d-7", "sfu": "x" }),
        )
        .unwrap();
        assert_eq!(
            (api.as_str(), link.name.as_str(), link.auto_connect),
            ("https://api.aircast.one", "Aircast 10.0.0.5 (cloud)", true)
        );
        assert_eq!(
            link.kind,
            Kind::AircastCloud {
                service: SERVICE.into(),
                api_base: "https://api.aircast.one".into(),
                device_id: "d-7".into()
            }
        );
        assert_eq!(
            cloud_link("h", &json!({ "api": "https://a" })),
            None,
            "no device id, no cloud link"
        );
    }

    #[test]
    fn a_saved_cloud_link_is_fixed_in_place() {
        let cloud = crate::links::link_json(
            1,
            &json!({ "name": "Aircast cloud", "linkKind": "aircastCloud", "summary": "Aircast cloud \u{b7} zzz", "apiBase": "https://api.aircast.one", "deviceId": "zzz" }),
        );
        assert_eq!(
            (
                cloud["editing"].as_str(),
                cloud["apiBase"].as_str(),
                cloud["deviceId"].as_str()
            ),
            (Some("cloud"), Some("https://api.aircast.one"), Some("zzz")),
            "a cloud link with a mistyped device is fixed in place too"
        );
    }
}
