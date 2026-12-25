package one.aircast.android.modules

import android.app.Activity
import android.content.Context
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import one.aircast.android.bridge.qgcPath
import one.aircast.android.ui.AnalyzePage
import one.aircast.android.ui.MoreTile
import one.aircast.android.ui.PageLook
import one.aircast.android.ui.SYNTHETIC_VIEW
import one.aircast.android.ui.nativeChosen
import one.aircast.map.MapLayer
import one.aircast.map.MapOverlay

internal class ModulePage(val page: String, val after: String?, val title: String, val look: PageLook)

internal class ModuleScreen(
    val page: String,
    val summary: String,
    val keywords: String,
    val newDrone: String,
    val body: @Composable (Modifier) -> Unit,
)

internal class AnalyzeTool(
    val page: AnalyzePage,
    val after: AnalyzePage,
    val liveText: @Composable () -> String? = { null },
)

internal class View3d(val enabled: @Composable () -> Boolean?, val pane: @Composable (Modifier) -> Unit)

internal class MapView(
    val action: String,
    val title: String,
    val detail: String,
    val toggleText: (shown: Boolean) -> String,
    val toggleLabel: (shown: Boolean) -> String,
    val shown: () -> Boolean,
    val show: (Context, Boolean) -> Unit,
    val pane: @Composable (modifier: Modifier, bottomInsetPx: Int, logoEndInsetPx: Int?) -> Unit,
) {
    fun layer(context: Context) = MapLayer(title, detail, shown()) { showMapView(context, this, !shown()) }
}

internal class CloudLink(
    val service: String,
    val title: String,
    val detail: String,
    val about: String,
    val name: String,
    val offered: () -> Boolean,
    val valid: (apiBase: String, deviceId: String) -> Boolean,
    val create: (name: String, apiBase: String, deviceId: String) -> Boolean,
    val fields: @Composable (apiBase: String, deviceId: String, showErrors: Boolean, onApiBase: (String) -> Unit, onDeviceId: (String) -> Unit) -> Unit,
)

internal class ModuleWidget(val key: String, val body: @Composable () -> Unit)

internal class ModuleIndicator(
    val key: String,
    val after: String,
    val standalone: Boolean,
    val cell: @Composable () -> (@Composable () -> Unit)?,
)

internal class AppModule(
    val name: String,
    val start: (Activity) -> Unit = {},
    val banner: @Composable (Modifier) -> Unit = {},
    val overlays: List<MapOverlay> = emptyList(),
    val sheets: List<String> = emptyList(),
    val pages: List<ModulePage> = emptyList(),
    val labels: Map<String, String> = emptyMap(),
    val screens: List<ModuleScreen> = emptyList(),
    val sections: Map<String, @Composable (onWrite: () -> Unit) -> Unit> = emptyMap(),
    val headers: Map<String, @Composable (onWrite: () -> Unit) -> Unit> = emptyMap(),
    val tools: List<AnalyzeTool> = emptyList(),
    val view3d: View3d? = null,
    val mapView: MapView? = null,
    val cloudLink: CloudLink? = null,
    val indicators: List<ModuleIndicator> = emptyList(),
    val widget: ModuleWidget? = null,
    val moreTile: @Composable (onRefusal: (String?) -> Unit) -> MoreTile? = { null },
    val notice: @Composable (onOpenPlan: () -> Unit) -> Unit = {},
)

internal class IndicatorCell(val indicator: ModuleIndicator, val body: (@Composable () -> Unit)?)

@Composable
internal fun rememberIndicators(): List<IndicatorCell> = MODULES.flatMap { it.indicators }.map { IndicatorCell(it, it.cell()) }

internal val MAP_OVERLAYS = MODULES.flatMap { it.overlays }

internal val MAP_VIEWS = MODULES.mapNotNull { it.mapView }

internal val CLOUD_LINKS = MODULES.mapNotNull { it.cloudLink }

internal fun cloudLink(service: String): CloudLink? = CLOUD_LINKS.find { it.service == service }

internal fun showMapView(context: Context, view: MapView, on: Boolean) {
    if (on) MAP_VIEWS.filter { it != view && it.shown() }.forEach { it.show(context, false) }
    view.show(context, on)
}

@Composable
internal fun offeredMapViews(): List<MapView> {
    val synthetic by qgcPath(SYNTHETIC_VIEW)
    return if (nativeChosen(synthetic)) MAP_VIEWS else emptyList()
}

@Composable
internal fun ModuleBanners(modifier: Modifier = Modifier) = MODULES.forEach { it.banner(modifier) }
