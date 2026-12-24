package one.aircast.android.ui

import android.content.Context
import androidx.compose.ui.geometry.Offset
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import one.aircast.android.bridge.Qgc
import one.aircast.map.optText
import org.json.JSONArray
import org.json.JSONObject
import kotlin.math.roundToInt

internal fun laneKeys(saved: List<String>?, defaults: List<String>): List<String> = saved ?: defaults

internal fun toggled(keys: List<String>, key: String): List<String> = if (key in keys) keys.filter { it != key } else keys + key

private fun lanesKey(ext: String): String = "lanes.$ext"

internal fun storedLanes(context: Context, ext: String): List<String>? = readStored(context, lanesKey(ext))?.split(',')?.filter { it.isNotEmpty() }

internal fun storeLanes(context: Context, ext: String, keys: List<String>) = writeStored(context, lanesKey(ext), keys.joinToString(","))

internal data class Zoom(val from: Double, val to: Double)

internal fun composeZoom(current: Zoom?, a: Double, b: Double): Zoom {
    val window = current ?: Zoom(0.0, 1.0)
    val span = window.to - window.from
    return Zoom(window.from + minOf(a, b) * span, window.from + maxOf(a, b) * span)
}

internal const val MIN_BRUSH = 0.02

internal data class ChartGrid(val y: Float, val label: String)

internal data class ChartTick(val x: Float, val label: String)

internal data class ChartMarker(val x: Float, val label: String, val level: Int, val index: Int)

internal data class ChartLane(
    val key: String,
    val label: String,
    val short: String,
    val peak: String,
    val shown: Boolean,
    val lines: List<List<Offset>>,
    val grid: List<ChartGrid>,
    val markers: List<ChartMarker>,
    val readings: List<String>,
    val ticks: List<ChartTick>,
    val span: String,
)

internal data class ChartSpan(val label: String, val from: Double, val to: Double)

internal data class LanesChart(val lanes: List<ChartLane>, val spans: List<ChartSpan>)

private const val LANES_CHART = "deviceFlight.chart"

private fun JSONArray?.chartArrays(): List<JSONArray> = this?.let { array -> (0 until array.length()).mapNotNull(array::optJSONArray) }.orEmpty()

private fun parseChartLane(json: JSONObject): ChartLane =
    ChartLane(
        key = json.optText("key"),
        label = json.optText("label"),
        short = json.optText("short"),
        peak = json.optText("peak"),
        shown = json.optBoolean("shown"),
        lines = json.optJSONArray("lines").chartArrays().map { run -> run.chartArrays().map { Offset(it.optDouble(0).toFloat(), it.optDouble(1).toFloat()) } },
        grid = json.deviceObjects("grid").map { ChartGrid(it.optDouble("y").toFloat(), it.optText("label")) },
        markers = json.deviceObjects("markers").map { ChartMarker(it.optDouble("x").toFloat(), it.optText("label"), it.optInt("level", DeviceLevel.Neutral), it.optInt("index")) },
        readings = json.deviceTexts("readings"),
        ticks = json.deviceObjects("ticks").map { ChartTick(it.optDouble("x").toFloat(), it.optText("label")) },
        span = json.optText("span"),
    )

internal fun parseLanesChart(json: JSONObject?): LanesChart? = json?.let {
    LanesChart(it.deviceObjects("lanes").map(::parseChartLane), it.deviceObjects("spans").map { span -> ChartSpan(span.optText("label"), span.optDouble("from", 0.0), span.optDouble("to", 1.0)) })
}

internal suspend fun lanesChart(lanes: JSONObject, zoom: Zoom?): LanesChart? =
    withContext(Dispatchers.Default) { parseLanesChart(Qgc.call(LANES_CHART, lanes, zoom?.from, zoom?.to)?.optJSONObject("result")) }

internal data class LaneSample(val index: Int, val x: Float)

internal fun sampleAt(count: Int, fraction: Double): LaneSample? =
    if (count == 0) null else (fraction * (count - 1)).roundToInt().coerceIn(0, count - 1).let { LaneSample(it, if (count > 1) it.toFloat() / (count - 1) * 100 else 0f) }

internal data class VideoRender(val canStart: Boolean, val progress: String, val error: String, val url: String, val expiry: String)

private const val VIDEO_RENDER = "deviceFlight.render"

internal fun renderPath(video: PageVideo): String = "view.deviceRender(${video.camera},${video.from},${video.to})"

internal fun parseRender(json: JSONObject?): VideoRender =
    VideoRender(json?.optBoolean("canStart", true) ?: true, json?.optText("progress").orEmpty(), json?.optText("error").orEmpty(), json?.optText("url").orEmpty(), json?.optText("expiry").orEmpty())

internal suspend fun requestRender(video: PageVideo): Boolean = withContext(Dispatchers.Default) { Qgc.invoke(VIDEO_RENDER, video.camera, video.from, video.to) }
