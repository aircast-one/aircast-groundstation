package one.aircast.map

import org.maplibre.android.maps.Style
import org.maplibre.geojson.FeatureCollection

class MapOverlay(
    val source: String,
    val layer: String,
    val sheet: String,
    val read: () -> FeatureCollection,
    val install: (Style) -> Unit,
    val scale: (Style, Boolean) -> Unit,
)
