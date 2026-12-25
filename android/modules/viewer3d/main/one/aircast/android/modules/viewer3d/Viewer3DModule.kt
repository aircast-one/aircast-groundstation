package one.aircast.android.modules.viewer3d

import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import one.aircast.android.R
import one.aircast.android.bridge.qgcPath
import one.aircast.android.modules.AppModule
import one.aircast.android.modules.ModulePage
import one.aircast.android.modules.View3d
import one.aircast.android.ui.PageLook
import one.aircast.android.ui.SettingsGroup
import org.json.JSONObject

internal fun viewer3dEnabled(view: JSONObject?): Boolean? = view?.takeIf { it.has("enabled") }?.optBoolean("enabled")

@Composable
private fun enabled(): Boolean? {
    val view by qgcPath(VIEWER3D_VIEW)
    return viewer3dEnabled(view)
}

internal val module = AppModule(
    name = "viewer3d",
    pages = listOf(ModulePage("3D Viewer", after = "Maps", "3D viewer", PageLook(SettingsGroup.Control, R.drawable.ic_explore))),
    sections = mapOf("viewer3DSettings" to { onWrite -> OsmFilePicker(onWrite) }),
    view3d = View3d(enabled = { enabled() }, pane = { Viewer3DPane(it) }),
)
