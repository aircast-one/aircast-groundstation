import XCTest
@testable import Aircast

final class InspectorModuleTests: XCTestCase {
    func testItSitsUnderVibrationOnTheAnalyzeListAndNeedsAVehicle() throws {
        let page = try XCTUnwrap(inspectorModule.tools.first).page
        let at = try XCTUnwrap(ANALYZE_PAGES.firstIndex(of: page))
        XCTAssertEqual(ANALYZE_PAGES[at - 1], .Vibration)
        XCTAssertEqual(analyzeGate(page, false), "Requires a connected vehicle")
        XCTAssertNil(analyzeGate(page, true))
    }

    func testItsRowReadsTheTotalMessageRate() {
        XCTAssertEqual(inspectorRateText(JSON.parse(#"{"available":true,"messages":[{"rateHz":5.0},{"rateHz":10.4},{"rateHz":0}]}"#)), "15 messages/s")
        XCTAssertNil(inspectorRateText(JSON.parse(#"{"available":true,"messages":[]}"#)))
    }
}
