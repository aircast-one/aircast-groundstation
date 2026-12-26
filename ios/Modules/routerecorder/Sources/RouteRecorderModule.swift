import SwiftUI

let routerecorderModule = AppModule(
    name: "routerecorder",
    widget: ModuleWidget(key: "routeRecording") { AnyView(RouteRecordingPill()) },
    moreTile: ModuleTile(path: ROUTE_RECORDER_VIEW) { json, ask in
        routeTile(routeRecorder(json)) { recording in ask { toggleRoute(recording) } }
    },
    notice: { onOpenPlan in AnyView(RouteSavedNotice(onOpenedInPlan: onOpenPlan)) }
)
