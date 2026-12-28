import XCTest
@testable import Aircast

@MainActor
final class PinchZoomTests: XCTestCase {
    private func pinched(_ scales: CGFloat...) -> [Int] {
        var sent: [Int] = []
        let pinch = PinchZoom { sent.append($0) }
        scales.forEach(pinch.scaleTo)
        pinch.end()
        return sent
    }

    func testFingersMovingApartZoomInOnceAndKeepZoomingUntilTheyLift() {
        XCTAssertEqual(pinched(1, 1.02, 1.2, 1.6, 2.4, 3), [1, 0])
    }

    func testFingersMovingTogetherOnlyEverZoomOut() {
        XCTAssertEqual(pinched(1, 0.98, 0.8, 0.5, 0.3), [-1, 0])
    }

    func testFingersBackWhereTheyStartedStopTheLensAndATouchWithoutAPinchSendsNothing() {
        XCTAssertEqual(pinched(1.5, 1, 0.5), [1, 0, -1, 0])
        XCTAssertEqual(pinched(1, 1.05, 0.95), [])
    }
}
