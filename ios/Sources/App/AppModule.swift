import Combine
import MapLibre
import SwiftUI

struct MapOverlay {
    let source: String
    let layer: String
    let sheet: String
    let read: () -> FeatureCollection
    let install: (MLNStyle) -> Void
    let scale: (MLNStyle, Bool) -> Void
}

struct ModulePage {
    let page: String
    let after: String?
    let title: String
    let look: PageLook
}

struct AnalyzeTool {
    let page: AnalyzePage
    let after: AnalyzePage
    var livePath: String? = nil
    var liveText: (JSON?) -> String? = { _ in nil }
}

struct View3d {
    let path: String
    let enabled: (JSON?) -> Bool?
    let pane: () -> AnyView
}

struct MapView {
    let action: String
    let title: String
    let detail: String
    let toggleText: (_ shown: Bool) -> String
    let toggleLabel: (_ shown: Bool) -> String
    let shown: @MainActor () -> Bool
    let show: @MainActor (Bool) -> Void
    let pane: @MainActor (_ bottomInsetPx: CGFloat, _ logoEndInsetPx: CGFloat?, _ onMapClick: @escaping (Double, Double) -> Void, _ onRefused: @escaping (String) -> Void) -> AnyView
}

struct CloudLink {
    let service: String
    let title: String
    let detail: String
    let about: String
    let name: String
    let offered: @Sendable () -> Bool
    let valid: (_ apiBase: String, _ deviceId: String) -> Bool
    let create: (_ name: String, _ apiBase: String, _ deviceId: String) -> Bool
    let fields: (_ apiBase: String, _ deviceId: String, _ showErrors: Bool, _ onApiBase: @escaping (String) -> Void, _ onDeviceId: @escaping (String) -> Void) -> AnyView
}

struct ModuleWidget {
    let key: String
    let body: () -> AnyView
}

struct ModuleTile {
    let path: String
    let tile: (_ json: JSON?, _ ask: @escaping (@escaping () -> String?) -> Void) -> MoreTile?
}

struct ModuleIndicator {
    let key: String
    let after: String
    var standalone: (@MainActor () -> AnyPublisher<Bool, Never>)? = nil
    let cell: () -> AnyView
}

struct AppModule {
    let name: String
    var banner: () -> AnyView = { AnyView(EmptyView()) }
    var sheetHost: () -> AnyView = { AnyView(EmptyView()) }
    var overlays: [MapOverlay] = []
    var sheets: [String] = []
    var pages: [ModulePage] = []
    var labels: [String: String] = [:]
    var sections: [String: (_ onWrite: @escaping () -> Void, _ heading: String) -> AnyView] = [:]
    var tools: [AnalyzeTool] = []
    var view3d: View3d? = nil
    var mapView: MapView? = nil
    var cloudLink: CloudLink? = nil
    var indicators: [ModuleIndicator] = []
    var widget: ModuleWidget? = nil
    var moreTile: ModuleTile? = nil
    var notice: (_ onOpenPlan: @escaping () -> Void) -> AnyView = { _ in AnyView(EmptyView()) }
}

let MAP_OVERLAYS = MODULES.flatMap(\.overlays)

let MORE_TILE = MODULES.lazy.compactMap(\.moreTile).first

let MODULE_WIDGETS = MODULES.compactMap(\.widget)

let INDICATORS = MODULES.flatMap(\.indicators)

@MainActor
final class StandaloneIndicators: ObservableObject {
    @Published private(set) var shown = false
    private var changes: AnyCancellable?

    init() {
        changes = INDICATORS.compactMap { $0.standalone?() }
            .reduce(Just(false).eraseToAnyPublisher()) { $0.combineLatest($1) { $0 || $1 }.eraseToAnyPublisher() }
            .removeDuplicates()
            .sink { [weak self] in self?.shown = $0 }
    }
}

let VIEW_3D = MODULES.lazy.compactMap(\.view3d).first

let CLOUD_LINKS = MODULES.compactMap(\.cloudLink)

func cloudLink(_ service: String) -> CloudLink? { CLOUD_LINKS.first { $0.service == service } }

private let MAP_VIEWS = MODULES.compactMap(\.mapView)

func offeredMapViews(_ synthetic: JSON?) -> [MapView] { nativeChosen(synthetic) ? MAP_VIEWS : [] }

@MainActor func showMapView(_ view: MapView, _ on: Bool) {
    if on { MAP_VIEWS.filter { $0.action != view.action && $0.shown() }.forEach { $0.show(false) } }
    view.show(on)
}

@MainActor func showMapView(_ action: String) {
    if let view = MAP_VIEWS.first(where: { $0.action == action }) { showMapView(view, true) }
}

struct ModuleBanners: View {
    var body: some View {
        ForEach(MODULES, id: \.name) { $0.banner() }
    }
}

struct ModuleSections: View {
    let group: String
    let onWrite: () -> Void
    var heading: String = ""

    var body: some View {
        ForEach(MODULES, id: \.name) { $0.sections[group]?(onWrite, heading) }
    }
}

struct ModuleSheetHosts: View {
    var body: some View {
        ZStack {
            ForEach(MODULES, id: \.name) { $0.sheetHost() }
        }
    }
}
