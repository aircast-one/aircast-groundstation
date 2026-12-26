import SwiftUI

let inspectorModule = AppModule(
    name: "inspector",
    tools: [
        AnalyzeTool(
            page: AnalyzePage(name: "Inspector", label: "MAVLink inspector", description: "Live message rates and field values", section: .Live, icon: .analytics, requiresVehicle: true) { AnyView(InspectorScreen()) },
            after: .Vibration,
            livePath: INSPECTOR_VIEW,
            liveText: inspectorRateText
        ),
    ]
)
