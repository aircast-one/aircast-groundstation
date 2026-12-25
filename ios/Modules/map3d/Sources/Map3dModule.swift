import SwiftUI

let map3dModule = AppModule(
    name: "map3d",
    mapView: MapView(
        action: "Look3d",
        title: "3D view",
        detail: "Terrain and buildings around the aircraft, and its height above the ground",
        toggleText: map3dToggleText,
        toggleLabel: map3dToggleLabel,
        shown: { Map3d.shared.shown },
        show: { Map3d.shared.show($0) },
        pane: { bottomInsetPx, logoEndInsetPx, onMapClick, onRefused in
            AnyView(Map3dView(bottomInsetPx: bottomInsetPx, logoEndInsetPx: logoEndInsetPx, onMapClick: onMapClick, onRefused: onRefused))
        }
    )
)
