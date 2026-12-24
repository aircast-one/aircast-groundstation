import XCTest
@testable import Aircast

final class DeviceVideoTests: XCTestCase {
    private let served = JSON.parse("""
        {
          "sharing": {"status": {"level": 3, "text": "off"}, "on": false, "needsCloud": true},
          "engineering": {"title": "Engineering", "href": "/settings/engineering", "icon": "server", "summary": "mediamtx"}
        }
        """)

    func testReadsTheVideoPageTheDeviceServes() {
        let view = parseVideo(served)
        XCTAssertEqual(view?.sharing, PublicSharing(status: DeviceBadge(level: 3, text: "off"), on: false, needsCloud: true))
        XCTAssertEqual(view?.engineering, DevicePageLink(title: "Engineering", href: "/settings/engineering", summary: "mediamtx"))
    }

    func testReadsSharingThatIsOnAndTreatsMissingFlagsAsOff() {
        var on = served.object ?? [:]
        on["sharing"] = JSON.parse("""
            {"status": {"level": 0, "text": "on"}, "on": true}
            """)
        XCTAssertEqual(parseVideo(.object(on))?.sharing, PublicSharing(status: DeviceBadge(level: 0, text: "on"), on: true, needsCloud: false))
        var bare = served.object ?? [:]
        bare["sharing"] = .object([:])
        XCTAssertEqual(parseVideo(.object(bare))?.sharing, PublicSharing(status: DeviceBadge(level: 0, text: ""), on: false, needsCloud: false))
    }
}
