import XCTest
@testable import Aircast

final class DeviceStatusChipTests: XCTestCase {
    private func served(_ level: Int) -> JSON? {
        JSON.parse(#"{"origin":"http://falcon.local","view":{"name":"falcon","level":\#(level),"headline":"Camera is not sending video"}}"#)
    }

    func testTheChipNamesTheDeviceAndWhatIsWrongAndHidesOnceItIsReadyOrSilent() {
        let trouble = DeviceTrouble(origin: "http://falcon.local", name: "falcon", level: 2, headline: "Camera is not sending video")
        XCTAssertEqual(deviceTrouble(served(2)), trouble)
        XCTAssertEqual(chipText(trouble), "falcon · Camera is not sending video")
        XCTAssertNil(deviceTrouble(served(0)))
        XCTAssertNil(deviceTrouble(JSON.parse(#"{"origin":"","view":null}"#)))
        XCTAssertNil(deviceTrouble(nil))
    }
}
