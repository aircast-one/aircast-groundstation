import XCTest
@testable import Aircast

final class DeviceExtensionPageTests: XCTestCase {
    private func blocks(_ json: String) -> [PageBlock] {
        parseExtensionPage(JSON.parse(#"{"id":"kite","name":"Kite","installed":true,"running":true,"page":{"status":{"text":"on air","tone":"ok"},"sections":[{"title":"Link","blocks":[\#(json)]}]}}"#))?
            .page?.sections.first?.blocks ?? []
    }

    func testReadsAPageAndSaysWhyThereIsNone() {
        let view = parseExtensionPage(JSON.parse(#"{"id":"kite","name":"Kite","installed":true,"running":false,"settings":"/extensions/kite/settings"}"#))
        XCTAssertEqual(view, ExtensionPageView(id: "kite", name: "Kite", installed: true, running: false, settings: "/extensions/kite/settings", page: nil))
        XCTAssertEqual(blocks(#"{"type":"alert","text":"Too hot","tone":"problem"}"#), [.alert(DeviceBadge(level: DeviceLevel.Blocked, text: "Too hot"))])
    }

    func testLeavesOutABlockItDoesNotKnowAndAFormThatCannotBeSent() {
        XCTAssertEqual(blocks(#"{"type":"hologram"},{"type":"form","form":{"label":"Go","method":"BREW","path":"/x"}},{"type":"text","text":"hi"}"#), [.text("hi")])
    }

    func testReadsTheLastValueOfAChartAndLeavesOutOneWithNothingToDraw() {
        XCTAssertEqual(
            blocks(#"{"type":"chart","title":"Signal","chart":{"values":[80,41.4],"max":100,"unit":"percent"},"badge":{"text":"weak","tone":"attention"}}"#),
            [.chart(DeviceChartView(label: "Signal", values: [80, 41.4], max: 100, value: "41% · weak", level: DeviceLevel.Warn))]
        )
        XCTAssertEqual(blocks(#"{"type":"chart","title":"Signal","chart":{"values":[80],"max":100}}"#), [])
    }

    func testCountsMomentsAcrossThePartsOfATimelineTheWayChartMarkersDo() throws {
        let block = blocks(#"{"type":"timeline","timeline":[{"title":"Before","moments":[{"at":"14:00","text":"a","minor":true},{"at":"14:01","text":"b","minor":true}]},{"title":"After","moments":[{"at":"14:02","text":"c","tone":"problem"}]}]}"#).first
        guard case .timeline(let parts) = block else { return XCTFail("the timeline is missing") }
        XCTAssertEqual(parts.flatMap { $0.moments.map(\.index) }, [0, 1, 2])
        XCTAssertTrue(opensOnAlerts(parts))
        XCTAssertFalse(opensOnAlerts(Array(parts.prefix(1))))
    }

    func testACopiedLinkOpensTheFlyAppStraightOnThatEntry() {
        XCTAssertEqual(entryLink("http://falcon.local/fly/", "/extensions/kite", "20261029"), "http://falcon.local/fly/#device=%2Fextensions%2Fkite%23entry-20261029")
    }

    func testSendsFixedValuesTypedFieldsAndACheckboxOnlyWhenItIsOn() {
        let block = blocks("""
            {"type":"form","form":{"label":"Save","method":"PUT","path":"/api/v1/extensions/kite/settings","values":{"camera":"cam2"},"fields":[
              {"name":"channel","label":"Channel","type":"number","value":"165","required":true},{"name":"boost","label":"Boost","type":"checkbox"},{"name":"key","label":"Key","type":"file","required":true}]}}
            """).first
        guard case .form(let form) = block else { return XCTFail("the form is missing") }
        XCTAssertEqual(formParts(form, ["channel": "40"]), ["camera": "cam2", "channel": "40"])
        XCTAssertEqual(formParts(form, ["boost": "1"]), ["camera": "cam2", "channel": "165", "boost": "1"])
        XCTAssertEqual(missingField(form, ["channel": " "], [:])?.name, "channel")
        XCTAssertEqual(missingField(form, [:], [:])?.name, "key")
        XCTAssertNil(missingField(form, [:], ["key": URL(fileURLWithPath: "/tmp/key")]))
        XCTAssertTrue(uploads(form))
    }

    func testListsExtensionsWithTheirState() {
        XCTAssertEqual(
            parseExtensionList(JSON.parse(#"{"extensions":[{"id":"rtk","name":"RTK","state":"running"},{"id":"lander","name":"Lander","state":"crashing"},{"id":"x","name":"X","state":"updating"}]}"#)),
            [
                DeviceExtension(id: "rtk", name: "RTK", state: "Running", level: DeviceLevel.Ready),
                DeviceExtension(id: "lander", name: "Lander", state: "Keeps crashing", level: DeviceLevel.Blocked),
                DeviceExtension(id: "x", name: "X", state: "updating", level: DeviceLevel.Neutral),
            ]
        )
        XCTAssertNil(parseExtensionList(JSON.parse("{}")))
    }
}
