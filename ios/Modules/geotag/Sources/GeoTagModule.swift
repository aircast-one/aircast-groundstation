import SwiftUI

let geotagModule = AppModule(
    name: "geotag",
    tools: [
        AnalyzeTool(
            page: AnalyzePage(name: "GeoTag", label: "Geotag images", description: "Match photos to the flight log", section: .FlightData, icon: .photoCamera) { AnyView(GeoTagScreen()) },
            after: .LogDownload
        ),
    ]
)
