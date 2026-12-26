package one.aircast.android.modules.map3d

import one.aircast.android.modules.AppModule
import one.aircast.android.modules.MapView

internal val module = AppModule(
    name = "map3d",
    start = Map3d::load,
    mapView = MapView(
        action = "Look3d",
        title = "3D view",
        detail = "Terrain and buildings around the aircraft, and its height above the ground",
        toggleText = ::map3dToggleText,
        toggleLabel = ::map3dToggleLabel,
        shown = Map3d::isShown,
        show = Map3d::show,
        pane = { modifier, bottomInsetPx, logoEndInsetPx -> Map3dView(modifier, bottomInsetPx, logoEndInsetPx) },
    ),
)
