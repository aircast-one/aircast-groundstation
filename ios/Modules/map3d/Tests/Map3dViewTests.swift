import XCTest
@testable import Aircast

final class Map3dViewTests: XCTestCase {
    func testThe3dMapWaitsForAnAircraftUnlessItHoldsASpotThenSaysNothingOnceItHasDrawn() {
        let following = map3dState(nil)
        let holding = map3dState(JSON.parse(#"{"heading":0,"following":false,"aircraft":false}"#))
        XCTAssertEqual(map3dNote(nil, following), LOOKING_TITLE)
        XCTAssertEqual(map3dNote(JSON.parse(#"{"available":false,"native":true}"#), following), LOOKING_TITLE)
        XCTAssertEqual(map3dNote(JSON.parse(#"{"available":false,"draw":"loading"}"#), holding), "Loading 3D view…")
        XCTAssertEqual(map3dNote(JSON.parse(#"{"available":true,"draw":"loading"}"#), following), "Loading 3D view…")
        XCTAssertNil(map3dNote(JSON.parse(#"{"available":true,"draw":"drawn"}"#), following))
    }

    func testThe3dMapStateFollowsTheAircraftUntilTheCoreSaysOtherwise() {
        XCTAssertEqual(map3dState(nil), Map3dState(heading: 0, following: true, aircraft: false))
        XCTAssertEqual(map3dState(JSON.parse(#"{"heading":250,"following":false,"aircraft":true}"#)), Map3dState(heading: 250, following: false, aircraft: true))
    }

    func testAPressOnThe3dMapLandsOnTheGroundTheCoreFoundOrNowhere() {
        XCTAssertEqual(pickedPoint(JSON.parse(#"{"ok":true,"latitude":46.5,"longitude":7.9}"#)), MapPoint(latitude: 46.5, longitude: 7.9))
        XCTAssertNil(pickedPoint(JSON.parse(#"{"ok":false,"reason":"There is no ground under that point."}"#)))
        XCTAssertNil(pickedPoint(JSON.parse(#"{"ok":true,"latitude":46.5}"#)))
        XCTAssertNil(pickedPoint(nil))
    }

    func testAReleaseRateCountsOnlyTheLastTenthOfASecondSoAPauseBeforeLiftingStops() {
        var rate = Rate()
        rate.add(5, at: 10)
        rate.add(3, at: 10.0625)
        rate.add(2, at: 10.09375)
        XCTAssertEqual(rate.perSecond(at: 10.125), 50, accuracy: 1e-9)
        XCTAssertEqual(rate.perSecond(at: 10.5), 0, "fingers held still before lifting leave nothing to carry on")
    }

    func testTwoFingersSpinOnlyWhenTheLastOfTheirGesturesEndsAndANewGestureStartsFresh() {
        var spin = Spin()
        spin.began()
        spin.began()
        spin.twist.add(9, at: 1)
        XCTAssertFalse(spin.ended(), "the pinch ended but the twist is still going")
        XCTAssertTrue(spin.ended())
        spin.began()
        XCTAssertEqual(spin.twist.perSecond(at: 1), 0)
    }

    func testTheMapToggleNamesTheMapItSwitchesTo() {
        XCTAssertEqual(map3dToggleText(false), "3D")
        XCTAssertEqual(map3dToggleLabel(false), "Show the 3D map")
        XCTAssertEqual(map3dToggleText(true), "2D")
        XCTAssertEqual(map3dToggleLabel(true), "Show the flat map")
    }
}
