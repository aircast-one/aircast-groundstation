use std::sync::OnceLock;

use jni::JNIEnv;
use jni::objects::GlobalRef;

use super::platformdisk::{Disk, Hooks, install};
use crate::jnihost::{Arg, class_named, static_call, string_array};

const DISKS_CLASS: &str = "one/aircast/android/modules/flasher/UsbDisks";

static DISKS: OnceLock<GlobalRef> = OnceLock::new();

pub fn start(env: &mut JNIEnv) {
    let Some(class) = class_named(env, DISKS_CLASS) else {
        return;
    };
    let _ = DISKS.set(class);
    install(Hooks { disks, open, close });
}

fn disks() -> Vec<Disk> {
    DISKS
        .get()
        .map(|class| string_array(class, "devices"))
        .unwrap_or_default()
        .iter()
        .filter_map(|line| line.split_once('\t'))
        .map(|(id, name)| Disk {
            id: id.to_string(),
            name: name.to_string(),
        })
        .collect()
}

fn open(id: &str) -> i32 {
    DISKS
        .get()
        .and_then(|class| static_call(class, "open", "(Ljava/lang/String;)I", &[Arg::Text(id)]))
        .and_then(|value| value.i().ok())
        .unwrap_or(-1)
}

fn close(id: &str) {
    if let Some(class) = DISKS.get() {
        static_call(class, "close", "(Ljava/lang/String;)V", &[Arg::Text(id)]);
    }
}
