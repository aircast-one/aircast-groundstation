import Foundation
import XCTest
@testable import Aircast

final class DeviceViewFixturesTests: XCTestCase {
    private func served(_ page: String) throws -> JSON {
        let fixtures = URL(fileURLWithPath: #filePath)
            .deletingLastPathComponent()
            .deletingLastPathComponent()
            .deletingLastPathComponent()
            .appendingPathComponent("android/app/src/test/resources/aircastd")
        let json = JSON.parse(try String(contentsOf: fixtures.appendingPathComponent("\(page).json"), encoding: .utf8))
        XCTAssertNotNil(json.object, "\(page).json did not parse")
        return json
    }

    func testEveryDevicePageReadsWhatAircastdServes() throws {
        XCTAssertEqual(parseDeviceStatus(try served("aircraft"))?.headline, "Ready to fly")
        XCTAssertFalse(try XCTUnwrap(parseTelemetry(try served("telemetry"))).endpoints.isEmpty)
        XCTAssertFalse(try XCTUnwrap(parseConnect(try served("connect"))).choices.isEmpty)
        XCTAssertFalse(try XCTUnwrap(parseDeviceSettings(try served("device"))).stats.isEmpty)
        XCTAssertNotNil(parseEngineering(try served("engineering")))
        XCTAssertNotNil(parseVideo(try served("video")))
        XCTAssertFalse(try XCTUnwrap(parseRecordings(try served("recordings"))).limit.options.isEmpty)
        XCTAssertEqual(parseDeviceSetup(try served("setup"))?.steps.first?.key, "network")
    }

    func testTheExtensionPagesReadWhatAircastdServes() throws {
        XCTAssertEqual(parseExtensionList(try served("extensions"))?.map(\.name), ["Kite"])
        guard case .folded(let entry) = parseExtensionPage(try served("extensionpage"))?.page?.sections.first?.blocks.first else { return XCTFail("the entry is missing") }
        XCTAssertEqual(entry.key, "f1")
        XCTAssertEqual(entry.blocks.count, 3)
    }

    func testTheConnectionPageReadsWhatAircastdServes() throws {
        XCTAssertEqual(parseNetwork(try served("network"))?.uplink.title, "Wi-Fi (wlan0)")
    }

    func testTheCamerasPageReadsWhatAircastdServes() throws {
        let view = try XCTUnwrap(parseCameras(try served("cameras")))
        XCTAssertEqual(view.cameras.first?.name, "cam2")
        XCTAssertEqual(view.cameras.first?.wizard.name, "cam2")
        XCTAssertTrue(view.add.isNew)
        XCTAssertEqual(view.cameras.first?.setup.extensions.first?.blocks.first?.title, "Send cam2 elsewhere")
    }
}
