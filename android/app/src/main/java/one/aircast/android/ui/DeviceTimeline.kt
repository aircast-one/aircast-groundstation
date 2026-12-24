package one.aircast.android.ui

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectHorizontalDragGestures
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.FilterChip
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.launch
import one.aircast.android.R
import one.aircast.android.bridge.qgcPath
import one.aircast.map.aircast
import org.json.JSONObject
import kotlin.math.abs

private val CHART_HEIGHT = 112.dp

@Composable
internal fun Timeline(parts: List<TimelinePart>, active: Int?, onActive: (Int?) -> Unit) {
    var alertsOnly by remember { mutableStateOf(opensOnAlerts(parts)) }
    if (!hasMoments(parts)) return
    Column(Modifier.fillMaxWidth()) {
        ButtonRow {
            FilterChip(selected = alertsOnly, onClick = { alertsOnly = true }, label = { Text("Alerts only") })
            FilterChip(selected = !alertsOnly, onClick = { alertsOnly = false }, label = { Text("Everything") })
        }
        parts.mapIndexed { index, part -> key(index, part.title) { PartRows(part, alertsOnly, active, onActive) } }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun PartRows(part: TimelinePart, alertsOnly: Boolean, active: Int?, onActive: (Int?) -> Unit) {
    val muted = MaterialTheme.colorScheme.onSurfaceVariant
    Column(Modifier.fillMaxWidth().padding(horizontal = 8.dp)) {
        if (part.title.isNotEmpty()) {
            FlowRow(Modifier.padding(start = 8.dp, end = 8.dp, top = 16.dp, bottom = 4.dp), horizontalArrangement = Arrangement.spacedBy(12.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text(part.title.uppercase(), style = MaterialTheme.typography.labelMedium, color = muted)
                if (part.span.isNotEmpty()) Text(part.span, style = MaterialTheme.typography.labelSmall, fontFamily = FontFamily.Monospace, color = muted)
            }
        }
        part.videos.map { video -> key(video.camera) { VideoLinks(video) } }
        part.moments.filter { !alertsOnly || !it.minor }.map { moment -> key(moment.index) { MomentRow(moment, active == moment.index, onActive) } }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun MomentRow(moment: PageMoment, active: Boolean, onActive: (Int?) -> Unit) {
    val muted = MaterialTheme.colorScheme.onSurfaceVariant
    FlowRow(
        Modifier.fillMaxWidth()
            .background(if (active) MaterialTheme.colorScheme.surfaceContainerHighest else Color.Transparent, RoundedCornerShape(4.dp))
            .clickable { onActive(if (active) null else moment.index) }
            .padding(horizontal = 8.dp, vertical = 4.dp),
        horizontalArrangement = Arrangement.spacedBy(12.dp),
        verticalArrangement = Arrangement.spacedBy(2.dp),
    ) {
        Text(moment.at, style = MaterialTheme.typography.bodySmall, fontFamily = FontFamily.Monospace, color = muted, modifier = Modifier.width(64.dp))
        Text(moment.text, style = MaterialTheme.typography.bodyMedium, color = levelTextColor(moment.level), modifier = Modifier.weight(1f))
        if (moment.note.isNotEmpty()) Text(moment.note, style = MaterialTheme.typography.labelSmall, fontFamily = FontFamily.Monospace, color = muted)
        if (moment.badge.isNotEmpty()) {
            Text(
                moment.badge,
                style = MaterialTheme.typography.labelSmall,
                color = muted,
                modifier = Modifier.border(1.dp, MaterialTheme.colorScheme.outlineVariant, CircleShape).padding(horizontal = 8.dp, vertical = 2.dp),
            )
        }
    }
}

@Composable
private fun VideoLinks(video: PageVideo) {
    Column(Modifier.padding(horizontal = 8.dp, vertical = 4.dp)) {
        LinkButton(deviceUrl(video.url), "Video · ${video.camera}", look = LinkLook.Outlined, icon = R.drawable.ic_download)
        if (video.share) VideoShare(video)
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun VideoShare(video: PageVideo) {
    val label = "Share version · ${video.camera}"
    val scope = rememberCoroutineScope()
    val copy = rememberCopy()
    val muted = MaterialTheme.colorScheme.onSurfaceVariant
    val json by qgcPath(renderPath(video))
    val render = remember(json) { parseRender(json) }
    var asking by remember { mutableStateOf(false) }
    var showingQr by remember { mutableStateOf(false) }
    Column {
        if (render.canStart) OutlinedButton(onClick = { asking = true }) { Text(label) }
        if (render.progress.isNotEmpty()) Text(render.progress, style = MaterialTheme.typography.bodySmall, color = muted)
        if (render.error.isNotEmpty()) Text(render.error, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.error)
        if (render.url.isNotEmpty()) {
            FlowRow {
                IconButton(onClick = { showingQr = true }) { Icon(painterResource(R.drawable.ic_qr_code_2), "Show the share link as a QR code") }
                LinkButton(render.url, "Open the share version", look = LinkLook.Text, external = true)
                TextButton(onClick = { copy(render.url) }) { Text("Copy link") }
            }
            Text(render.expiry, style = MaterialTheme.typography.labelSmall, color = muted)
        }
    }
    if (showingQr) QrDialog("Share version", render.url) { showingQr = false }
    if (asking) ConfirmDialog(ActionConfirm(label, shareText(video), "Send"), { scope.launch { requestRender(video) } }) { asking = false }
}

private class LanePlot {
    var zoom by mutableStateOf<Zoom?>(null)
    var cursor by mutableStateOf<Double?>(null)
    var brush by mutableStateOf<Zoom?>(null)

    fun down(at: Double) {
        brush = Zoom(at, at)
        cursor = at
    }

    fun move(at: Double) {
        brush = brush?.copy(to = at)
    }

    fun up() {
        brush?.takeIf { abs(it.to - it.from) >= MIN_BRUSH }?.let { zoom = composeZoom(zoom, it.from, it.to) }
        brush = null
    }
}

@Composable
internal fun Lanes(ext: String, lanes: JSONObject, active: Int?) {
    val context = LocalContext.current
    var chosen by remember(ext) { mutableStateOf(storedLanes(context, ext)) }
    val pick = { keys: List<String> ->
        storeLanes(context, ext, keys)
        chosen = keys
    }
    val plot = remember { LanePlot() }
    val chart by produceState<LanesChart?>(null, lanes, plot.zoom) { value = lanesChart(lanes, plot.zoom) }
    val drawn = chart ?: return
    val keys = laneKeys(chosen, drawn.lanes.filter { it.shown }.map { it.key })
    val shown = drawn.lanes.filter { it.key in keys }
    Column(Modifier.fillMaxWidth().padding(top = 8.dp)) {
        HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
        ButtonRow {
            drawn.lanes.map { lane ->
                key(lane.key) {
                    FilterChip(
                        selected = lane.key in keys,
                        onClick = { pick(toggled(keys, lane.key)) },
                        label = {
                            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                Text(lane.short.ifEmpty { lane.label })
                                if (lane.peak.isNotEmpty()) Text(lane.peak, style = MaterialTheme.typography.labelSmall, fontFamily = FontFamily.Monospace, color = MaterialTheme.aircast.warning)
                            }
                        },
                    )
                }
            }
        }
        if (drawn.spans.isNotEmpty() || plot.zoom != null) {
            ButtonRow {
                drawn.spans.map { span ->
                    key(span.label) { FilterChip(selected = plot.zoom == Zoom(span.from, span.to), onClick = { plot.zoom = Zoom(span.from, span.to) }, label = { Text(span.label) }) }
                }
                if (plot.zoom != null) TextButton(onClick = { plot.zoom = null }) { Text("Show all") }
            }
        }
        shown.mapIndexed { index, lane -> key(lane.key) { LaneChart(lane, plot, active, index == shown.lastIndex) } }
        Text(
            "Tap a lane to read every lane at that moment. Drag across one to zoom them all. Dashed lines are the moments listed above.",
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            modifier = Modifier.padding(start = 16.dp, end = 16.dp, top = 12.dp),
        )
    }
}

private fun fractionIn(x: Float, width: Int): Double = if (width > 0) (x / width).coerceIn(0f, 1f).toDouble() else 0.0

@Composable
private fun markerColor(level: Int): Color = if (level == DeviceLevel.Neutral) MaterialTheme.colorScheme.onSurfaceVariant else deviceLevelColor(level)

@Composable
private fun LaneChart(lane: ChartLane, plot: LanePlot, active: Int?, last: Boolean) {
    val sample = plot.cursor?.let { sampleAt(lane.readings.size, it) }
    val muted = MaterialTheme.colorScheme.onSurfaceVariant
    val ink = MaterialTheme.colorScheme.primary
    val rule = MaterialTheme.colorScheme.onSurface
    val markerInks = lane.markers.map { markerColor(it.level) }
    Column(Modifier.fillMaxWidth().padding(start = 16.dp, end = 16.dp, top = 16.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Text(lane.label.uppercase(), style = MaterialTheme.typography.labelSmall, color = muted, modifier = Modifier.weight(1f))
            sample?.let { Text(lane.readings[it.index], style = MaterialTheme.typography.labelSmall, fontFamily = FontFamily.Monospace) }
        }
        Box(
            Modifier.fillMaxWidth()
                .padding(top = 4.dp)
                .height(CHART_HEIGHT)
                .pointerInput(plot) { detectTapGestures { at -> plot.cursor = fractionIn(at.x, size.width) } }
                .pointerInput(plot) {
                    detectHorizontalDragGestures(
                        onDragStart = { at -> plot.down(fractionIn(at.x, size.width)) },
                        onDragEnd = plot::up,
                        onDragCancel = { plot.brush = null },
                    ) { change, _ -> plot.move(fractionIn(change.position.x, size.width)) }
                },
        ) {
            Canvas(Modifier.matchParentSize().semantics { contentDescription = "${lane.label} over time" }) {
                val across = size.width / 100f
                val down = size.height / 100f
                lane.grid.map { line -> drawLine(rule.copy(alpha = 0.12f), Offset(0f, line.y * down), Offset(size.width, line.y * down), 1.dp.toPx()) }
                lane.markers.zip(markerInks).map { (marker, color) ->
                    val picked = marker.index == active
                    val x = marker.x * across
                    drawLine(color.copy(alpha = if (picked) 1f else 0.7f), Offset(x, 0f), Offset(x, size.height), 1.dp.toPx(), pathEffect = if (picked) null else PathEffect.dashPathEffect(floatArrayOf(2.dp.toPx(), 2.dp.toPx())))
                }
                lane.lines.map { run ->
                    val path = Path().apply {
                        moveTo(run.first().x * across, run.first().y * down)
                        run.drop(1).map { lineTo(it.x * across, it.y * down) }
                    }
                    drawPath(path, ink, style = Stroke(width = 1.5.dp.toPx()))
                }
                plot.brush?.let { brush -> drawRect(ink.copy(alpha = 0.15f), Offset(minOf(brush.from, brush.to).toFloat() * size.width, 0f), Size(abs(brush.to - brush.from).toFloat() * size.width, size.height)) }
                sample?.let { drawLine(rule.copy(alpha = 0.4f), Offset(it.x * across, 0f), Offset(it.x * across, size.height), 1.dp.toPx()) }
            }
            lane.grid.map { line ->
                key(line.y) {
                    Text(
                        line.label,
                        style = MaterialTheme.typography.labelSmall,
                        fontFamily = FontFamily.Monospace,
                        color = muted,
                        modifier = Modifier.align(Alignment.TopEnd)
                            .offset(y = CHART_HEIGHT * (line.y / 100f) - 8.dp)
                            .background(MaterialTheme.colorScheme.surface.copy(alpha = 0.8f), RoundedCornerShape(4.dp))
                            .padding(horizontal = 4.dp),
                    )
                }
            }
        }
        if (last) {
            Row(Modifier.fillMaxWidth().padding(top = 2.dp), horizontalArrangement = Arrangement.SpaceBetween) {
                lane.ticks.map { tick ->
                    key(tick.x) { Text(tick.label, style = MaterialTheme.typography.labelSmall, fontFamily = FontFamily.Monospace, color = muted) }
                }
            }
            if (lane.span.isNotEmpty()) Text(lane.span, style = MaterialTheme.typography.labelSmall, color = muted)
        }
    }
}
