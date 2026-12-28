use groundstation::router::{Backend, Core};
use groundstation::settingsstore::Owner;
use groundstation::vehiclefacade::Facade;
use serde_json::{Value, json};

struct NoHost;

impl Backend for NoHost {
    fn get(&self, _path: &str) -> String {
        json!({ "kind": "null" }).to_string()
    }
    fn get_fields(&self, _path: &str, _fields: &str) -> String {
        json!({ "kind": "null" }).to_string()
    }
    fn set(&self, _path: &str, _value: &str) -> String {
        json!({ "ok": false, "reason": "no host" }).to_string()
    }
    fn invoke(&self, _path: &str, _args: &str) -> String {
        json!({ "ok": false, "reason": "no host" }).to_string()
    }
    fn watch(&self, _paths: &[String]) {}
}

type Plan = Core<Owner<Facade<NoHost>>>;

fn succeeded(answer: &str) -> Value {
    let answer: Value = serde_json::from_str(answer).unwrap();
    assert_eq!(answer["ok"], true, "{answer}");
    answer
}

fn insert(core: &Plan, kind: &str, latitude: f64) -> u64 {
    let args = json!([kind, latitude, 8.0, -1]).to_string();
    succeeded(&core.invoke("mission.insert", &args))["index"]
        .as_u64()
        .unwrap()
}

fn invoke(core: &Plan, path: &str, args: Value) {
    succeeded(&core.invoke(path, &args.to_string()));
}

fn write(core: &Plan, item: u64, property: &str, value: Value) {
    succeeded(&core.set(
        &format!("plan.missionController.visualItems.{item}.{property}"),
        &json!({ "value": value }).to_string(),
    ));
}

fn items() -> Value {
    groundstation::plandoc::save(&groundstation::coreplan::current_document())["mission"]["items"]
        .clone()
}

fn undone(core: &Plan) -> Value {
    invoke(core, "plan.undo", json!([]));
    items()
}

fn at(latitude: f64) -> Value {
    json!({ "latitude": latitude, "longitude": 8.0 })
}

#[test]
fn quick_edits_undo_one_action_at_a_time_and_a_continuous_edit_undoes_whole() {
    let scratch = std::env::temp_dir().join(format!("plan-undo-{}", std::process::id()));
    std::fs::create_dir_all(&scratch).unwrap();
    groundstation::settingsstore::open(&scratch.join("settings.ini"));
    let core = Core::new(Owner(Facade(NoHost)));
    succeeded(&core.set("plan.undoTracking", r#"{"value":true}"#));

    invoke(&core, "plan.removeAll", json!([]));
    insert(&core, "waypoint", 47.0);
    let first = items();
    let last = insert(&core, "waypoint", 47.1);
    let added = items();
    write(&core, last, "cameraSection.cameraAction", json!(6));
    let photo = items();
    invoke(&core, "core.plan.moveItem", json!([last, -1]));
    assert_ne!(items(), photo);
    assert_eq!(undone(&core), photo, "undo takes back the move alone");
    assert_eq!(undone(&core), added, "then the photo");
    assert_eq!(undone(&core), first, "then the second waypoint");
    assert_eq!(
        undone(&core),
        json!([]),
        "a first waypoint and the takeoff it brought are one action"
    );

    let item = insert(&core, "waypoint", 47.0);
    let placed = items();
    [47.01, 47.02, 47.03]
        .iter()
        .for_each(|latitude| write(&core, item, "coordinate", at(*latitude)));
    let dragged = items();
    [60, 70, 80]
        .iter()
        .for_each(|altitude| write(&core, item, "altitude", json!(altitude)));
    let raised = items();
    [6.0, 7.0].iter().for_each(|speed| {
        write(&core, item, "speedSection.specifyFlightSpeed", json!(true));
        write(&core, item, "speedSection.flightSpeed", json!(speed));
    });
    assert_eq!(undone(&core), raised, "the speed slider is one step");
    assert_eq!(undone(&core), dragged, "the altitude slider is one step");
    assert_eq!(undone(&core), placed, "the drag is one step");

    let next = insert(&core, "waypoint", 47.1);
    let both = items();
    invoke(&core, "core.plan.placeDrop", json!([item]));
    let dropped = items();
    invoke(&core, "core.plan.placeDrop", json!([next + 1]));
    assert_ne!(items(), dropped);
    assert_eq!(undone(&core), dropped, "each drop is its own step");
    assert_eq!(undone(&core), both);
    assert_eq!(undone(&core), placed);

    let survey = insert(&core, "survey", 47.2);
    let shape = format!("plan.missionController.visualItems.{survey}.surveyAreaPolygon");
    let corners = json!([[at(47.2), at(47.21), { "latitude": 47.21, "longitude": 8.01 }, { "latitude": 47.2, "longitude": 8.01 }]]);
    invoke(&core, &format!("{shape}.clear"), json!([]));
    invoke(&core, &format!("{shape}.appendVertices"), corners);
    let drawn = items();
    invoke(&core, &format!("{shape}.removeVertex"), json!([0]));
    let trimmed = items();
    write(&core, survey, "gridAngle", json!(30));
    write(&core, survey, "gridAngle", json!(40));
    assert_ne!(items(), trimmed);
    assert_eq!(undone(&core), trimmed, "turning the grid is one step");
    assert_eq!(undone(&core), drawn, "removing a corner is its own step");
    assert_eq!(
        undone(&core),
        placed,
        "a new survey and the outline drawn for it are one action"
    );
}
