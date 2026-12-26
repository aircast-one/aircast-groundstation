import XCTest
@testable import Aircast

final class TrafficModuleTests: XCTestCase {
    func testItsServerPageComesFirstAmongTheSafetyPagesUnderAReadableTitle() {
        let pages = ["Remote ID", "Fly View", "ADSB Server", "Video"].map {
            SettingsPageEntry(title: $0, showsLinks: false, showsVideoSources: false, sectionCount: 0)
        }
        XCTAssertEqual(tabPages(.Safety, pages).map(\.title), ["Fly View", "ADSB Server", "Remote ID"])
        XCTAssertEqual(pageTitle("ADSB Server"), "ADS-B server")
    }

    func testItsSwitchIsWordedForAPilot() {
        let fact = Fact(
            path: "settings.adsbVehicleManagerSettings.adsbServerConnectEnabled", name: "adsbServerConnectEnabled", description: "", units: "",
            valueString: "", value: .number(0), enumStrings: [], enumIndex: -1, isBool: true, isString: false, readOnly: false
        )
        XCTAssertEqual(pilotWorded(fact).shortLabel, "Show nearby aircraft (ADS-B)")
    }

    func testARequestCanOpenItsSheet() {
        XCTAssertTrue(REQUESTABLE_SHEETS.contains(TRAFFIC_SHEET))
    }

    func testAContactIsDrawnWithItsHeadingAlertAndLabel() throws {
        let drawn = try XCTUnwrap(trafficFeatures([TrafficMark(latitude: 47, longitude: 8, heading: 90, alert: true, label: "x")]).shapes.first)
        XCTAssertEqual(drawn.attribute(forKey: "heading") as? Double, 90)
        XCTAssertEqual(drawn.attribute(forKey: "alert") as? Bool, true)
        XCTAssertEqual(drawn.attribute(forKey: "label") as? String, "x")
    }
}
