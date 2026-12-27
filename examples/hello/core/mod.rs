use serde_json::{Value, json};

use crate::modules::Module;
use crate::router::Backend;
use crate::view::View;

pub const MODULE: Module = Module {
    views: &[View {
        path: "view.hello",
        deps: DEPS,
        compute: hello,
    }],
    ..Module::BARE
};

#[cfg(test)]
pub const SOURCES: &[(&str, &str)] = &[("hello", include_str!("mod.rs"))];

pub const DEPS: &[&str] = &["vehicles.activeVehicleAvailable"];

fn hello(backend: &dyn Backend, _: &[String]) -> Value {
    let flying = backend.value("vehicles.activeVehicleAvailable")["value"] == true;
    json!({ "kind": "object", "class": "Hello", "text": if flying { "Hello, pilot" } else { "Hello, no aircraft yet" } })
}
