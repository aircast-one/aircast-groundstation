import Foundation

struct PageField: Equatable {
    let name: String
    let label: String
    let type: String
    let value: String
    let placeholder: String
    let hint: String
    let options: [DeviceOption]
    let required: Bool
}

struct PageForm: Equatable {
    let label: String
    let method: DeviceMethod
    let path: String
    let success: String
    let confirm: String
    let danger: Bool
    let values: [String: String]
    let fields: [PageField]
    let note: String
}

struct PageItem: Equatable {
    let title: String
    let when: String
    let lines: [String]
    let badges: [DeviceBadge]
    let actions: [PageForm]
}

struct PageToggle: Equatable {
    let label: String
    let on: Bool
    let start: PageForm
    let stop: PageForm
}

struct PageMoment: Equatable {
    let index: Int
    let at: String
    let text: String
    let level: Int
    let note: String
    let badge: String
    let minor: Bool
}

struct PageVideo: Equatable {
    let camera: String
    let url: String
    let size: String
    let from: String
    let to: String
    let share: Bool
}

struct TimelinePart: Equatable {
    let title: String
    let span: String
    let videos: [PageVideo]
    let moments: [PageMoment]
}

struct BlockLink: Equatable {
    let label: String
    let path: String
    let copy: String
}

struct BlockRow: Equatable {
    let title: String
    let text: String
    let badge: DeviceBadge?
    let signal: Double?
}

struct FoldedBlock: Equatable {
    let key: String
    let title: String
    let text: String
    let badge: DeviceBadge?
    let open: Bool
    let toggle: PageToggle?
    let blocks: [PageBlock]
}

indirect enum PageBlock: Equatable {
    case text(String)
    case alert(DeviceBadge)
    case row(BlockRow)
    case details([CameraFact])
    case chart(DeviceChartView)
    case list(String, [PageItem])
    case form(PageForm)
    case address(String)
    case timeline([TimelinePart])
    case lanes(JSON)
    case links([BlockLink])
    case folded(FoldedBlock)
}

struct PageSection: Equatable {
    let title: String
    let blocks: [PageBlock]
}

struct ExtensionPage: Equatable {
    let status: DeviceBadge
    let sections: [PageSection]
}

struct ExtensionPageView: Equatable {
    let id: String
    let name: String
    let installed: Bool
    let running: Bool
    let settings: String
    let page: ExtensionPage?
}

struct CameraExtension: Equatable {
    let id: String
    let name: String
    let href: String
    let running: Bool
    let blocks: [FoldedBlock]
}

struct DeviceExtension: Equatable {
    let id: String
    let name: String
    let state: String
    let level: Int
}

private let TONE_LEVELS = ["ok": DeviceLevel.Ready, "attention": DeviceLevel.Warn, "problem": DeviceLevel.Blocked]

private func toneLevel(_ json: JSON) -> Int { TONE_LEVELS[json["tone"].string] ?? DeviceLevel.Neutral }

private func toneBadge(_ json: JSON) -> DeviceBadge { DeviceBadge(level: toneLevel(json), text: json["text"].string) }

private func optToneBadge(_ json: JSON) -> DeviceBadge? { json["badge"].objectOrNil.map(toneBadge) }

private func parseField(_ json: JSON) -> PageField {
    PageField(
        name: json["name"].string,
        label: json["label"].string,
        type: json["type"].string,
        value: json["value"].string,
        placeholder: json["placeholder"].string,
        hint: json["hint"].string,
        options: parseOptions(json, "options"),
        required: json["required"].bool
    )
}

private func parseForm(_ json: JSON) -> PageForm? {
    DeviceMethod(rawValue: json["method"].string).map {
        PageForm(
            label: json["label"].string,
            method: $0,
            path: json["path"].string,
            success: json["success"].string,
            confirm: json["confirm"].string,
            danger: json["danger"].bool,
            values: (json["values"].object ?? [:]).mapValues(\.string),
            fields: json["fields"].objects.map(parseField),
            note: json["note"].string
        )
    }
}

private func parseItem(_ json: JSON) -> PageItem {
    PageItem(
        title: json["title"].string,
        when: json["when"].string,
        lines: json["lines"].strings,
        badges: json["badges"].objects.map(toneBadge),
        actions: json["actions"].objects.compactMap(parseForm)
    )
}

private func parseToggle(_ json: JSON) -> PageToggle? {
    guard let start = parseForm(json["start"]), let stop = parseForm(json["stop"]) else { return nil }
    return PageToggle(label: json["label"].string, on: json["on"].bool, start: start, stop: stop)
}

private func lastReading(_ values: [Double], _ unit: String) -> String {
    guard let last = values.last, last >= 0 else { return "no reading" }
    return unit == "percent" ? "\(Int(last.rounded()))%" : "\(Int(last.rounded())) \(unit)".trimmed
}

private func parsePageChart(_ json: JSON) -> PageBlock? {
    let chart = json["chart"]
    let values = chart["values"].array.compactMap(\.numberOrNil)
    guard values.count > 1 else { return nil }
    let badge = optToneBadge(json)
    let said = json["text"].string.ifEmpty(lastReading(values, chart["unit"].string))
    return .chart(
        DeviceChartView(
            label: json["title"].string,
            values: values,
            max: chart["max"].int(100),
            value: badge.map { "\(said) · \($0.text)" } ?? said,
            level: badge?.level ?? DeviceLevel.Neutral
        )
    )
}

private func parsePageVideo(_ json: JSON) -> PageVideo {
    PageVideo(
        camera: json["camera"].string,
        url: json["url"].string,
        size: json["size"].string,
        from: json["from"].string,
        to: json["to"].string,
        share: json["share"].bool
    )
}

private func parseMoment(_ index: Int, _ json: JSON) -> PageMoment {
    PageMoment(
        index: index,
        at: json["at"].string,
        text: json["text"].string,
        level: toneLevel(json),
        note: json["note"].string,
        badge: json["badge"].string,
        minor: json["minor"].bool
    )
}

private func parseTimeline(_ json: JSON) -> [TimelinePart] {
    let parts = json["timeline"].objects
    return parts.enumerated().map { at, part in
        let before = parts.prefix(at).reduce(0) { $0 + $1["moments"].objects.count }
        return TimelinePart(
            title: part["title"].string,
            span: part["span"].string,
            videos: part["videos"].objects.map(parsePageVideo),
            moments: part["moments"].objects.enumerated().map { parseMoment(before + $0.offset, $0.element) }
        )
    }
}

private func parseFolded(_ json: JSON) -> FoldedBlock {
    FoldedBlock(
        key: json["key"].string,
        title: json["title"].string,
        text: json["text"].string,
        badge: optToneBadge(json),
        open: json["open"].bool,
        toggle: parseToggle(json["toggle"]),
        blocks: parseBlocks(json)
    )
}

private func parseBlock(_ json: JSON) -> PageBlock? {
    let text = json["text"].string
    switch json["type"].string {
    case "text": return .text(text)
    case "alert": return .alert(toneBadge(json))
    case "row":
        return .row(BlockRow(title: json["title"].string, text: text, badge: optToneBadge(json), signal: json["signal"].numberOrNil.map { min(max($0, 0), 100) }))
    case "details": return .details(json["details"].objects.map { CameraFact(label: $0["label"].string, value: $0["value"].string) })
    case "chart": return parsePageChart(json)
    case "list": return .list(text, json["items"].objects.map(parseItem))
    case "form": return parseForm(json["form"]).map { .form($0) }
    case "address": return .address(json["path"].string)
    case "timeline": return .timeline(parseTimeline(json))
    case "lanes": return json["lanes"]["lanes"].objects.isEmpty ? nil : .lanes(json["lanes"])
    case "links": return .links(json["links"].objects.map { BlockLink(label: $0["label"].string, path: $0["path"].string, copy: $0["copy"].string) })
    case "folded": return .folded(parseFolded(json))
    default: return nil
    }
}

private func parseBlocks(_ json: JSON) -> [PageBlock] { json["blocks"].objects.compactMap(parseBlock) }

func parseExtensionPage(_ json: JSON) -> ExtensionPageView? {
    ExtensionPageView(
        id: json["id"].string,
        name: json["name"].string,
        installed: json["installed"].bool,
        running: json["running"].bool,
        settings: json["settings"].string,
        page: json["page"].objectOrNil.map {
            ExtensionPage(status: toneBadge($0["status"]), sections: $0["sections"].objects.map { PageSection(title: $0["title"].string, blocks: parseBlocks($0)) })
        }
    )
}

func parseCameraExtensions(_ json: JSON?) -> [CameraExtension] {
    (json?["extensions"].objects ?? []).map {
        CameraExtension(
            id: $0["id"].string,
            name: $0["name"].string,
            href: $0["href"].string,
            running: $0["running"].bool,
            blocks: parseBlocks($0).compactMap { if case .folded(let block) = $0 { block } else { nil } }
        )
    }
}

private let EXTENSION_STATES: [String: (String, Int)] = [
    "running": ("Running", DeviceLevel.Ready),
    "crashing": ("Keeps crashing", DeviceLevel.Blocked),
    "stopped": ("Stopped", DeviceLevel.Neutral),
]

func parseExtensionList(_ json: JSON) -> [DeviceExtension]? {
    json["extensions"].arrayOrNil?.filter { $0.object != nil }.map {
        let state = $0["state"].string
        let shown = EXTENSION_STATES[state] ?? (state, DeviceLevel.Neutral)
        return DeviceExtension(id: $0["id"].string, name: $0["name"].string, state: shown.0, level: shown.1)
    }
}

func cameraAnchor(_ id: String, _ key: String) -> String { key.isEmpty ? "cam-ext-\(id)" : "cam-ext-\(id)-\(key)" }

func entryAnchor(_ key: String) -> String { "entry-\(key)" }

func entryLink(_ base: String, _ path: String, _ key: String) -> String { "\(base)#device=\(uriComponent("\(path)#\(entryAnchor(key))"))" }

func hasMoments(_ parts: [TimelinePart]) -> Bool { parts.contains { !$0.moments.isEmpty } }

func opensOnAlerts(_ parts: [TimelinePart]) -> Bool { parts.contains { $0.moments.contains { !$0.minor } } }

func formParts(_ form: PageForm, _ values: [String: String]) -> [String: String] {
    let typed = form.fields
        .filter { $0.type != "file" && ($0.type != "checkbox" || !(values[$0.name] ?? $0.value).isEmpty) }
        .map { ($0.name, $0.type == "checkbox" ? "1" : values[$0.name] ?? $0.value) }
    return form.values.merging(typed) { _, field in field }
}

func missingField(_ form: PageForm, _ values: [String: String], _ files: [String: URL]) -> PageField? {
    form.fields.first { $0.required && ($0.type == "file" ? files[$0.name] == nil : (values[$0.name] ?? $0.value).trimmed.isEmpty) }
}

func uploads(_ form: PageForm) -> Bool { form.fields.contains { $0.type == "file" } }

func formRequest(_ form: PageForm) -> DeviceRequest {
    DeviceRequest(method: form.method, path: form.path, body: form.values.isEmpty ? nil : deviceBody(form.values))
}

func formConfirm(_ form: PageForm) -> ActionConfirm? { form.confirm.isEmpty ? nil : ActionConfirm(title: form.label, text: form.confirm, confirm: form.label) }

func shareText(_ video: PageVideo) -> String {
    "Send about \(video.size) of \(video.camera) video to Aircast cloud to burn the telemetry in? It goes over this device's internet connection — on cellular it counts against the data plan."
}
