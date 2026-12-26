import XCTest
@testable import Aircast

final class Viewer3DModuleTests: XCTestCase {
    func testItsPageFollowsTheMapsPageUnderControl() {
        let pages = ["3D Viewer", "Maps", "Fly View"].map { SettingsPageEntry(title: $0, showsLinks: false, showsVideoSources: false, sectionCount: 1) }
        XCTAssertEqual(tabPages(.Control, pages).map(\.title), ["Fly View", "Maps", "3D Viewer"])
    }

    func testTheViewerSettingIsUnknownUntilTheCoreSaysSo() {
        XCTAssertNil(viewer3dEnabled(nil))
        XCTAssertNil(viewer3dEnabled(JSON.parse(#"{"kind":"object"}"#)))
        XCTAssertEqual(viewer3dEnabled(JSON.parse(#"{"enabled":true}"#)), true)
        XCTAssertEqual(viewer3dEnabled(JSON.parse(#"{"enabled":false}"#)), false)
    }
}
