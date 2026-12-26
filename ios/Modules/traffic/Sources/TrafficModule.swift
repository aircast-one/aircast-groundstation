import SwiftUI

let TRAFFIC_SHEET = "traffic"

let trafficModule = AppModule(
    name: "traffic",
    banner: { AnyView(TrafficBanner()) },
    sheetHost: { AnyView(TrafficSheetHost()) },
    overlays: [
        MapOverlay(
            source: TRAFFIC_SOURCE,
            layer: TRAFFIC_LAYER,
            sheet: TRAFFIC_SHEET,
            read: { trafficFeatures(trafficMarks(Qgc.get(TRAFFIC_VIEW))) },
            install: installTrafficLayer,
            scale: scaleTraffic
        ),
    ],
    sheets: [TRAFFIC_SHEET],
    pages: [ModulePage(page: "ADSB Server", after: nil, title: "ADS-B server", look: PageLook(group: .Safety, icon: .navigation, inline: true))],
    labels: [
        "adsbServerConnectEnabled": "Show nearby aircraft (ADS-B)",
        "adsbServerHostAddress": "ADS-B server address",
        "adsbServerPort": "ADS-B server port",
    ]
)
