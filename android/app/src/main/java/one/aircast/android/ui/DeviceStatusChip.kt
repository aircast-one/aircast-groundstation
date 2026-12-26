package one.aircast.android.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import one.aircast.android.R
import one.aircast.android.bridge.qgcPath
import one.aircast.map.aircast
import one.aircast.map.optText
import org.json.JSONObject

private const val DEVICE_VIEW = "view.device(aircraft)"

private object DeviceLevel {
    const val Ready = 0
    const val Warn = 1
    const val Blocked = 2
}

internal data class DeviceTrouble(val origin: String, val name: String, val level: Int, val headline: String)

internal fun deviceTrouble(json: JSONObject?): DeviceTrouble? =
    json?.optJSONObject("view")
        ?.let { DeviceTrouble(json.optText("origin"), it.optText("name"), it.optInt("level"), it.optText("headline")) }
        ?.takeIf { it.headline.isNotEmpty() && it.level != DeviceLevel.Ready }

internal fun chipText(trouble: DeviceTrouble): String = if (trouble.name.isNotEmpty()) "${trouble.name} · ${trouble.headline}" else trouble.headline

@Composable
private fun deviceLevelColor(level: Int): Color = when (level) {
    DeviceLevel.Warn -> MaterialTheme.aircast.warning
    DeviceLevel.Blocked -> MaterialTheme.aircast.alert
    else -> MaterialTheme.colorScheme.onSurfaceVariant
}

@Composable
internal fun DeviceStatusChip() {
    val json by qgcPath(DEVICE_VIEW)
    val shown = remember(json) { deviceTrouble(json) } ?: return
    val uris = LocalUriHandler.current
    val backdrop = osdBackdrop(Color.Black.copy(alpha = 0.45f))
    val open = { uris.openUri(shown.origin) }
    val label = "${shown.name}: ${shown.headline}"
    if (flyIsPortrait()) {
        Surface(onClick = open, shape = CircleShape, color = backdrop, contentColor = MaterialTheme.aircast.outdoorForeground, modifier = Modifier.size(40.dp).semantics { contentDescription = label }) {
            Box(contentAlignment = Alignment.Center) {
                Icon(painterResource(R.drawable.ic_developer_board), null, Modifier.size(22.dp))
                Box(Modifier.align(Alignment.TopEnd).padding(6.dp).size(10.dp).border(2.dp, Color.Black.copy(alpha = 0.4f), CircleShape).background(deviceLevelColor(shown.level), CircleShape))
            }
        }
    } else {
        Surface(onClick = open, shape = CircleShape, color = backdrop, contentColor = MaterialTheme.aircast.outdoorForeground, modifier = Modifier.widthIn(max = 320.dp).semantics { contentDescription = label }) {
            Row(Modifier.padding(horizontal = 12.dp, vertical = 6.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Box(Modifier.size(8.dp).background(deviceLevelColor(shown.level), CircleShape))
                Text(chipText(shown), style = MaterialTheme.typography.labelLarge, maxLines = 1, overflow = TextOverflow.Ellipsis)
            }
        }
    }
}
