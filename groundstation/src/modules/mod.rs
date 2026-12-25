use mavlink::dialects::ardupilotmega::MavMessage;
use serde_json::Value;

use crate::devicefind::Drone;
use crate::linkconfig::LinkConfig;
use crate::linkhost::Failure;
use crate::mapclick::Offer;
use crate::orbitcamera::Orbit;
use crate::router::Backend;
use crate::settings::Page;
use crate::settingsgroups::Group;
use crate::transport::{Extra, Frame};
use crate::view::View;

include!(concat!(env!("OUT_DIR"), "/modules.rs"));

pub type Announce = fn(&str, &str);

pub struct Module {
    pub views: &'static [View],
    pub argument_modes: &'static [(&'static str, &'static str)],
    pub settings: &'static [Settings],
    pub commands: Commands,
    pub properties: Properties,
    pub events: Events,
    pub map: Map,
    pub cloud: Option<&'static Cloud>,
    #[cfg(all(feature = "jni-host", not(test)))]
    pub android: fn(&mut jni::JNIEnv),
}

pub struct Commands {
    pub actions: &'static [&'static str],
    pub writes: &'static [&'static str],
    pub run: fn(&dyn Backend, &str, &str) -> Value,
    pub write: fn(&dyn Backend, &str, &str) -> Value,
}

pub struct Properties {
    pub get: fn(&str) -> Option<Value>,
    pub set: fn(&str, &str) -> Option<Value>,
    pub invoke: fn(&dyn Backend, &str, &str) -> Option<Value>,
    pub deps: fn(&str) -> Option<Vec<String>>,
}

pub struct Events {
    pub on_message: fn(&MavMessage, u64),
    pub on_frame: fn(&Frame, &[u8], Option<u8>),
    pub on_extra: fn(&Extra, &[u8], Option<u8>),
    pub pump: fn(u64),
    pub changed: fn(u64) -> Option<&'static str>,
    pub connect: fn(Option<Announce>),
}

pub struct Map {
    pub offers: fn() -> &'static [Offer],
    pub orbit: fn() -> Option<Orbit>,
    pub redraws: bool,
}

pub struct Cloud {
    pub service: &'static str,
    pub title: &'static str,
    pub name: &'static str,
    pub relay: fn(&str, &str, &str) -> Result<(String, String), Failure>,
    pub sign_in: fn(&str) -> bool,
    pub backup_link: fn(&str, &Value) -> Option<LinkConfig>,
    pub reachable_drones: fn() -> Vec<Drone>,
    pub sign_in_progress: fn() -> (String, String),
    pub viewer_token: fn(&str) -> Option<String>,
}

impl Module {
    pub const BARE: Module = Module {
        views: &[],
        argument_modes: &[],
        settings: &[],
        commands: Commands::BARE,
        properties: Properties::BARE,
        events: Events::BARE,
        map: Map::BARE,
        cloud: None,
        #[cfg(all(feature = "jni-host", not(test)))]
        android: |_| {},
    };
}

impl Commands {
    pub const BARE: Commands = Commands {
        actions: &[],
        writes: &[],
        run: |_, _, _| Value::Null,
        write: |_, _, _| Value::Null,
    };
}

impl Properties {
    pub const BARE: Properties = Properties {
        get: |_| None,
        set: |_, _| None,
        invoke: |_, _, _| None,
        deps: |_| None,
    };
}

impl Events {
    pub const BARE: Events = Events {
        on_message: |_, _| {},
        on_frame: |_, _, _| {},
        on_extra: |_, _, _| {},
        pump: |_| {},
        changed: |_| None,
        connect: |_| {},
    };
}

impl Map {
    pub const BARE: Map = Map {
        offers: || &[],
        orbit: || None,
        redraws: false,
    };
}

pub struct Settings {
    pub object: &'static str,
    pub group: Group,
    pub facts: &'static [&'static str],
    pub hidden: &'static [&'static str],
    pub labels: &'static [(&'static str, &'static str)],
    pub gates: &'static [(&'static str, &'static str, &'static str)],
    pub blocks: &'static [(&'static str, &'static [&'static str])],
    pub ui_page: Option<&'static str>,
    pub page: Page,
    pub page_after: &'static str,
    pub offered: bool,
}

pub fn settings() -> impl Iterator<Item = &'static Settings> {
    INSTALLED.iter().flat_map(|module| module.settings)
}

pub fn acts(path: &str) -> Option<&'static Module> {
    INSTALLED
        .iter()
        .copied()
        .find(|module| module.commands.actions.contains(&path))
}

pub fn writes(path: &str) -> Option<&'static Module> {
    INSTALLED
        .iter()
        .copied()
        .find(|module| module.commands.writes.contains(&path))
}

pub fn clouds() -> impl Iterator<Item = &'static Cloud> {
    INSTALLED.iter().filter_map(|module| module.cloud)
}

pub fn cloud(service: &str) -> Option<&'static Cloud> {
    clouds().find(|cloud| cloud.service == service)
}

pub fn get(path: &str) -> Option<Value> {
    INSTALLED
        .iter()
        .find_map(|module| (module.properties.get)(path))
}

pub fn set(path: &str, value: &str) -> Option<Value> {
    INSTALLED
        .iter()
        .find_map(|module| (module.properties.set)(path, value))
}

pub fn invoke(backend: &dyn Backend, path: &str, args: &str) -> Option<Value> {
    INSTALLED
        .iter()
        .find_map(|module| (module.properties.invoke)(backend, path, args))
}

pub fn deps(view: &str) -> Option<Vec<String>> {
    INSTALLED
        .iter()
        .find_map(|module| (module.properties.deps)(view))
}
