import Foundation
import SwiftUI

func laneKeys(_ saved: [String]?, _ defaults: [String]) -> [String] { saved ?? defaults }

func toggled(_ keys: [String], _ key: String) -> [String] { keys.contains(key) ? keys.filter { $0 != key } : keys + [key] }

private func lanesKey(_ ext: String) -> String { "lanes.\(ext)" }

func storedLanes(_ ext: String) -> [String]? { readStored(lanesKey(ext)).map { $0.split(separator: ",").map(String.init).filter { !$0.isEmpty } } }

func storeLanes(_ ext: String, _ keys: [String]) { writeStored(lanesKey(ext), keys.joined(separator: ",")) }

struct Zoom: Equatable {
    var from: Double
    var to: Double
}

func composeZoom(_ current: Zoom?, _ a: Double, _ b: Double) -> Zoom {
    let window = current ?? Zoom(from: 0, to: 1)
    let span = window.to - window.from
    return Zoom(from: window.from + min(a, b) * span, to: window.from + max(a, b) * span)
}

let MIN_BRUSH = 0.02

struct ChartGrid: Equatable {
    let y: CGFloat
    let label: String
}

struct ChartTick: Equatable {
    let x: CGFloat
    let label: String
}

struct ChartMarker: Equatable {
    let x: CGFloat
    let label: String
    let level: Int
    let index: Int
}

struct ChartLane: Equatable {
    let key: String
    let label: String
    let short: String
    let peak: String
    let shown: Bool
    let lines: [[CGPoint]]
    let grid: [ChartGrid]
    let markers: [ChartMarker]
    let readings: [String]
    let ticks: [ChartTick]
    let span: String
}

struct ChartSpan: Equatable {
    let label: String
    let from: Double
    let to: Double
}

struct LanesChart: Equatable {
    let lanes: [ChartLane]
    let spans: [ChartSpan]
}

private let LANES_CHART = "deviceFlight.chart"

private func plotUnit(_ json: JSON) -> CGFloat { CGFloat(json.double ?? .nan) }

private func parseChartLane(_ json: JSON) -> ChartLane {
    ChartLane(
        key: json["key"].string,
        label: json["label"].string,
        short: json["short"].string,
        peak: json["peak"].string,
        shown: json["shown"].bool,
        lines: json["lines"].array.compactMap(\.arrayOrNil).map { run in
            run.filter { $0.arrayOrNil != nil }.map { CGPoint(x: plotUnit($0[0]), y: plotUnit($0[1])) }
        },
        grid: json["grid"].objects.map { ChartGrid(y: plotUnit($0["y"]), label: $0["label"].string) },
        markers: json["markers"].objects.map {
            ChartMarker(x: plotUnit($0["x"]), label: $0["label"].string, level: $0["level"].int(DeviceLevel.Neutral), index: $0["index"].int(0))
        },
        readings: json["readings"].strings,
        ticks: json["ticks"].objects.map { ChartTick(x: plotUnit($0["x"]), label: $0["label"].string) },
        span: json["span"].string
    )
}

func parseLanesChart(_ json: JSON?) -> LanesChart? {
    guard let json else { return nil }
    return LanesChart(
        lanes: json["lanes"].objects.map(parseChartLane),
        spans: json["spans"].objects.map { ChartSpan(label: $0["label"].string, from: $0["from"].double(0), to: $0["to"].double(1)) }
    )
}

func lanesChart(_ lanes: JSON, _ zoom: Zoom?) async -> LanesChart? {
    let from = zoom?.from, to = zoom?.to
    let answer: JSON? = await offMain { Qgc.call(LANES_CHART, lanes, from, to) }
    return parseLanesChart(answer?["result"].objectOrNil)
}

struct LaneSample: Equatable {
    let index: Int
    let x: CGFloat
}

func sampleAt(_ count: Int, _ fraction: Double) -> LaneSample? {
    guard count > 0 else { return nil }
    let index = min(max(Int((fraction * Double(count - 1)).rounded()), 0), count - 1)
    return LaneSample(index: index, x: count > 1 ? CGFloat(index) / CGFloat(count - 1) * 100 : 0)
}

struct VideoRender: Equatable {
    let canStart: Bool
    let progress: String
    let error: String
    let url: String
    let expiry: String
}

private let VIDEO_RENDER = "deviceFlight.render"

func renderPath(_ video: PageVideo) -> String { "view.deviceRender(\(video.camera),\(video.from),\(video.to))" }

func parseRender(_ json: JSON?) -> VideoRender {
    VideoRender(
        canStart: json?["canStart"].bool(true) ?? true,
        progress: json?["progress"].string ?? "",
        error: json?["error"].string ?? "",
        url: json?["url"].string ?? "",
        expiry: json?["expiry"].string ?? ""
    )
}

func requestRender(_ video: PageVideo) async -> Bool {
    let camera = video.camera, from = video.from, to = video.to
    return await offMain { Qgc.invoke(VIDEO_RENDER, camera, from, to) }
}
