import Combine
import SwiftUI

let gcsbatteryModule = AppModule(
    name: "gcsbattery",
    indicators: [
        ModuleIndicator(key: "gcsBattery", after: "rtk", standalone: { GcsBatteryMonitor.shared.$reading.map { $0 != nil }.eraseToAnyPublisher() }) {
            AnyView(GcsBatteryCell())
        },
    ]
)
