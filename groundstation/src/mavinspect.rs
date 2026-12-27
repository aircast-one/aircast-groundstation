use std::collections::BTreeMap;
use std::sync::LazyLock;

use serde_json::{Value, json};

const SYSTEM_TIME: u32 = 2;
const DEBUG_VECT: u32 = 250;
const NAMED_VALUE_FLOAT: u32 = 251;
const NAMED_VALUE_INT: u32 = 252;
const DEBUG: u32 = 254;
const PAYLOAD_ROOM: usize = 280;
const V2_HEADER: usize = 10;
const V1_HEADER: usize = 6;

#[derive(Debug, Clone)]
struct Field {
    name: String,
    kind: String,
    array: usize,
    offset: usize,
}

#[derive(Debug, Clone)]
struct Info {
    name: String,
    fields: Vec<Field>,
    instance: Option<String>,
    crc_extra: u8,
}

static TABLE: LazyLock<BTreeMap<u32, Info>> = LazyLock::new(|| {
    let parsed: BTreeMap<String, Value> =
        serde_json::from_str(include_str!("mavlinkfields.json")).unwrap_or_default();
    parsed
        .into_iter()
        .filter_map(|(id, entry)| {
            let fields = entry.get(1)?.as_array()?.iter().filter_map(|f| {
                Some(Field {
                    name: f.get(0)?.as_str()?.to_string(),
                    kind: f.get(1)?.as_str()?.to_string(),
                    array: usize::try_from(f.get(2)?.as_u64()?).ok()?,
                    offset: usize::try_from(f.get(3)?.as_u64()?).ok()?,
                })
            });
            let crc_extra = u8::try_from(entry.get(3)?.as_u64()?).ok()?;
            Some((
                id.parse().ok()?,
                Info {
                    name: entry.get(0)?.as_str()?.to_string(),
                    fields: fields.collect(),
                    instance: entry.get(2).and_then(Value::as_str).map(str::to_string),
                    crc_extra,
                },
            ))
        })
        .collect()
});

pub fn x25(bytes: &[u8]) -> u16 {
    bytes.iter().fold(0xFFFF_u16, |crc, byte| {
        let t = byte ^ (crc & 0xFF) as u8;
        let t = t ^ (t << 4);
        (crc >> 8) ^ (u16::from(t) << 8) ^ (u16::from(t) << 3) ^ (u16::from(t) >> 4)
    })
}

pub fn undecoded(raw: &[u8], v2: bool) -> Option<(mavlink::MavHeader, u32)> {
    let header = if v2 { V2_HEADER } else { V1_HEADER };
    let length = usize::from(*raw.get(1)?);
    let msgid = match v2 {
        true => {
            u32::from(*raw.get(7)?)
                | (u32::from(*raw.get(8)?) << 8)
                | (u32::from(*raw.get(9)?) << 16)
        }
        false => u32::from(*raw.get(5)?),
    };
    let (sequence, system_id, component_id) = if v2 {
        (*raw.get(4)?, *raw.get(5)?, *raw.get(6)?)
    } else {
        (*raw.get(2)?, *raw.get(3)?, *raw.get(4)?)
    };
    let covered: Vec<u8> = raw
        .get(1..header + length)?
        .iter()
        .copied()
        .chain([TABLE.get(&msgid)?.crc_extra])
        .collect();
    let sent = u16::from_le_bytes([*raw.get(header + length)?, *raw.get(header + length + 1)?]);
    (x25(&covered) == sent).then_some((
        mavlink::MavHeader {
            system_id,
            component_id,
            sequence,
        },
        msgid,
    ))
}

pub fn payload(raw: &[u8], v2: bool) -> Vec<u8> {
    let header = if v2 { V2_HEADER } else { V1_HEADER };
    let length = usize::from(raw.get(1).copied().unwrap_or(0));
    let carried = raw
        .get(header..(header + length).min(raw.len()))
        .unwrap_or(&[]);
    carried
        .iter()
        .copied()
        .chain(std::iter::repeat(0))
        .take(PAYLOAD_ROOM)
        .collect()
}

fn size_of(kind: &str) -> usize {
    match kind {
        "char" | "uint8_t" | "int8_t" => 1,
        "uint16_t" | "int16_t" => 2,
        "uint32_t" | "int32_t" | "float" => 4,
        _ => 8,
    }
}

fn bytes<const N: usize>(payload: &[u8], at: usize) -> [u8; N] {
    payload
        .get(at..at + N)
        .and_then(|b| b.try_into().ok())
        .unwrap_or([0; N])
}

fn latin1_until_nul(bytes: &[u8]) -> String {
    bytes
        .iter()
        .take_while(|b| **b != 0)
        .map(|b| char::from(*b))
        .collect()
}

fn integer_text(kind: &str, payload: &[u8], at: usize) -> Option<(String, f64)> {
    Some(match kind {
        "uint8_t" => (payload.get(at)?.to_string(), f64::from(*payload.get(at)?)),
        "int8_t" => (
            (*payload.get(at)? as i8).to_string(),
            f64::from(*payload.get(at)? as i8),
        ),
        "uint16_t" => {
            let n = u16::from_le_bytes(bytes(payload, at));
            (n.to_string(), f64::from(n))
        }
        "int16_t" => {
            let n = i16::from_le_bytes(bytes(payload, at));
            (n.to_string(), f64::from(n))
        }
        "uint32_t" => {
            let n = u32::from_le_bytes(bytes(payload, at));
            (n.to_string(), f64::from(n))
        }
        "int32_t" => {
            let n = i32::from_le_bytes(bytes(payload, at));
            (n.to_string(), f64::from(n))
        }
        "uint64_t" => {
            let n = u64::from_le_bytes(bytes(payload, at));
            (n.to_string(), n as f64)
        }
        "int64_t" => {
            let n = i64::from_le_bytes(bytes(payload, at));
            (n.to_string(), n as f64)
        }
        _ => return None,
    })
}

pub fn field_chartable(msgid: u32, wanted: &str) -> bool {
    let base = wanted.split_once('[').map_or(wanted, |(base, _)| base);
    TABLE.get(&msgid).is_some_and(|info| {
        info.fields
            .iter()
            .any(|f| f.name == base && f.kind != "char")
    })
}

pub fn field_number(msgid: u32, payload: &[u8], wanted: &str) -> Option<f64> {
    let info = TABLE.get(&msgid)?;
    let (base, element) = match wanted.split_once('[') {
        Some((base, rest)) => (
            base,
            Some(rest.trim_end_matches(']').parse::<usize>().ok()?),
        ),
        None => (wanted, None),
    };
    let field = info
        .fields
        .iter()
        .find(|f| f.name == base && f.kind != "char")?;
    let at = field.offset + element.unwrap_or(0) * size_of(&field.kind);
    match field.kind.as_str() {
        "float" => Some(f64::from(f32::from_le_bytes(bytes(payload, at)))),
        "double" => Some(f64::from_le_bytes(bytes(payload, at))),
        kind => integer_text(kind, payload, at).map(|(_, value)| value),
    }
    .filter(|value| value.is_finite())
}

pub fn instance_value(msgid: u32, payload: &[u8]) -> String {
    let Some(info) = TABLE.get(&msgid) else {
        return String::new();
    };
    let named = |field: &str| info.fields.iter().find(|f| f.name == field);
    let wanted = match (info.instance.as_deref(), msgid) {
        (Some(name), _) => named(name),
        (None, NAMED_VALUE_FLOAT | NAMED_VALUE_INT | DEBUG_VECT) => named("name"),
        (None, DEBUG) => named("ind"),
        _ => None,
    };
    let Some(field) = wanted else {
        return String::new();
    };
    match field.kind.as_str() {
        "char" if field.array > 0 => latin1_until_nul(
            payload
                .get(field.offset..field.offset + field.array)
                .unwrap_or(&[]),
        )
        .trim()
        .to_string(),
        "char" => payload
            .get(field.offset)
            .map(|b| char::from(*b).to_string())
            .unwrap_or_default(),
        kind => integer_text(kind, payload, field.offset)
            .map(|(text, _)| text)
            .unwrap_or_default(),
    }
}

pub fn display_name(msgid: u32, instance: &str) -> String {
    let name = TABLE
        .get(&msgid)
        .map(|i| i.name.clone())
        .unwrap_or_default();
    match instance.is_empty() {
        true => name,
        false => format!("{name} [{instance}]"),
    }
}

pub fn known(msgid: u32) -> bool {
    TABLE.contains_key(&msgid)
}

pub fn g_format(value: f64, precision: usize) -> String {
    if value.is_nan() {
        return "nan".to_string();
    }
    if value.is_infinite() {
        return if value > 0.0 { "inf" } else { "-inf" }.to_string();
    }
    let precision = precision.max(1);
    let scientific = format!("{:.*e}", precision - 1, value);
    let (mantissa, exponent) = scientific.split_once('e').unwrap_or((&scientific, "0"));
    let exponent: i32 = exponent.parse().unwrap_or(0);
    let trim = |text: String| match text.contains('.') {
        true => text.trim_end_matches('0').trim_end_matches('.').to_string(),
        false => text,
    };
    match exponent >= -4 && exponent < precision as i32 {
        true => trim(format!(
            "{:.*}",
            usize::try_from(precision as i32 - 1 - exponent).unwrap_or(0),
            value
        )),
        false => format!(
            "{}e{}{:02}",
            trim(mantissa.to_string()),
            if exponent < 0 { '-' } else { '+' },
            exponent.abs()
        ),
    }
}

fn utc(ms: i64, pattern: &str) -> String {
    chrono::DateTime::from_timestamp_millis(ms)
        .map(|t| t.format(pattern).to_string())
        .unwrap_or_default()
}

pub fn fields(msgid: u32, payload: &[u8]) -> Vec<Value> {
    let Some(info) = TABLE.get(&msgid) else {
        return Vec::new();
    };
    info.fields
        .iter()
        .flat_map(|field| {
            let elements: Vec<Option<usize>> = match field.array > 0 && field.kind != "char" {
                true => (0..field.array).map(Some).collect(),
                false => vec![None],
            };
            elements.into_iter().map(move |element| {
                let name =
                    element.map_or_else(|| field.name.clone(), |j| format!("{}[{j}]", field.name));
                let at = field.offset + element.unwrap_or(0) * size_of(&field.kind);
                let value = match (field.kind.as_str(), element) {
                    ("char", _) if field.array > 0 => latin1_until_nul(
                        payload
                            .get(field.offset..field.offset + field.array - 1)
                            .unwrap_or(&[]),
                    ),
                    ("char", _) => payload
                        .get(at)
                        .map(|b| char::from(*b).to_string())
                        .unwrap_or_default(),
                    ("float", _) => g_format(f64::from(f32::from_le_bytes(bytes(payload, at))), 10),
                    ("double", _) => g_format(f64::from_le_bytes(bytes(payload, at)), 15),
                    ("uint32_t", None) if msgid == SYSTEM_TIME => utc(
                        i64::from(u32::from_le_bytes(bytes(payload, at))),
                        "%H:%M:%S",
                    ),
                    ("uint64_t", None) if msgid == SYSTEM_TIME => utc(
                        i64::try_from(u64::from_le_bytes(bytes(payload, at)) / 1000).unwrap_or(0),
                        "%Y %m %d %H:%M:%S",
                    ),
                    (kind, _) => integer_text(kind, payload, at)
                        .map(|(text, _)| text)
                        .unwrap_or_default(),
                };
                json!({ "name": name, "type": field.kind, "value": value })
            })
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn signed(msgid: u32, payload: &[u8]) -> Vec<u8> {
        let mut raw = vec![
            0xFD,
            payload.len() as u8,
            0,
            0,
            7,
            1,
            1,
            msgid as u8,
            (msgid >> 8) as u8,
            (msgid >> 16) as u8,
        ];
        raw.extend_from_slice(payload);
        let covered: Vec<u8> = raw[1..]
            .iter()
            .copied()
            .chain([TABLE[&msgid].crc_extra])
            .collect();
        raw.extend(x25(&covered).to_le_bytes());
        raw
    }

    #[test]
    fn a_frame_outside_the_decoded_dialect_is_kept_when_its_checksum_holds() {
        let control = signed(512, &[0x02, 255]);
        let (header, msgid) = undecoded(&control, true).unwrap();
        assert_eq!(
            (
                header.system_id,
                header.component_id,
                header.sequence,
                msgid
            ),
            (1, 1, 7, 512)
        );
        let mut corrupt = control.clone();
        corrupt[10] ^= 1;
        assert_eq!(
            undecoded(&corrupt, true),
            None,
            "a flipped byte fails the checksum and stays dropped"
        );
        assert_eq!(x25(b"123456789"), 0x6F91, "MCRF4XX check value");
        let listed = fields(512, &payload(&control, true));
        assert_eq!(
            (listed[0]["value"].as_str(), listed[1]["value"].as_str()),
            (Some("2"), Some("255"))
        );
    }

    #[test]
    fn g_format_writes_doubles_the_way_qstring_number_g_does() {
        assert_eq!(g_format(f64::from(0.1f32), 10), "0.1000000015");
        assert_eq!(g_format(-1.5, 10), "-1.5");
        assert_eq!(g_format(0.0, 10), "0");
        assert_eq!(g_format(1e20, 10), "1e+20");
        assert_eq!(g_format(1.25e-5, 10), "1.25e-05");
        assert_eq!(g_format(123456789012.0, 10), "1.23456789e+11");
        assert_eq!(g_format(-35.363262, 15), "-35.363262");
        assert_eq!(g_format(f64::NAN, 10), "nan");
    }

    fn frame(msgid: u32, payload: &[u8]) -> Vec<u8> {
        let mut raw = vec![
            0xFD,
            payload.len() as u8,
            0,
            0,
            0,
            1,
            1,
            msgid as u8,
            (msgid >> 8) as u8,
            (msgid >> 16) as u8,
        ];
        raw.extend_from_slice(payload);
        raw.extend([0, 0]);
        raw
    }

    #[test]
    fn a_heartbeat_lists_its_fields_in_xml_order_read_at_their_wire_offsets() {
        let beat = frame(0, &[0x04, 0, 0, 0, 2, 3, 81, 3]);
        let payload = payload(&beat, true);
        let listed: Vec<(String, String)> = fields(0, &payload)
            .iter()
            .map(|f| {
                (
                    f["name"].as_str().unwrap().to_string(),
                    f["value"].as_str().unwrap().to_string(),
                )
            })
            .collect();
        assert_eq!(
            listed,
            vec![
                ("type".into(), "2".into()),
                ("autopilot".into(), "3".into()),
                ("base_mode".into(), "81".into()),
                ("custom_mode".into(), "4".into()),
                ("system_status".into(), "3".into()),
                ("mavlink_version".into(), "0".into())
            ],
            "the trailing zero the sender trimmed reads back as zero"
        );
    }

    #[test]
    fn text_arrays_stop_at_the_terminator_and_numeric_arrays_expand_by_element() {
        let mut status = vec![6u8];
        status.extend(b"ArduCopter V4.5.7");
        let listed = fields(253, &payload(&frame(253, &status), true));
        assert_eq!(listed[1]["value"], "ArduCopter V4.5.7");
        assert_eq!(listed[1]["type"], "char");
        let mut quaternion = vec![0u8; 8];
        [1.0f32, 0.5, 0.25, 0.125]
            .iter()
            .for_each(|v| quaternion.extend(v.to_le_bytes()));
        let listed = fields(61, &payload(&frame(61, &quaternion), true));
        let q: Vec<(String, String)> = listed
            .iter()
            .filter(|f| f["name"].as_str().unwrap_or("").starts_with("q["))
            .map(|f| {
                (
                    f["name"].as_str().unwrap().to_string(),
                    f["value"].as_str().unwrap().to_string(),
                )
            })
            .collect();
        assert_eq!(
            q,
            vec![
                ("q[0]".into(), "1".into()),
                ("q[1]".into(), "0.5".into()),
                ("q[2]".into(), "0.25".into()),
                ("q[3]".into(), "0.125".into())
            ]
        );
    }

    #[test]
    fn a_named_value_is_listed_once_per_name_and_named_in_its_title() {
        let mut named = vec![0u8; 4];
        named.extend(0.5f32.to_le_bytes());
        named.extend(b"batt\0\0\0\0\0\0");
        let payload = payload(&frame(251, &named), true);
        assert_eq!(instance_value(251, &payload), "batt");
        assert_eq!(display_name(251, "batt"), "NAMED_VALUE_FLOAT [batt]");
    }
}
