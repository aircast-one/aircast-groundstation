use std::ffi::{CStr, c_char, c_int, c_void};
use std::sync::{Mutex, OnceLock};

use jni::JNIEnv;
use jni::objects::GlobalRef;

use super::wfbhost::{FdLibrary, Native, UsbDevice, UsbHooks, UsbRadio, register_usb};
use crate::jnihost::{Arg, class_named, static_call, string_array};

const USB_CLASS: &str = "one/aircast/android/modules/packetradio/WfbUsb";
const LIBRARY: &CStr = c"libqgc_wfb.so";
const RTLD_NOW: c_int = 2;

static USB: OnceLock<GlobalRef> = OnceLock::new();

unsafe extern "C" {
    fn dlopen(name: *const c_char, flags: c_int) -> *mut c_void;
    fn dlsym(handle: *mut c_void, name: *const c_char) -> *mut c_void;
}

pub fn start(env: &mut JNIEnv) {
    let Some(class) = class_named(env, USB_CLASS) else {
        return;
    };
    let _ = USB.set(class);
    if let Some(library) = library() {
        register_usb(UsbRadio {
            library,
            usb: UsbHooks {
                devices,
                open,
                close,
            },
            opened: Mutex::new(None),
        });
    }
}

fn devices() -> Vec<UsbDevice> {
    USB.get()
        .map(|class| string_array(class, "devices"))
        .unwrap_or_default()
        .iter()
        .filter_map(|line| {
            let fields: Vec<&str> = line.split('\t').collect();
            Some(UsbDevice {
                name: fields.first()?.to_string(),
                vendor_id: fields.get(1)?.parse().ok()?,
                product_id: fields.get(2)?.parse().ok()?,
                product: fields.get(3).map(|p| p.to_string()).unwrap_or_default(),
            })
        })
        .collect()
}

fn open(name: &str) -> i32 {
    USB.get()
        .and_then(|class| static_call(class, "open", "(Ljava/lang/String;)I", &[Arg::Text(name)]))
        .and_then(|value| value.i().ok())
        .unwrap_or(-1)
}

fn close(name: &str) {
    if let Some(class) = USB.get() {
        static_call(class, "close", "(Ljava/lang/String;)V", &[Arg::Text(name)]);
    }
}

fn symbol<T>(handle: *mut c_void, name: &CStr) -> Option<T> {
    let found = unsafe { dlsym(handle, name.as_ptr()) };
    (!found.is_null()).then(|| unsafe { std::mem::transmute_copy(&found) })
}

fn library() -> Option<FdLibrary> {
    let handle = unsafe { dlopen(LIBRARY.as_ptr(), RTLD_NOW) };
    (!handle.is_null()).then_some(())?;
    let table: unsafe extern "C" fn() -> *const Native = symbol(handle, c"qgc_wfb_native")?;
    let native = unsafe { table().as_ref() }?;
    Some(FdLibrary {
        native: Native { ..*native },
        start_fd: symbol(handle, c"qgc_wfb_start_fd")?,
        adapter_name: symbol(handle, c"qgc_wfb_adapter_name")?,
    })
}
