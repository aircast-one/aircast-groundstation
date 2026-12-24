use std::sync::LazyLock;

use serde::Deserialize;
use serde_json::{Value, json};

use crate::control::decode;
use crate::router::Backend;

pub const DEPS: &[&str] = &[
    "vehicle.vehicleTypeString",
    "vehicle.parameterManager.parametersReady",
    "vehicle.px4Firmware",
    "vehicle.apmFirmware",
    "vehicle.multiRotor",
];

#[derive(Debug, Clone, PartialEq, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Param {
    pub title: String,
    pub description: String,
    pub param: String,
    pub min: f64,
    pub max: f64,
    pub step: f64,
}

#[derive(Debug, Clone, PartialEq, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Plot {
    pub name: String,
    pub path: String,
}

#[derive(Debug, Clone, PartialEq, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Axis {
    pub name: String,
    pub plot_title: String,
    pub plot: Vec<Plot>,
    pub params: Vec<Param>,
}

#[derive(Debug, Clone, PartialEq, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Page {
    pub tab: String,
    pub title: String,
    pub unit: String,
    pub extras: Vec<String>,
    pub tuning_mode: i64,
    pub auto_mode_change: bool,
    pub auto_tuning: bool,
    pub chart_seconds: f64,
    pub axes: Vec<Axis>,
}

pub const SET_TELEMETRY_MODE: &str = "vehicle.setPIDTuningTelemetryMode";
const TUNING_MODES: [&str; 4] = [
    "ModeDisabled",
    "ModeRateAndAttitude",
    "ModeVelocityAndPosition",
    "ModeAltitudeAndAirspeed",
];

#[derive(Debug, Deserialize)]
struct Px4Pages {
    copter: Vec<Page>,
    plane: Vec<Page>,
    spacecraft: Vec<Page>,
}

static PX4_PAGES: LazyLock<Px4Pages> = LazyLock::new(|| {
    serde_json::from_str(include_str!(
        "../assets/AutoPilotPlugins/PX4/PX4Tuning.json"
    ))
    .expect("PX4Tuning.json holds the PX4 tuning pages")
});

static APM_ADVANCED_PAGES: LazyLock<Vec<Page>> = LazyLock::new(|| {
    serde_json::from_str(include_str!(
        "../assets/AutoPilotPlugins/APM/APMAdvancedTuning.json"
    ))
    .expect("APMAdvancedTuning.json holds the ArduPilot tuning page")
});

fn px4_pages(vehicle_type: i64) -> &'static [Page] {
    match vehicle_type {
        1 => &PX4_PAGES.plane,
        2 | 3 | 4 | 13 | 14 | 15 | 19..=25 => &PX4_PAGES.copter,
        45 => &PX4_PAGES.spacecraft,
        _ => &[],
    }
}

fn parameter_path(name: &str) -> String {
    format!("vehicle.parameterManager.getParameter(-1,{name})")
}

fn control(backend: &dyn Backend, name: &str) -> Option<Value> {
    let path = parameter_path(name);
    let fact = backend.value(&path);
    (fact.get("kind").and_then(Value::as_str) == Some("fact")).then(|| decode(&fact, &path))
}

fn vehicle_pages(backend: &dyn Backend) -> &'static [Page] {
    let vehicle = backend.value_fields(
        "vehicle",
        "vehicleTypeString,px4Firmware,apmFirmware,multiRotor",
    );
    let named = vehicle
        .get("vehicleTypeString")
        .and_then(Value::as_str)
        .unwrap_or("");
    let vehicle_type = (0..=u8::MAX)
        .find(|t| !named.is_empty() && crate::vehiclefacade::mav_type_text(*t) == named)
        .map_or(0, i64::from);
    match (
        crate::read::flag(&vehicle, "px4Firmware"),
        crate::read::flag(&vehicle, "apmFirmware") && crate::read::flag(&vehicle, "multiRotor"),
    ) {
        (true, _) => px4_pages(vehicle_type),
        (false, true) => APM_ADVANCED_PAGES.as_slice(),
        _ => &[],
    }
}

pub fn opening_tab_params(backend: &dyn Backend) -> Vec<String> {
    vehicle_pages(backend)
        .first()
        .map(|page| {
            page.axes
                .iter()
                .flat_map(|axis| axis.params.iter().map(|p| p.param.clone()))
                .collect()
        })
        .unwrap_or_default()
}

pub fn tuning_view(backend: &dyn Backend, _args: &[String]) -> Value {
    let pages = vehicle_pages(backend);
    let tabs: Vec<Value> = pages
        .iter()
        .map(|page| {
            json!({
                "name": page.tab,
                "title": page.title,
                "unit": page.unit,
                "tuningMode": page.tuning_mode,
                "autoModeChange": page.auto_mode_change,
                "autoTuning": page.auto_tuning,
                "chartSeconds": page.chart_seconds,
                "extras": page.extras.iter().filter_map(|name| control(backend, name)).collect::<Vec<_>>(),
                "axes": page.axes.iter().map(|axis| json!({
                    "name": axis.name,
                    "chartTitle": format!("{} {}", if axis.plot_title.is_empty() { &axis.name } else { &axis.plot_title }, page.title),
                    "plot": axis.plot.iter().map(|p| json!({ "name": p.name, "path": p.path })).collect::<Vec<_>>(),
                    "params": axis.params.iter().filter_map(|p| control(backend, &p.param).map(|fact| json!({
                        "title": p.title,
                        "description": p.description,
                        "param": p.param,
                        "min": p.min,
                        "max": p.max,
                        "step": p.step,
                        "fact": fact,
                    }))).collect::<Vec<_>>(),
                })).collect::<Vec<_>>(),
            })
        })
        .collect();
    let modes = backend.value_fields("vehicle", "pauseFlightMode,stabilizedFlightMode");
    let mode = |key: &str| {
        modes
            .get(key)
            .and_then(Value::as_str)
            .unwrap_or("")
            .to_string()
    };
    json!({
        "kind": "object",
        "class": "Px4Tuning",
        "available": !tabs.is_empty(),
        "stabilizedFlightMode": mode("stabilizedFlightMode"),
        "pauseFlightMode": mode("pauseFlightMode"),
        "tabs": tabs,
    })
}

pub fn set_telemetry_mode(backend: &dyn Backend, args: &str) -> Value {
    let Some(mode) = serde_json::from_str::<Value>(args)
        .ok()
        .and_then(|a| a.get(0)?.as_i64())
        .filter(|m| (0..TUNING_MODES.len() as i64).contains(m))
    else {
        return json!({ "ok": false, "reason": "The PID tuning telemetry mode is 0 to 3." });
    };
    crate::guided::dispatch(
        backend,
        Some(json!({ "action": "pidTuningMode", "mode": mode })),
        crate::guided::active_id(backend),
        SET_TELEMETRY_MODE,
        &json!([mode]).to_string(),
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_copter_pages_load_every_tab_axis_and_slider() {
        let copter = px4_pages(2);
        assert_eq!(
            copter.iter().map(|p| p.tab.as_str()).collect::<Vec<_>>(),
            [
                "Rate Controller",
                "Attitude Controller",
                "Velocity Controller",
                "Position Controller"
            ]
        );
        let rate = &copter[0];
        assert_eq!((rate.title.as_str(), rate.unit.as_str()), ("Rate", "deg/s"));
        assert_eq!(rate.extras, ["MC_AIRMODE", "THR_MDL_FAC"]);
        assert_eq!(
            rate.axes
                .iter()
                .map(|a| a.name.as_str())
                .collect::<Vec<_>>(),
            ["Roll", "Pitch", "Yaw"]
        );
        assert_eq!(rate.axes[0].params[0], Param {
            title: "Overall Multiplier (MC_ROLLRATE_K)".into(),
            description: "Multiplier for P, I and D gains: increase for more responsiveness, reduce if the rates overshoot (and increasing D does not help).".into(),
            param: "MC_ROLLRATE_K".into(),
            min: 0.3,
            max: 3.0,
            step: 0.05,
        });
        assert_eq!(
            rate.axes.iter().map(|a| a.params.len()).collect::<Vec<_>>(),
            [3, 3, 2],
            "each axis holds only its own gains; yaw has no D"
        );
        assert_eq!(rate.tuning_mode, 1);
        assert!(
            rate.auto_mode_change && rate.auto_tuning,
            "the rate tab offers mode switching and autotune"
        );
        assert!(!copter[2].auto_tuning);
        assert_eq!(rate.chart_seconds, 3.0);
        assert_eq!(
            rate.axes[0].plot,
            [
                Plot {
                    name: "Response".into(),
                    path: "vehicle.rollRate".into()
                },
                Plot {
                    name: "Setpoint".into(),
                    path: "vehicle.setpoint.rollRate".into()
                }
            ]
        );
        assert_eq!(
            copter[2].tuning_mode, 2,
            "velocity tunes with the velocity and position streams"
        );
        assert!(
            copter
                .iter()
                .all(|page| page.axes.iter().all(|axis| axis.plot.len() == 2)),
            "every axis plots a response against its setpoint"
        );
        assert!(
            copter.iter().all(|page| !page.axes.is_empty()
                && page.axes.iter().all(|axis| !axis.params.is_empty())),
            "every tab parses to axes with sliders: {copter:#?}"
        );
    }

    #[test]
    fn every_vehicle_class_resolves_to_a_tab_set_and_vtol_uses_the_copter_tabs() {
        [1, 2, 22, 45]
            .iter()
            .for_each(|t| assert!(!px4_pages(*t).is_empty(), "type {t}"));
        assert_eq!(
            px4_pages(22),
            px4_pages(2),
            "VTOL tunes with the copter set"
        );
        assert_eq!(
            px4_pages(1)[1]
                .axes
                .iter()
                .map(|a| a.name.as_str())
                .collect::<Vec<_>>(),
            ["Roll", "Pitch"]
        );
        assert!(px4_pages(10).is_empty());
        let named: Vec<&str> = [1u8, 2, 22, 45]
            .iter()
            .map(|t| crate::vehiclefacade::mav_type_text(*t))
            .collect();
        assert!(
            named.iter().all(|n| !n.is_empty())
                && named
                    .iter()
                    .enumerate()
                    .all(|(i, n)| named.iter().skip(i + 1).all(|m| m != n)),
            "the type string names one MAV_TYPE, so it finds the tab set QGC's switch picks: {named:?}"
        );
    }

    #[test]
    fn ardupilot_advanced_tuning_is_one_rate_page_of_three_axes() {
        let page = APM_ADVANCED_PAGES
            .first()
            .expect("the ArduPilot advanced tuning page loads");
        assert_eq!(
            (page.tab.as_str(), page.unit.as_str(), page.chart_seconds),
            ("Rate", "deg/s", 3.0)
        );
        assert_eq!(
            page.axes
                .iter()
                .map(|a| a.name.as_str())
                .collect::<Vec<_>>(),
            ["Roll", "Pitch", "Yaw"]
        );
        assert_eq!(
            page.axes.iter().map(|a| a.params.len()).collect::<Vec<_>>(),
            [4, 4, 3]
        );
        assert_eq!(page.axes[0].params[0].param, "ATC_ANG_RLL_P");
        assert_eq!(page.axes[0].plot.len(), 2);
    }
}
