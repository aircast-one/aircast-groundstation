import CoreGraphics
import XCTest
@testable import Aircast

final class DeviceLanesTests: XCTestCase {
    func testAChartOpensWithItsOwnDefaultsUntilSomeoneChooses() {
        XCTAssertEqual(laneKeys(nil, ["signal", "bitrate"]), ["signal", "bitrate"])
        XCTAssertEqual(laneKeys(["cpu"], ["signal", "bitrate"]), ["cpu"])
    }

    func testChoosingNothingStaysChosen() {
        XCTAssertEqual(laneKeys([], ["signal"]), [])
    }

    func testAChipAddsTheLaneItNamesAndTakesItAwayAgain() {
        XCTAssertEqual(toggled(["signal"], "cpu"), ["signal", "cpu"])
        XCTAssertEqual(toggled(["signal", "cpu"], "signal"), ["cpu"])
    }

    func testDrawsTheChartTheCoreComputedInTheCoresPlotUnits() {
        let chart = parseLanesChart(JSON.parse("""
            {"lanes":[{"key":"signal","label":"Modem signal","short":"Signal","peak":"41%","shown":true,
              "lines":[[[0,5],[25,50.5]],[[75,95],[100,5]]],
              "grid":[{"y":72.5,"label":"25%"}],
              "markers":[{"x":50,"label":"14:02:05 modem","index":1}],
              "readings":["14:00:00 · 80% · 4G","14:00:30 · no reading"],
              "ticks":[{"x":0,"label":"14:00"}],
              "span":"6m in all"}],
            "spans":[{"label":"Sortie 1","from":0.1,"to":0.9}]}
            """))
        let lane = chart?.lanes.first
        XCTAssertEqual(lane?.lines, [[CGPoint(x: 0, y: 5), CGPoint(x: 25, y: 50.5)], [CGPoint(x: 75, y: 95), CGPoint(x: 100, y: 5)]])
        XCTAssertEqual(lane?.markers.first, ChartMarker(x: 50, label: "14:02:05 modem", level: DeviceLevel.Neutral, index: 1))
        XCTAssertEqual(lane?.grid.first, ChartGrid(y: 72.5, label: "25%"))
        XCTAssertEqual(lane?.readings[1], "14:00:30 · no reading")
        XCTAssertEqual(lane?.shown, true)
        XCTAssertEqual(chart?.spans.first, ChartSpan(label: "Sortie 1", from: 0.1, to: 0.9))
        XCTAssertNil(parseLanesChart(nil))
    }

    func testACursorSnapsToTheNearestSampleOfTheLaneItIsUnder() {
        XCTAssertEqual(sampleAt(3, 0.9), LaneSample(index: 2, x: 100))
        XCTAssertEqual(sampleAt(5, 0.3), LaneSample(index: 1, x: 25))
        XCTAssertEqual(sampleAt(1, 0.7), LaneSample(index: 0, x: 0))
        XCTAssertNil(sampleAt(0, 0.5))
    }

    func testADragInsideAZoomNarrowsTheZoomItIsIn() {
        XCTAssertEqual(composeZoom(nil, 0.6, 0.2), Zoom(from: 0.2, to: 0.6))
        XCTAssertEqual(composeZoom(Zoom(from: 0.5, to: 1.0), 0.0, 0.5), Zoom(from: 0.5, to: 0.75))
    }

    func testAShareVersionShowsTheRenderTheCoreIsFollowingForIt() {
        let video = PageVideo(camera: "cam2", url: "", size: "1.2 MB", from: "20260922T140210", to: "20260922T141240", share: true)
        XCTAssertEqual(renderPath(video), "view.deviceRender(cam2,20260922T140210,20260922T141240)")
        XCTAssertEqual(parseRender(nil), VideoRender(canStart: true, progress: "", error: "", url: "", expiry: ""))
        XCTAssertEqual(
            parseRender(JSON.parse(#"{"canStart":false,"progress":"","error":"","url":"https://r2/x.mp4","expiry":"Link works until 22 Oct"}"#)),
            VideoRender(canStart: false, progress: "", error: "", url: "https://r2/x.mp4", expiry: "Link works until 22 Oct")
        )
    }
}
