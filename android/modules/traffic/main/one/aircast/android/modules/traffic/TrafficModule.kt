package one.aircast.android.modules.traffic

import one.aircast.android.R
import one.aircast.android.modules.AppModule
import one.aircast.android.modules.ModulePage
import one.aircast.android.ui.PageLook
import one.aircast.android.ui.SettingsGroup
import one.aircast.map.MapOverlay
import org.json.JSONObject
import org.mavlink.qgroundcontrol.QGCBridge

internal const val TRAFFIC_SHEET = "traffic"

internal val module = AppModule(
    name = "traffic",
    banner = { TrafficBanner(it) },
    overlays = listOf(
        MapOverlay(
            source = TRAFFIC_SOURCE,
            layer = TRAFFIC_LAYER,
            sheet = TRAFFIC_SHEET,
            read = { trafficFeatures(trafficMarks(runCatching { JSONObject(QGCBridge.get(TRAFFIC_VIEW)) }.getOrNull())) },
            install = ::installTrafficLayer,
            scale = ::scaleTraffic,
        ),
    ),
    sheets = listOf(TRAFFIC_SHEET),
    pages = listOf(ModulePage("ADSB Server", after = null, "ADS-B server", PageLook(SettingsGroup.Safety, R.drawable.ic_navigation, inline = true))),
    labels = mapOf(
        "adsbServerConnectEnabled" to "Show nearby aircraft (ADS-B)",
        "adsbServerHostAddress" to "ADS-B server address",
        "adsbServerPort" to "ADS-B server port",
    ),
)
