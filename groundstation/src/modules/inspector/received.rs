use serde_json::{Value, json};

use crate::mavinspect::{display_name, fields, instance_value, known, payload};
use crate::modules::inspector::inspectorchart;

#[derive(Debug, Clone, PartialEq)]
pub struct Message {
    pub id: u32,
    pub comp_id: u8,
    pub instance: String,
    pub name: String,
    pub count: u64,
    last_count: u64,
    pub actual_rate_hz: f64,
    pub target_rate_hz: i32,
    pub selected: bool,
    pub payload: Vec<u8>,
}

#[derive(Debug, Clone, Default, PartialEq)]
pub struct System {
    pub id: u8,
    pub messages: Vec<Message>,
    pub selected: usize,
}

impl System {
    fn append(&mut self, mut message: Message) {
        let held = self
            .messages
            .get(self.selected)
            .map(|m| (m.id, m.comp_id, m.instance.clone()));
        message.selected |= self.messages.is_empty();
        let at = self.messages.partition_point(|m| m.name < message.name);
        self.messages.insert(at, message);
        if let Some(index) = held.and_then(|(id, comp, instance)| {
            self.messages
                .iter()
                .position(|m| m.id == id && m.comp_id == comp && m.instance == instance)
        }) {
            self.selected = index;
        }
    }

    pub fn select(&mut self, index: usize) {
        if index >= self.messages.len() {
            return;
        }
        self.selected = index;
        self.messages
            .iter_mut()
            .enumerate()
            .for_each(|(i, m)| m.selected = i == index);
    }
}

#[derive(Debug, Default)]
pub struct Inspector {
    pub systems: Vec<System>,
    pub active: Option<u8>,
    vehicles: Vec<u8>,
    followed: Option<u8>,
    refreshed_ms: Option<u64>,
}

pub const RATE_PERIOD_MS: u64 = 1000;
pub const INSPECTOR_CHANGED: &str = "core.inspector@changed";
const HEARTBEAT: u32 = 0;
const RADIO_STATUS: u32 = 109;

static INSPECTOR: std::sync::Mutex<Inspector> = std::sync::Mutex::new(Inspector {
    systems: Vec::new(),
    active: None,
    vehicles: Vec::new(),
    followed: None,
    refreshed_ms: None,
});

pub fn lock() -> std::sync::MutexGuard<'static, Inspector> {
    INSPECTOR
        .lock()
        .unwrap_or_else(std::sync::PoisonError::into_inner)
}

fn message_json(system: &System, message: &Message) -> Value {
    json!({
        "kind": "object", "class": "QGCMAVLinkMessage", "objectName": "", "children": ["fields"], "facts": [],
        "id": message.id, "compId": message.comp_id, "sysId": system.id, "name": message.name, "instanceValue": message.instance,
        "count": message.count, "actualRateHz": message.actual_rate_hz, "targetRateHz": message.target_rate_hz,
        "selected": message.selected, "fieldSelected": inspectorchart::charts_message(system.id, message.comp_id, message.id, &message.instance),
    })
}

fn list_json(elements: Vec<Value>) -> Value {
    json!({ "kind": "object", "class": "ObjectListModel", "objectName": "", "children": [], "facts": [], "dirty": false, "count": elements.len(), "elements": elements })
}

fn field_json(message: &Message, field: &Value) -> Value {
    let name = field["name"].as_str().unwrap_or_default();
    json!({
        "kind": "object", "class": "QGCMAVLinkMessageField", "objectName": "", "children": [], "facts": [], "chartIndex": 0, "series": Value::Null,
        "name": name, "type": field["type"], "label": format!("{}: {name}", message.name), "selectable": field["type"] != "char",
        "value": if message.selected { field["value"].clone() } else { json!("") },
    })
}

impl Inspector {
    pub fn receive(&mut self, sysid: u8, compid: u8, msgid: u32, payload: Vec<u8>) {
        if !known(msgid) {
            return;
        }
        let instance = instance_value(msgid, &payload);
        let index = match self.systems.iter().position(|s| s.id == sysid) {
            Some(index) => index,
            None => {
                self.systems.push(System {
                    id: sysid,
                    ..System::default()
                });
                self.active = self.active.or(Some(sysid));
                self.systems.len() - 1
            }
        };
        let system = &mut self.systems[index];
        match system
            .messages
            .iter_mut()
            .find(|m| m.id == msgid && m.comp_id == compid && m.instance == instance)
        {
            Some(message) => {
                message.count += 1;
                message.payload = payload;
            }
            None => {
                let name = display_name(msgid, &instance);
                system.append(Message {
                    id: msgid,
                    comp_id: compid,
                    instance,
                    name,
                    count: 1,
                    last_count: 0,
                    actual_rate_hz: 0.0,
                    target_rate_hz: 0,
                    selected: false,
                    payload,
                });
            }
        }
    }

    pub fn observe_extra(
        &mut self,
        extra: &crate::transport::Extra,
        vehicles: &[u8],
        active_vehicle: Option<u8>,
    ) {
        self.sync(vehicles, active_vehicle);
        if extra.v2 {
            self.receive(
                extra.header.system_id,
                extra.header.component_id,
                extra.msgid,
                payload(&extra.raw, true),
            );
        }
    }

    fn sync(&mut self, vehicles: &[u8], active_vehicle: Option<u8>) {
        let added: Vec<u8> = vehicles
            .iter()
            .filter(|id| !self.vehicles.contains(id))
            .copied()
            .collect();
        let removed: Vec<u8> = self
            .vehicles
            .iter()
            .filter(|id| !vehicles.contains(id))
            .copied()
            .collect();
        added
            .iter()
            .chain(&removed)
            .for_each(|id| inspectorchart::forget_system(*id));
        added.into_iter().for_each(|id| self.vehicle_added(id));
        removed.into_iter().for_each(|id| self.vehicle_removed(id));
        self.vehicles = vehicles.to_vec();
        if active_vehicle != self.followed {
            self.followed = active_vehicle;
            self.follow_vehicle(active_vehicle);
        }
    }

    pub fn observe(
        &mut self,
        frame: &crate::transport::Frame,
        vehicles: &[u8],
        active_vehicle: Option<u8>,
    ) {
        self.sync(vehicles, active_vehicle);
        let msgid = mavlink::Message::message_id(&frame.message);
        if !frame.v2 && msgid != HEARTBEAT && msgid != RADIO_STATUS {
            return;
        }
        if let mavlink::dialects::ardupilotmega::MavMessage::MESSAGE_INTERVAL(interval) =
            &frame.message
        {
            self.note_interval(
                frame.header.system_id,
                frame.header.component_id,
                u32::from(interval.message_id),
                interval.interval_us,
            );
        }
        let bytes = payload(&frame.raw, frame.v2);
        inspectorchart::record(
            frame.header.system_id,
            frame.header.component_id,
            msgid,
            &bytes,
            crate::hub::now_ms(),
        );
        self.receive(
            frame.header.system_id,
            frame.header.component_id,
            msgid,
            bytes,
        );
    }

    pub fn tick(&mut self, now_ms: u64) -> bool {
        let due = self
            .refreshed_ms
            .is_none_or(|last| now_ms.saturating_sub(last) >= RATE_PERIOD_MS);
        if due {
            self.refreshed_ms = Some(now_ms);
            self.refresh_rates();
        }
        due
    }

    pub fn get(&self, path: &str) -> Option<Value> {
        if path == "mavlinkInspector.systems" {
            return Some(list_json(
                self.systems
                    .iter()
                    .map(|s| json!({ "kind": "object", "id": s.id }))
                    .collect(),
            ));
        }
        let rest = path.strip_prefix("mavlinkInspector.activeSystem")?;
        let system = self.active_system();
        let value = |v: Value| Some(json!({ "kind": "value", "value": v }));
        match rest {
            "" => Some(system.map_or_else(|| json!({ "kind": "null" }), |s| json!({ "kind": "object", "class": "QGCMAVLinkSystem", "objectName": "", "children": ["messages"], "facts": [], "id": s.id, "selected": s.selected }))),
            ".id" => value(json!(system.map(|s| s.id))),
            ".selected" => value(json!(system.map_or(0, |s| s.selected))),
            ".messages" => Some(list_json(system.map(|s| s.messages.iter().map(|m| message_json(s, m)).collect()).unwrap_or_default())),
            _ => {
                let (index, tail) = rest.strip_prefix(".messages.")?.split_once('.').map_or((rest.strip_prefix(".messages.")?, ""), |(i, t)| (i, t));
                let index: usize = index.parse().ok()?;
                let not_found = || Some(json!({ "found": false, "kind": "value", "value": null }));
                let Some((system, message)) = system.and_then(|s| s.messages.get(index).map(|m| (s, m))) else { return not_found() };
                match tail {
                    "" => Some(message_json(system, message)),
                    "fields" => Some(list_json(fields(message.id, &message.payload).iter().map(|f| field_json(message, f)).collect())),
                    field => message_json(system, message).get(field).cloned().map(|v| json!({ "kind": "value", "value": v })),
                }
            }
        }
    }

    pub fn select(&mut self, index: usize) -> bool {
        self.active_system_mut().is_some_and(|system| {
            let fits = index < system.messages.len();
            system.select(index);
            fits
        })
    }

    pub fn selected_name(&self) -> Option<String> {
        let system = self.active_system()?;
        system.messages.get(system.selected).map(|m| m.name.clone())
    }

    pub fn selected_target(&self) -> Option<(u8, u8, u32)> {
        let system = self.active_system()?;
        let message = system.messages.get(system.selected)?;
        Some((system.id, message.comp_id, message.id))
    }

    pub fn selected_instance(&self) -> Option<String> {
        let system = self.active_system()?;
        system
            .messages
            .get(system.selected)
            .map(|m| m.instance.clone())
    }

    pub fn refresh_rates(&mut self) {
        self.systems
            .iter_mut()
            .flat_map(|s| s.messages.iter_mut())
            .for_each(|m| {
                m.actual_rate_hz = 0.2 * m.actual_rate_hz + 0.8 * (m.count - m.last_count) as f64;
                m.last_count = m.count;
            });
    }

    pub fn vehicle_added(&mut self, id: u8) {
        match self.systems.iter_mut().find(|s| s.id == id) {
            Some(system) => system.messages.clear(),
            None => self.systems.push(System {
                id,
                ..System::default()
            }),
        }
    }

    pub fn vehicle_removed(&mut self, id: u8) {
        self.systems.retain(|s| s.id != id);
        if self.active == Some(id) {
            self.active = None;
        }
    }

    pub fn follow_vehicle(&mut self, id: Option<u8>) {
        self.active = id.filter(|id| self.systems.iter().any(|s| s.id == *id));
    }

    pub fn set_active(&mut self, id: u8) {
        self.active = self.systems.iter().any(|s| s.id == id).then_some(id);
    }

    pub fn note_interval(&mut self, sysid: u8, compid: u8, msgid: u32, interval_us: i32) {
        let rate = if interval_us > 0 {
            (1_000_000.0 / f64::from(interval_us)) as i32
        } else {
            interval_us
        };
        if let Some(message) = self
            .systems
            .iter_mut()
            .filter(|s| s.id == sysid)
            .flat_map(|s| s.messages.iter_mut())
            .find(|m| m.comp_id == compid && m.id == msgid)
        {
            message.target_rate_hz = rate;
        }
    }

    pub fn active_system(&self) -> Option<&System> {
        self.systems.iter().find(|s| Some(s.id) == self.active)
    }

    pub fn active_system_mut(&mut self) -> Option<&mut System> {
        let active = self.active;
        self.systems.iter_mut().find(|s| Some(s.id) == active)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn messages_sort_by_name_the_first_is_selected_and_selection_follows_its_message() {
        let mut inspector = Inspector::default();
        inspector.receive(1, 1, 30, vec![0; 280]);
        inspector.receive(1, 1, 0, vec![0; 280]);
        inspector.receive(1, 1, 30, vec![0; 280]);
        let system = inspector.active_system().unwrap();
        assert_eq!(
            system
                .messages
                .iter()
                .map(|m| m.name.as_str())
                .collect::<Vec<_>>(),
            vec!["ATTITUDE", "HEARTBEAT"]
        );
        assert_eq!(
            (
                system.selected,
                system.messages[0].selected,
                system.messages[0].count
            ),
            (0, true, 2),
            "the first message a system sends is selected, and counts start at one"
        );
        inspector.receive(1, 1, 1, vec![0; 280]);
        inspector.receive(1, 1, 2, vec![0; 280]);
        let system = inspector.active_system_mut().unwrap();
        system.select(3);
        inspector.receive(1, 1, 24, vec![0; 280]);
        let system = inspector.active_system().unwrap();
        assert_eq!(
            system.messages[system.selected].name, "SYS_STATUS",
            "inserting a message ahead of the selection moves the index with it"
        );
    }

    #[test]
    fn the_rate_is_a_smoothed_count_per_second_and_a_target_rate_comes_from_message_interval() {
        let mut inspector = Inspector::default();
        (0..5).for_each(|_| inspector.receive(1, 1, 30, vec![0; 280]));
        inspector.refresh_rates();
        assert!(
            (inspector.active_system().unwrap().messages[0].actual_rate_hz - 4.0).abs() < 1e-9,
            "0.2 * 0 + 0.8 * 5"
        );
        inspector.note_interval(1, 1, 30, 100_000);
        assert_eq!(
            inspector.active_system().unwrap().messages[0].target_rate_hz,
            10
        );
        inspector.note_interval(1, 1, 30, -1);
        assert_eq!(
            inspector.active_system().unwrap().messages[0].target_rate_hz,
            -1
        );
    }
}
