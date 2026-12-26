import XCTest
@testable import Aircast

final class GeoTagModuleTests: XCTestCase {
    func testItSitsUnderTheFlightLogsAndWorksWithNoVehicle() throws {
        let page = try XCTUnwrap(geotagModule.tools.first).page
        let at = try XCTUnwrap(ANALYZE_PAGES.firstIndex(of: page))
        XCTAssertEqual(ANALYZE_PAGES[at - 1], .LogDownload)
        XCTAssertNil(analyzeGate(page, false))
    }
}
