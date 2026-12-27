use std::io::Write;
use std::path::{Path, PathBuf};

const EXCLUDED: [&str; 5] = ["AP_Periph-", "Blimp-", "Copter-3.", "Plane-3.", "Rover-3."];

fn native_synthetic() {
    let target = std::env::var("CARGO_CFG_TARGET_OS").unwrap_or_default();
    let feature = |name: &str| std::env::var_os(format!("CARGO_FEATURE_{name}")).is_some();
    println!("cargo:rustc-check-cfg=cfg(native_synthetic)");
    if feature("SYNTHETIC")
        && ((target == "android" && feature("JNI_HOST"))
            || ((target == "ios" || target == "macos" || target == "windows")
                && feature("NATIVE_HOST")))
    {
        println!("cargo:rustc-cfg=native_synthetic");
    }
}

fn hosted_serial() {
    let target = std::env::var("CARGO_CFG_TARGET_OS").unwrap_or_default();
    let family = std::env::var("CARGO_CFG_TARGET_FAMILY").unwrap_or_default();
    println!("cargo:rustc-check-cfg=cfg(hosted_serial)");
    if target == "android" || target == "ios" || family.split(',').any(|f| f == "wasm") {
        println!("cargo:rustc-cfg=hosted_serial");
    }
}

fn module(root: &Path, line: &str) -> (String, PathBuf) {
    let outside = root.join("..").join(line);
    let (name, core) = match line.contains('/') {
        true => (
            outside
                .file_name()
                .map_or_else(String::new, |name| name.to_string_lossy().into_owned()),
            outside.join("core"),
        ),
        false => (line.to_string(), root.join("src/modules").join(line)),
    };
    assert!(
        core.join("mod.rs").is_file(),
        "modules.txt names {line}, but there is no {}",
        core.join("mod.rs").display()
    );
    assert!(
        !name.is_empty()
            && name
                .chars()
                .all(|c| c.is_ascii_lowercase() || c.is_ascii_digit()),
        "modules.txt names {line}: a module folder is named in lower-case letters and digits only"
    );
    println!("cargo:rerun-if-changed={}", core.display());
    (name, core)
}

fn modules() {
    let root = std::env::var("CARGO_MANIFEST_DIR").expect("cargo sets the crate root");
    let root = Path::new(&root);
    let list = root.join("../modules.txt");
    println!("cargo:rerun-if-changed={}", list.display());
    let installed: Vec<(String, PathBuf)> = std::fs::read_to_string(list)
        .expect("modules.txt lists the modules to build in")
        .lines()
        .map(str::trim)
        .filter(|line| !line.is_empty())
        .map(|line| module(root, line))
        .collect();
    let each = |line: &dyn Fn(&str, &Path) -> String| -> String {
        installed
            .iter()
            .map(|(name, core)| line(name, core))
            .collect()
    };
    let generated = [
        each(&|name, core| format!("#[path = {:?}]\npub mod {name};\n", core.join("mod.rs"))),
        format!(
            "pub const INSTALLED: &[&Module] = &[{}];\n",
            each(&|name, _| format!("&{name}::MODULE, "))
        ),
        format!(
            "#[cfg(test)]\npub const SOURCES: &[&[(&str, &str)]] = &[{}];\n",
            each(&|name, _| format!("{name}::SOURCES, "))
        ),
        format!(
            "#[cfg(test)]\npub const RECORDED_FACTS: &[&str] = &[{}];\n",
            each(&|_, core| {
                let facts = core.join("settings-facts-by-qgc.json");
                facts
                    .is_file()
                    .then(|| format!("include_str!({facts:?}), "))
                    .unwrap_or_default()
            })
        ),
    ];
    let out = std::env::var("OUT_DIR").expect("OUT_DIR");
    std::fs::write(Path::new(&out).join("modules.rs"), generated.concat())
        .expect("module list written");
}

fn main() {
    native_synthetic();
    hosted_serial();
    modules();
    println!("cargo:rerun-if-env-changed=QGC_APM_PARAMS_DIR");
    let out = std::env::var("OUT_DIR").expect("OUT_DIR");
    let cache = concat!(env!("CARGO_MANIFEST_DIR"), "/../.cache/CPM/ardupilotparams");
    println!("cargo:rerun-if-changed={cache}");
    let cached = || {
        std::fs::read_dir(cache)
            .ok()?
            .filter_map(Result::ok)
            .map(|entry| entry.path())
            .find(|path| path.join("Copter-4.5").is_dir())
            .map(|path| path.to_string_lossy().into_owned())
    };
    let source = std::env::var("QGC_APM_PARAMS_DIR")
        .ok()
        .filter(|dir| Path::new(dir).is_dir())
        .or_else(cached);
    let entries: Vec<(String, String)> = source
        .iter()
        .flat_map(|dir| {
            println!("cargo:rerun-if-changed={dir}");
            std::fs::read_dir(dir)
                .into_iter()
                .flatten()
                .filter_map(Result::ok)
                .map(|entry| entry.path())
        })
        .filter_map(|path| {
            let name = path.file_name()?.to_str()?.to_string();
            let pdef = path.join("apm.pdef.json");
            (pdef.is_file() && !EXCLUDED.iter().any(|prefix| name.starts_with(prefix)))
                .then_some((name, pdef.to_string_lossy().into_owned()))
        })
        .collect();
    let fetched = std::env::var("CARGO_CFG_TARGET_FAMILY")
        .unwrap_or_default()
        .split(',')
        .any(|family| family == "wasm");
    let table: Vec<String> = entries
        .iter()
        .map(|(name, pdef)| {
            let bytes = std::fs::read(pdef).expect("pdef readable");
            let target = Path::new(&out).join(format!("{name}.json.gz"));
            let mut encoder = flate2::write::GzEncoder::new(
                std::fs::File::create(&target).expect("gz writable"),
                flate2::Compression::best(),
            );
            encoder.write_all(&bytes).expect("gz written");
            encoder.finish().expect("gz finished");
            format!(
                "    ({name:?}, include_bytes!({:?})),",
                target.to_string_lossy()
            )
        })
        .collect();
    let generated = match fetched {
        true => String::new(),
        false => format!(
            "pub const APM_PARAMETER_FILES: &[(&str, &[u8])] = &[\n{}\n];\n",
            table.join("\n")
        ),
    };
    std::fs::write(Path::new(&out).join("apm_parameter_files.rs"), generated)
        .expect("table written");
}
