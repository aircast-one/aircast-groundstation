use serde_json::{Value, json};
use std::io::{BufRead, BufReader};
use std::sync::{Arc, LazyLock, Mutex, MutexGuard, PoisonError};
use std::time::Duration;

use crate::router::Backend;

pub const DEPS: &[&str] = &[
    "video.cameraUrls",
    "settings.appSettings.detectionsHttpPort.rawValue",
    "video.activeVideoSource",
    LATENCY_SETTING,
];
const LATENCY_SETTING: &str = "settings.appSettings.detectionsLatencyMs.rawValue";
pub const DEFAULT_LATENCY_MS: u64 = 150;
pub const STALE_MS: u64 = 1000;
const RETRY: Duration = Duration::from_secs(1);
const CONNECT_TIMEOUT: Duration = Duration::from_secs(3);
const SILENCE_TIMEOUT: Duration = Duration::from_secs(60);
const MAX_EVENT_BYTES: usize = 1 << 20;
const PURSUIT_EVERY: Duration = Duration::from_millis(500);
const PURSUIT_STALE_MS: u64 = 3000;
const PURSUIT_ABSENT: Duration = Duration::from_secs(5);
const DETECTIONS_ROLE: &str = "detections";
const PURSUE_ROLE: &str = "@aircast/pursue";
const NO_DETECTOR: &str = "nothing on this device finds objects";
const DETECTOR_LOST: &str = "the drone's detector stopped answering";

fn follows() -> bool {
    cfg!(not(target_family = "wasm")) || crate::device::paired()
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Source {
    pub host: String,
    pub camera: String,
    pub port: Option<u16>,
    pub detector: String,
    pub pursuer: String,
}

impl Source {
    fn place(&self) -> (&str, &str, Option<u16>) {
        (&self.host, &self.camera, self.port)
    }

    fn roles_url(&self) -> String {
        format!("http://{}/api/v1/roles", self.authority())
    }

    fn found(self, roles: &[u8]) -> Result<Self, String> {
        detector_in(roles)
            .map(|detector| Self { detector, ..self })
            .ok_or_else(|| NO_DETECTOR.to_string())
    }

    fn authority(&self) -> String {
        self.port
            .map(|p| format!("{}:{p}", self.host))
            .unwrap_or_else(|| self.host.clone())
    }

    fn detector(&self) -> String {
        format!(
            "http://{}/api/v1/extensions/{}/cameras/{}",
            self.authority(),
            self.detector,
            self.camera
        )
    }

    pub fn stream_url(&self) -> String {
        format!("{}/detections/events", self.detector())
    }

    pub fn track_url(&self) -> String {
        format!("{}/track", self.detector())
    }

    fn pursuers_url(&self) -> String {
        format!("{}/{PURSUE_ROLE}", self.roles_url())
    }

    fn flight_url(&self, id: &str) -> String {
        format!("http://{}/api/v1/extensions/{id}/flight", self.authority())
    }

    fn pursuit_in(&self, flight: &[u8]) -> Option<Value> {
        serde_json::from_slice::<Value>(flight)
            .ok()
            .filter(|state| state["camera"] == self.camera.as_str())
    }

    pub fn pursue_url(&self) -> Option<String> {
        (!self.pursuer.is_empty()).then(|| self.flight_url(&self.pursuer))
    }
}

fn extension_name(id: &str) -> bool {
    id.strip_prefix('@')
        .and_then(|id| id.split_once('/'))
        .is_some_and(|(owner, name)| {
            crate::deviceviews::plain_name(owner) && crate::deviceviews::plain_name(name)
        })
}

fn extensions_in(ids: &[u8]) -> Vec<String> {
    serde_json::from_slice::<Vec<String>>(ids)
        .unwrap_or_default()
        .into_iter()
        .filter(|id| extension_name(id))
        .collect()
}

fn detector_in(roles: &[u8]) -> Option<String> {
    serde_json::from_slice::<Value>(roles)
        .ok()?
        .get(DETECTIONS_ROLE)?
        .as_str()
        .filter(|id| extension_name(id))
        .map(str::to_string)
}

#[derive(Debug, Clone)]
pub struct Frame {
    pub boxes: Vec<Value>,
    pub track: Value,
    pub received_ms: u64,
    pub captured_ms: u64,
    pub grounds: Vec<Seen>,
}

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Seen {
    pub position: crate::dropsim::Point,
    pub target: bool,
}

const CAR_SIZED: [&str; 3] = ["car", "van", "truck"];

fn centre_of(found: &Value) -> Option<(f64, f64)> {
    let number = |key: &str| found[key].as_f64();
    Some((
        number("x")? + number("w")? / 2.0,
        number("y")? + number("h")? / 2.0,
    ))
}

fn car_sized(found: &Value) -> bool {
    found["target"] == true
        || CAR_SIZED.iter().any(|label| {
            found["label"]
                .as_str()
                .unwrap_or("")
                .eq_ignore_ascii_case(label)
        })
}

impl Frame {
    pub fn target_centre(&self) -> Option<(f64, f64)> {
        centre_of(self.boxes.iter().find(|b| b["target"] == true)?)
    }
}

pub fn grounded(
    frame: Frame,
    project: impl Fn((f64, f64)) -> Option<crate::dropsim::Point>,
) -> Frame {
    let grounds = frame
        .boxes
        .iter()
        .filter(|found| car_sized(found))
        .filter_map(|found| {
            centre_of(found).and_then(&project).map(|position| Seen {
                position,
                target: found["target"] == true,
            })
        })
        .collect();
    Frame { grounds, ..frame }
}

fn grounded_now(frame: Frame) -> Frame {
    let captured_ms = frame.captured_ms;
    grounded(frame, |centre| {
        crate::hub::lock()
            .active()
            .and_then(|vehicle| vehicle.object_at(centre, captured_ms))
    })
}

#[derive(Debug, Default)]
pub struct Feed {
    source: Option<Source>,
    latency_ms: Option<u64>,
    generation: u64,
    frame: Option<Frame>,
    pursuit: Option<(Value, u64)>,
    error: Option<String>,
    heard: bool,
    stale_announced: bool,
}

pub static FEED: LazyLock<Mutex<Feed>> = LazyLock::new(|| Mutex::new(Feed::default()));
pub static ON_CHANGE: Mutex<Option<Arc<dyn Fn() + Send + Sync>>> = Mutex::new(None);

pub fn lock() -> MutexGuard<'static, Feed> {
    FEED.lock().unwrap_or_else(PoisonError::into_inner)
}

pub fn parse(url: &str, port: Option<u16>) -> Option<Source> {
    let parsed = url::Url::parse(url).ok()?;
    let host = parsed.host_str()?.to_string();
    let segments: Vec<&str> = parsed.path_segments()?.filter(|s| !s.is_empty()).collect();
    let camera = match segments.as_slice() {
        [] => return None,
        [.., before, last] if matches!(*last, "whep" | "whip") => before,
        [.., last] => last,
    };
    Some(Source {
        host,
        camera: camera.to_string(),
        port,
        detector: String::new(),
        pursuer: String::new(),
    })
}

fn caption(b: &Value) -> String {
    let label = b.get("label").and_then(Value::as_str).unwrap_or("");
    let percent = (b
        .get("conf")
        .and_then(Value::as_f64)
        .filter(|s| s.is_finite())
        .unwrap_or(0.0)
        * 100.0) as i64;
    match b.get("target").and_then(Value::as_bool) == Some(true) {
        false => String::new(),
        true => match (label.is_empty(), percent <= 0) {
            (true, true) => String::new(),
            (true, false) => format!("{percent}%"),
            (false, true) => label.to_string(),
            (false, false) => format!("{label} {percent}%"),
        },
    }
}

pub fn frame_from(payload: &Value, received_ms: u64, assumed_latency_ms: u64) -> Frame {
    let latency_ms = payload
        .get("ageMs")
        .and_then(Value::as_f64)
        .filter(|age| age.is_finite() && *age >= 0.0)
        .map_or(assumed_latency_ms, |age| age as u64);
    let boxes = payload
        .get("boxes")
        .and_then(Value::as_array)
        .map(|boxes| {
            boxes
                .iter()
                .map(|b| {
                    json!({
                        "x": b.get("x").and_then(Value::as_f64).unwrap_or(0.0),
                        "y": b.get("y").and_then(Value::as_f64).unwrap_or(0.0),
                        "w": b.get("w").and_then(Value::as_f64).unwrap_or(0.0),
                        "h": b.get("h").and_then(Value::as_f64).unwrap_or(0.0),
                        "label": b.get("label").and_then(Value::as_str).unwrap_or(""),
                        "confidence": b.get("conf").and_then(Value::as_f64).filter(|score| score.is_finite()),
                        "target": b.get("target").and_then(Value::as_bool).unwrap_or(false),
                        "caption": caption(b),
                    })
                })
                .collect()
        })
        .unwrap_or_default();
    Frame {
        boxes,
        track: payload.get("track").cloned().unwrap_or(Value::Null),
        received_ms,
        captured_ms: received_ms.saturating_sub(latency_ms),
        grounds: Vec::new(),
    }
}

pub fn event_payload(line: &str) -> Option<Value> {
    line.strip_prefix("data:")
        .and_then(|data| serde_json::from_str(data.trim()).ok())
}

impl Feed {
    pub fn latency(&self) -> u64 {
        self.latency_ms.unwrap_or(DEFAULT_LATENCY_MS)
    }

    pub fn retarget(&mut self, source: Option<Source>) -> bool {
        if self.source.as_ref().map(Source::place) == source.as_ref().map(Source::place) {
            return false;
        }
        self.source = source;
        self.generation += 1;
        self.frame = None;
        self.pursuit = None;
        self.error = None;
        self.heard = false;
        self.stale_announced = false;
        true
    }

    fn locate(&mut self, generation: u64, source: &Source) {
        if generation == self.generation
            && let Some(held) = self.source.as_mut()
        {
            held.detector = source.detector.clone();
        }
    }

    fn steering(&self, generation: u64) -> Option<String> {
        self.source
            .as_ref()
            .filter(|_| generation == self.generation && self.pursuit.is_some())?
            .pursue_url()
    }

    fn steer(&mut self, generation: u64, pursuer: String) -> Option<String> {
        let held = self
            .source
            .as_mut()
            .filter(|_| generation == self.generation)?;
        held.pursuer = pursuer;
        held.pursue_url()
    }

    pub fn receive(&mut self, generation: u64, frame: Frame) -> bool {
        if generation != self.generation {
            return false;
        }
        self.frame = Some(frame);
        self.error = None;
        self.heard = true;
        self.stale_announced = false;
        true
    }

    pub fn went_stale(&mut self, now_ms: u64) -> bool {
        let stale = self
            .frame
            .as_ref()
            .is_some_and(|f| now_ms.saturating_sub(f.received_ms) > STALE_MS);
        let first = stale && !self.stale_announced;
        self.stale_announced = self.stale_announced || first;
        first
    }

    pub fn hear_pursuit(&mut self, generation: u64, pursuit: Value, now_ms: u64) -> bool {
        if generation != self.generation {
            return false;
        }
        let changed = self.pursuit(now_ms) != pursuit;
        self.pursuit = Some((pursuit, now_ms));
        changed
    }

    pub fn lose_pursuit(&mut self, generation: u64) -> bool {
        generation == self.generation && self.pursuit.take().is_some()
    }

    fn heard_pursuit(
        &mut self,
        generation: u64,
        heard: Option<Value>,
        now_ms: u64,
    ) -> (bool, Duration) {
        match heard {
            Some(pursuit) => (
                self.hear_pursuit(generation, pursuit, now_ms),
                PURSUIT_EVERY,
            ),
            None => (self.lose_pursuit(generation), PURSUIT_ABSENT),
        }
    }

    pub fn fail(&mut self, generation: u64, error: String) -> bool {
        if generation != self.generation {
            return false;
        }
        self.error = Some(error);
        true
    }

    pub fn fresh_boxes(&self, now_ms: u64) -> Option<(Vec<Value>, u64)> {
        self.frame
            .as_ref()
            .filter(|f| now_ms.saturating_sub(f.received_ms) <= STALE_MS)
            .map(|f| (f.boxes.clone(), f.received_ms))
    }

    pub fn target_width(&self, now_ms: u64) -> Option<f64> {
        self.fresh_boxes(now_ms)?
            .0
            .iter()
            .find(|found| found["target"] == true)?["w"]
            .as_f64()
    }

    pub fn grounds(&self, now_ms: u64) -> Option<(Vec<Seen>, u64)> {
        self.frame
            .as_ref()
            .filter(|f| now_ms.saturating_sub(f.received_ms) <= STALE_MS)
            .map(|f| (f.grounds.clone(), f.captured_ms))
    }

    pub fn tracker(&self, now_ms: u64) -> Option<(Source, Option<Value>)> {
        let frame = self
            .frame
            .as_ref()
            .filter(|f| now_ms.saturating_sub(f.received_ms) <= STALE_MS)?;
        let target = frame
            .boxes
            .iter()
            .find(|b| b.get("target").and_then(Value::as_bool).unwrap_or(false))
            .map(|b| json!({ "x": b["x"], "y": b["y"], "width": b["w"], "height": b["h"] }));
        self.source.clone().map(|source| (source, target))
    }

    pub fn pursuit(&self, now_ms: u64) -> Value {
        self.pursuit
            .as_ref()
            .filter(|(_, heard_ms)| now_ms.saturating_sub(*heard_ms) <= PURSUIT_STALE_MS)
            .map(|(p, _)| p.clone())
            .unwrap_or(Value::Null)
    }

    pub fn snapshot(&self, now_ms: u64) -> Value {
        let age_ms = self
            .frame
            .as_ref()
            .map(|f| now_ms.saturating_sub(f.received_ms));
        let stale = age_ms.is_none_or(|age| age > STALE_MS);
        json!({
            "kind": "object",
            "class": "Detections",
            "available": self.source.is_some() && self.heard,
            "host": self.source.as_ref().map(|s| s.host.clone()),
            "camera": self.source.as_ref().map(|s| s.camera.clone()),
            "stale": stale,
            "ageMs": age_ms,
            "boxes": if stale { Vec::new() } else { self.frame.as_ref().map(|f| f.boxes.clone()).unwrap_or_default() },
            "track": if stale { Value::Null } else { self.frame.as_ref().map(|f| f.track.clone()).unwrap_or(Value::Null) },
            "pursuit": self.pursuit(now_ms),
            "error": self.error.as_ref().filter(|_| self.heard).map(|_| DETECTOR_LOST),
            "cause": self.error,
        })
    }
}

fn changed() {
    let hook = ON_CHANGE
        .lock()
        .unwrap_or_else(PoisonError::into_inner)
        .clone();
    if let Some(hook) = hook {
        hook();
    }
}

#[cfg(target_family = "wasm")]
fn follow(source: Source, generation: u64) {
    wasm_bindgen_futures::spawn_local(async move {
        while lock().generation == generation {
            let located = crate::http::get_later(&source.roles_url(), &[], CONNECT_TIMEOUT)
                .await
                .and_then(|roles| source.clone().found(&roles));
            let source = match located {
                Ok(source) => source,
                Err(error) => {
                    if lock().fail(generation, error) {
                        changed();
                    }
                    crate::background::pause(RETRY).await;
                    continue;
                }
            };
            lock().locate(generation, &source);
            let followed =
                crate::http::stream_lines(&source.stream_url(), MAX_EVENT_BYTES, |line| {
                    if let Some(payload) = event_payload(line) {
                        let latency_ms = lock().latency();
                        let frame = frame_from(&payload, crate::hub::now_ms(), latency_ms);
                        crate::flightrecord::detection(
                            &payload,
                            frame.received_ms,
                            frame.captured_ms,
                        );
                        let frame = grounded_now(frame);
                        if lock().receive(generation, frame) {
                            changed();
                        }
                    }
                    lock().generation == generation
                })
                .await;
            if let Err(error) = followed
                && lock().fail(generation, error)
            {
                changed();
            }
            crate::background::pause(RETRY).await;
        }
    });
}

#[cfg(target_family = "wasm")]
async fn pursuer_on(source: &Source) -> String {
    let ids = crate::http::get_later(&source.pursuers_url(), &[], CONNECT_TIMEOUT).await;
    for id in ids.map(|ids| extensions_in(&ids)).unwrap_or_default() {
        let state = crate::http::get_later(&source.flight_url(&id), &[], CONNECT_TIMEOUT).await;
        if state.is_ok_and(|state| source.pursuit_in(&state).is_some()) {
            return id;
        }
    }
    String::new()
}

#[cfg(not(target_family = "wasm"))]
fn pursuer_on(source: &Source) -> String {
    crate::http::get(&source.pursuers_url(), &[], CONNECT_TIMEOUT)
        .map(|ids| extensions_in(&ids))
        .unwrap_or_default()
        .into_iter()
        .find(|id| {
            crate::http::get(&source.flight_url(id), &[], CONNECT_TIMEOUT)
                .is_ok_and(|state| source.pursuit_in(&state).is_some())
        })
        .unwrap_or_default()
}

#[cfg(target_family = "wasm")]
fn poll_pursuit(source: Source, generation: u64) {
    wasm_bindgen_futures::spawn_local(async move {
        while lock().generation == generation {
            let steering = lock().steering(generation);
            let url = match steering {
                Some(url) => Some(url),
                None => {
                    let pursuer = pursuer_on(&source).await;
                    lock().steer(generation, pursuer)
                }
            };
            let heard = match url {
                Some(url) => crate::http::get_later(&url, &[], CONNECT_TIMEOUT)
                    .await
                    .ok()
                    .and_then(|body| source.pursuit_in(&body)),
                None => None,
            };
            let (moved, next) = lock().heard_pursuit(generation, heard, crate::hub::now_ms());
            if moved {
                changed();
            }
            crate::background::pause(next).await;
        }
    });
}

#[cfg(not(target_family = "wasm"))]
fn poll_pursuit(source: Source, generation: u64) {
    while lock().generation == generation {
        let steering = lock().steering(generation);
        let heard = steering
            .or_else(|| {
                let pursuer = pursuer_on(&source);
                lock().steer(generation, pursuer)
            })
            .and_then(|url| crate::http::get(&url, &[], CONNECT_TIMEOUT).ok())
            .and_then(|body| source.pursuit_in(&body));
        let (moved, next) = lock().heard_pursuit(generation, heard, crate::hub::now_ms());
        if moved {
            changed();
        }
        std::thread::sleep(next);
    }
}

#[cfg(not(target_family = "wasm"))]
fn follow(source: Source, generation: u64) {
    let agent: ureq::Agent = ureq::Agent::config_builder()
        .timeout_connect(Some(CONNECT_TIMEOUT))
        .timeout_recv_body(Some(SILENCE_TIMEOUT))
        .build()
        .into();
    while lock().generation == generation {
        let outcome: Result<usize, String> =
            crate::http::get(&source.roles_url(), &[], CONNECT_TIMEOUT)
                .and_then(|roles| source.clone().found(&roles))
                .and_then(|located| {
                    lock().locate(generation, &located);
                    agent
                        .get(located.stream_url())
                        .call()
                        .map_err(|e| e.to_string())
                })
                .map(|response| {
                    BufReader::new(response.into_body().into_reader())
                        .lines()
                        .map_while(Result::ok)
                        .take_while(|_| lock().generation == generation)
                        .filter_map(|line| event_payload(&line))
                        .map(|payload| {
                            let latency_ms = lock().latency();
                            let frame = frame_from(&payload, crate::hub::now_ms(), latency_ms);
                            crate::flightrecord::detection(
                                &payload,
                                frame.received_ms,
                                frame.captured_ms,
                            );
                            let frame = grounded_now(frame);
                            if lock().receive(generation, frame) {
                                changed();
                            }
                        })
                        .count()
                });
        match outcome {
            Ok(frames) if frames > 0 => {}
            Ok(_) => std::thread::sleep(RETRY),
            Err(error) => {
                if lock().fail(generation, error) {
                    changed();
                }
                std::thread::sleep(RETRY);
            }
        }
    }
}

pub fn wanted_source(backend: &dyn Backend) -> Option<Source> {
    let port = crate::read::value_number(&backend.value(DEPS[1]))
        .filter(|p| *p > 0.0 && *p <= 65535.0)
        .map(|p| p as u16);
    let video = backend.value_fields("video", "activeVideoSource,cameraUrls");
    let active = crate::read::integer(&video, "activeVideoSource")
        .and_then(|index| usize::try_from(index).ok())
        .unwrap_or(0);
    let url = video
        .get("cameraUrls")
        .and_then(Value::as_array)
        .and_then(|urls| urls.get(active))
        .and_then(Value::as_str)
        .unwrap_or_default()
        .to_string();
    parse(&url, port).filter(|_| follows())
}

pub fn maintain(backend: &dyn Backend) {
    let source = wanted_source(backend);
    let latency_ms = crate::read::value_number(&backend.value(LATENCY_SETTING))
        .filter(|ms| ms.is_finite() && *ms >= 0.0)
        .map(|ms| ms as u64);
    let mut feed = lock();
    feed.latency_ms = latency_ms;
    if feed.retarget(source.clone())
        && let Some(source) = source
    {
        let generation = feed.generation;
        let polled = source.clone();
        crate::background::spawn("groundstation-detections", move || {
            follow(source, generation)
        })
        .expect("detections thread");
        crate::background::spawn("groundstation-pursuit", move || {
            poll_pursuit(polled, generation)
        })
        .expect("pursuit thread");
    }
}

pub fn detections_view(backend: &dyn Backend, _args: &[String]) -> Value {
    maintain(backend);
    let mut view = lock().snapshot(crate::hub::now_ms());
    view["pursuit"] = crate::devicetrack::offered_by(backend, view["pursuit"].take());
    view
}

#[cfg(test)]
pub(crate) static TEST_FEED: Mutex<()> = Mutex::new(());

#[cfg(test)]
pub(crate) fn show(frame: Option<Frame>) {
    lock().frame = frame;
}

#[cfg(test)]
mod tests {
    use super::*;

    struct Cameras {
        url: &'static str,
        port: f64,
    }

    impl Backend for Cameras {
        fn get(&self, path: &str) -> String {
            match path {
                p if p == DEPS[1] => json!({ "value": self.port }).to_string(),
                _ => "{}".to_string(),
            }
        }
        fn get_fields(&self, _path: &str, _fields: &str) -> String {
            json!({ "activeVideoSource": 1, "cameraUrls": ["rtsp://10.0.0.1:8554/a", self.url] })
                .to_string()
        }
        fn set(&self, _p: &str, _v: &str) -> String {
            String::new()
        }
        fn invoke(&self, _p: &str, _a: &str) -> String {
            String::new()
        }
        fn watch(&self, _p: &[String]) {}
    }

    #[test]
    fn the_feed_follows_the_active_camera_s_device_without_any_screen_asking() {
        assert_eq!(
            wanted_source(&Cameras {
                url: "rtsp://192.168.1.5:8554/cam1",
                port: 8099.0
            }),
            Some(Source {
                host: "192.168.1.5".to_string(),
                camera: "cam1".to_string(),
                port: Some(8099),
                detector: String::new(),
                pursuer: String::new(),
            })
        );
        assert_eq!(
            wanted_source(&Cameras { url: "", port: 0.0 }),
            None,
            "no camera URL, no feed"
        );
    }

    #[test]
    fn the_target_box_is_grounded_at_its_centre_at_the_object_s_half_height_while_fresh() {
        let spot = crate::dropsim::Point {
            lat: 47.0,
            lon: 8.0,
        };
        let frame = frame_from(
            &json!({ "boxes": [
                { "x": 0.1, "y": 0.1, "w": 0.1, "h": 0.1, "label": "person" },
                { "x": 0.4, "y": 0.3, "w": 0.2, "h": 0.1, "label": "car", "target": true },
            ] }),
            5_000,
            0,
        );
        let grounded = grounded(frame, |(x, y)| {
            ((x - 0.5).abs() < 1e-9 && (y - 0.35).abs() < 1e-9).then_some(spot)
        });
        let mut feed = Feed::default();
        assert!(feed.receive(0, grounded));
        assert_eq!(
            feed.grounds(5_400),
            Some((
                vec![Seen {
                    position: spot,
                    target: true
                }],
                5_000
            )),
            "every car-sized box's centre, projected and stamped with its frame time; the person is not a candidate"
        );
        assert_eq!(
            feed.grounds(5_000 + STALE_MS + 1),
            None,
            "a stale frame shows nothing"
        );

        let untargeted = frame_from(
            &json!({ "boxes": [{ "x": 0.1, "y": 0.1, "w": 0.1, "h": 0.1 }] }),
            6_000,
            0,
        );
        assert_eq!(
            untargeted.target_centre(),
            None,
            "boxes, but none marked as the target"
        );
    }

    #[test]
    fn the_rtsp_url_names_the_host_and_the_camera_as_the_qgc_overlay_did() {
        let source = |host: &str, camera: &str| {
            Some(Source {
                host: host.into(),
                camera: camera.into(),
                port: None,
                detector: String::new(),
                pursuer: String::new(),
            })
        };
        assert_eq!(
            parse("rtsp://10.0.0.5:8554/front", None),
            source("10.0.0.5", "front")
        );
        assert_eq!(
            parse("rtsp://user:pw@drone.local:8554/cams/rear/whep?x=1", None),
            source("drone.local", "rear")
        );
        assert_eq!(
            parse("rtsp://drone.local/whep", None),
            source("drone.local", "whep")
        );
        assert_eq!(
            parse("rtsp://cam:pw@cam/whep", None),
            source("cam", "whep"),
            "the host text inside the credentials does not confuse the path"
        );
        assert_eq!(
            parse("rtsp://[::1]:8554/front", None),
            source("[::1]", "front")
        );
        assert_eq!(parse("rtsp://drone.local:8554/", None), None);
        assert_eq!(parse("not a url", None), None);
        assert!(parse("", None).is_none());
    }

    #[test]
    fn the_boxes_come_from_whichever_extension_the_device_says_finds_objects() {
        let roles = br#"{"detections":"@acme/detector","gimbal":"@acme/gimbal"}"#;
        let front = |port| parse("rtsp://10.0.0.5:8554/front", port).unwrap();
        assert_eq!(front(None).roles_url(), "http://10.0.0.5/api/v1/roles");
        assert_eq!(
            front(None).found(roles).unwrap().stream_url(),
            "http://10.0.0.5/api/v1/extensions/@acme/detector/cameras/front/detections/events"
        );
        assert_eq!(
            front(Some(8080)).found(roles).unwrap().stream_url(),
            "http://10.0.0.5:8080/api/v1/extensions/@acme/detector/cameras/front/detections/events",
            "a rig can serve the stream on an unprivileged port"
        );
        assert_eq!(
            front(None).found(br#"{"gimbal":"@acme/gimbal"}"#),
            Err(NO_DETECTOR.to_string())
        );
        for id in [
            "../../cameras",
            "acme-detector",
            "@acme/..",
            "@../cameras",
            "@acme/a/b",
            "@acme/",
            "@/a",
            "@acme/a?b",
        ] {
            assert!(
                front(None)
                    .found(json!({ "detections": id }).to_string().as_bytes())
                    .is_err(),
                "{id} is not an owner and a name, so it never reaches the address"
            );
        }
    }

    #[test]
    fn learning_which_extension_finds_objects_does_not_restart_the_feed() {
        let mut feed = Feed::default();
        let source = parse("rtsp://10.0.0.5:8554/front", None).unwrap();
        assert!(feed.retarget(Some(source.clone())));
        let generation = feed.generation;
        let located = source
            .clone()
            .found(br#"{"detections":"@acme/detector"}"#)
            .unwrap();
        feed.locate(generation, &located);
        assert!(!feed.retarget(Some(source)));
        assert_eq!(feed.source, Some(located));
    }

    #[test]
    fn the_pursuit_state_aircastd_reports_reaches_the_heads_until_it_goes_quiet() {
        let mut feed = Feed::default();
        let generation = feed.generation;
        let ready = json!({ "engaged": true, "ready": true, "reason": "" });
        assert!(feed.hear_pursuit(generation, ready.clone(), 1_000));
        assert!(
            !feed.hear_pursuit(generation, ready.clone(), 1_500),
            "the same state again is no change"
        );
        assert_eq!(feed.pursuit(1_600), ready);
        assert_eq!(feed.snapshot(1_600)["pursuit"], ready);
        assert_eq!(
            feed.pursuit(1_500 + PURSUIT_STALE_MS + 1),
            Value::Null,
            "a pursuit aircastd stopped answering about is no pursuit"
        );
        assert!(
            !feed.hear_pursuit(generation + 1, ready.clone(), 2_000),
            "a reply for an old camera is dropped"
        );
        assert!(
            feed.hear_pursuit(generation, ready.clone(), 1_500 + PURSUIT_STALE_MS + 1),
            "a pursuit heard again after going quiet is news to the heads"
        );
    }

    #[test]
    fn a_device_that_does_not_answer_is_asked_less_and_its_pursuit_is_dropped() {
        let mut feed = Feed::default();
        let generation = feed.generation;
        let ready = json!({ "engaged": true, "ready": true, "reason": "" });
        assert_eq!(
            feed.heard_pursuit(generation, Some(ready), 1_000),
            (true, PURSUIT_EVERY)
        );
        assert_eq!(
            feed.heard_pursuit(generation, None, 1_500),
            (true, PURSUIT_ABSENT)
        );
        assert_eq!(feed.pursuit(1_500), Value::Null);
        assert_eq!(
            feed.heard_pursuit(generation, None, 2_000),
            (false, PURSUIT_ABSENT)
        );
    }

    #[test]
    fn the_detector_and_the_pursuer_are_the_extensions_the_device_names() {
        let source = parse("rtsp://10.0.0.5:8554/front", None).unwrap();
        assert_eq!(
            source.pursuers_url(),
            "http://10.0.0.5/api/v1/roles/@aircast/pursue"
        );
        assert_eq!(
            source.flight_url("@acme/chase"),
            "http://10.0.0.5/api/v1/extensions/@acme/chase/flight"
        );
        assert_eq!(source.pursue_url(), None);
        let mut feed = Feed::default();
        feed.retarget(Some(source.clone()));
        let generation = feed.generation;
        let pursuit = "http://10.0.0.5/api/v1/extensions/@acme/chase/flight";
        assert_eq!(
            feed.steer(generation, "@acme/chase".to_string()).as_deref(),
            Some(pursuit)
        );
        assert_eq!(
            feed.steering(generation),
            None,
            "the camera is asked again until its pursuer answers"
        );
        feed.hear_pursuit(generation, json!({ "ready": true }), 1_000);
        assert_eq!(feed.steering(generation).as_deref(), Some(pursuit));
        feed.locate(
            generation,
            &source.found(br#"{"detections":"@acme/detector"}"#).unwrap(),
        );
        let held = feed.source.clone().unwrap();
        assert_eq!(
            (held.track_url().as_str(), held.pursue_url().as_deref()),
            (
                "http://10.0.0.5/api/v1/extensions/@acme/detector/cameras/front/track",
                Some(pursuit)
            )
        );
        assert_eq!(
            feed.steer(generation, String::new()),
            None,
            "a camera the pursuer left cannot chase"
        );
    }

    #[test]
    fn chase_is_asked_of_the_extension_that_pursues_on_this_camera() {
        let server = std::net::TcpListener::bind("127.0.0.1:0").unwrap();
        let port = server.local_addr().unwrap().port();
        let served = std::thread::spawn(move || {
            (0..3)
                .map(|_| {
                    let (mut client, _) = server.accept().unwrap();
                    let asked = BufReader::new(client.try_clone().unwrap())
                        .lines()
                        .map_while(Result::ok)
                        .take_while(|line| !line.is_empty())
                        .collect::<Vec<_>>()
                        .swap_remove(0);
                    let path = asked.split(' ').nth(1).unwrap_or_default().to_string();
                    let body = match path.as_str() {
                        "/api/v1/roles/@aircast/pursue" => r#"["@acme/rear","@aircast/pursue"]"#,
                        "/api/v1/extensions/@acme/rear/flight" => r#"{"camera":"rear"}"#,
                        "/api/v1/extensions/@aircast/pursue/flight" => {
                            r#"{"ready":true,"camera":"front"}"#
                        }
                        _ => "null",
                    };
                    std::io::Write::write_all(
                        &mut client,
                        format!(
                            "HTTP/1.1 200 OK\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{body}",
                            body.len()
                        )
                        .as_bytes(),
                    )
                    .unwrap();
                    path
                })
                .collect::<Vec<_>>()
        });
        let source = parse("rtsp://127.0.0.1:8554/front", Some(port)).unwrap();
        assert_eq!(pursuer_on(&source), "@aircast/pursue");
        assert_eq!(served.join().unwrap().len(), 3);
    }

    #[test]
    fn a_pursuit_counts_only_when_it_flies_after_this_camera_s_target() {
        let front = parse("rtsp://10.0.0.5:8554/front", None).unwrap();
        let chases = |state: &str| front.pursuit_in(state.as_bytes()).is_some();
        assert!(chases(r#"{"ready":true,"camera":"front"}"#));
        assert!(!chases(r#"{"ready":true,"camera":"rear"}"#));
        assert!(!chases(r#"{"ready":false}"#));
        assert!(!chases("not json"));
        assert_eq!(
            extensions_in(br#"["../../cameras","@aircast/pursue","@acme/chase"]"#),
            ["@aircast/pursue", "@acme/chase"],
            "an id that is not an owner and a name never reaches the address"
        );
        assert!(extensions_in(b"404 page not found").is_empty());
    }

    #[test]
    fn a_box_the_detector_put_no_score_on_says_so_rather_than_saying_zero() {
        let mut feed = Feed::default();
        let generation = feed.generation;
        let unscored = event_payload(
            r#"data: {"boxes":[{"label":"car","x":0.1,"y":0.2,"w":0.3,"h":0.4}],"ageMs":0}"#,
        )
        .unwrap();
        assert!(feed.receive(generation, frame_from(&unscored, 1_000, 0)));
        assert_eq!(
            feed.snapshot(1_100)["boxes"][0]["confidence"],
            Value::Null,
            "this was served as 0.0, which draws \"car 0%\" and asserts the detector reported no confidence - a measurement it never made, and a low-confidence box then looks exactly like an unscored one"
        );
    }

    #[test]
    fn frames_arrive_as_sse_lines_and_go_stale_after_a_second() {
        let mut feed = Feed::default();
        assert_eq!(feed.snapshot(0)["available"], false);
        assert!(feed.retarget(parse("rtsp://h:8554/cam", None)));
        assert!(
            !feed.retarget(parse("rtsp://h:8554/cam", None)),
            "the same source does not restart the stream"
        );
        assert!(
            feed.retarget(parse("rtsp://h:8554/cam", Some(8080))),
            "a changed port is a new source"
        );
        let generation = feed.generation;
        let payload = event_payload(r#"data: {"boxes":[{"label":"car","conf":0.91,"x":0.1,"y":0.2,"w":0.3,"h":0.4,"target":true}],"ageMs":0}"#).unwrap();
        assert!(event_payload(": keepalive").is_none());
        assert!(feed.receive(generation, frame_from(&payload, 5_000, 0)));
        let fresh = feed.snapshot(5_500);
        assert_eq!(fresh["stale"], false);
        assert_eq!(fresh["ageMs"], 500);
        assert_eq!(
            fresh["boxes"][0],
            json!({ "x": 0.1, "y": 0.2, "w": 0.3, "h": 0.4, "label": "car", "confidence": 0.91, "target": true, "caption": "car 91%" })
        );

        assert!(!feed.went_stale(5_500));
        let old = feed.snapshot(6_001);
        assert_eq!(
            (old["stale"].clone(), old["boxes"].as_array().unwrap().len()),
            (json!(true), 0)
        );
        assert!(
            feed.went_stale(6_001),
            "the first tick past a second announces the blank"
        );
        assert!(!feed.went_stale(6_100), "and only the first");
        assert!(
            !feed.receive(generation - 1, frame_from(&payload, 7_000, 0)),
            "a frame from a superseded stream is dropped"
        );
        assert!(feed.fail(generation, "connection refused".into()));
        let lost = feed.snapshot(7_000);
        assert_eq!(
            (lost["error"].clone(), lost["cause"].clone()),
            (json!(DETECTOR_LOST), json!("connection refused")),
            "a detector that went quiet is told in plain words, the socket error kept for logs"
        );
        assert!(feed.retarget(None));
        assert_eq!(
            feed.snapshot(7_000),
            json!({ "kind": "object", "class": "Detections", "available": false, "host": null, "camera": null, "stale": true, "ageMs": null, "boxes": [], "track": null, "pursuit": null, "error": null, "cause": null })
        );
    }

    #[test]
    fn a_camera_whose_host_has_no_detector_shows_no_detections_and_no_error() {
        let mut feed = Feed::default();
        assert!(feed.retarget(parse("rtsp://192.168.105.1:18554/e2e", None)));
        let generation = feed.generation;
        assert!(feed.fail(generation, "io: Connection refused".into()));
        let quiet = feed.snapshot(1_000);
        assert_eq!(
            (
                quiet["available"].clone(),
                quiet["error"].clone(),
                quiet["cause"].clone()
            ),
            (json!(false), json!(null), json!("io: Connection refused")),
            "a plain RTSP camera never had a detector, so there is nothing to warn about"
        );
    }
}
