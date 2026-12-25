import SwiftUI

let gpsresilienceModule = AppModule(
    name: "gpsresilience",
    indicators: [ModuleIndicator(key: "gpsResilience", after: "remoteId") { AnyView(GpsResilienceCell()) }]
)
