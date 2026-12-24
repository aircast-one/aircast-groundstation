package one.aircast.android.ui

import one.aircast.map.optText
import org.json.JSONObject
import java.io.File
import kotlin.math.roundToInt

internal data class PageField(
    val name: String,
    val label: String,
    val type: String,
    val value: String,
    val placeholder: String,
    val hint: String,
    val options: List<DeviceOption>,
    val required: Boolean,
)

internal data class PageForm(
    val label: String,
    val method: DeviceMethod,
    val path: String,
    val success: String,
    val confirm: String,
    val danger: Boolean,
    val values: Map<String, String>,
    val fields: List<PageField>,
    val note: String,
)

internal data class PageItem(val title: String, val at: String, val lines: List<String>, val badges: List<DeviceBadge>, val actions: List<PageForm>)

internal data class PageToggle(val label: String, val on: Boolean, val start: PageForm, val stop: PageForm)

internal data class PageMoment(val index: Int, val at: String, val text: String, val level: Int, val note: String, val badge: String, val minor: Boolean)

internal data class PageVideo(val camera: String, val url: String, val size: String, val from: String, val to: String, val share: Boolean)

internal data class TimelinePart(val title: String, val span: String, val videos: List<PageVideo>, val moments: List<PageMoment>)

internal data class BlockLink(val label: String, val path: String, val copy: String)

internal sealed interface PageBlock {
    data class Text(val text: String) : PageBlock
    data class Alert(val notice: DeviceBadge) : PageBlock
    data class Row(val title: String, val text: String, val badge: DeviceBadge?, val signal: Int?) : PageBlock
    data class Details(val details: List<CameraFact>) : PageBlock
    data class Chart(val chart: DeviceChartView) : PageBlock
    data class Items(val empty: String, val items: List<PageItem>) : PageBlock
    data class Form(val form: PageForm) : PageBlock
    data class Address(val path: String) : PageBlock
    data class Timeline(val parts: List<TimelinePart>) : PageBlock
    data class Lanes(val lanes: JSONObject) : PageBlock
    data class Links(val links: List<BlockLink>) : PageBlock
    data class Folded(
        val key: String,
        val title: String,
        val text: String,
        val badge: DeviceBadge?,
        val open: Boolean,
        val toggle: PageToggle?,
        val blocks: List<PageBlock>,
    ) : PageBlock
}

internal data class PageSection(val title: String, val blocks: List<PageBlock>)

internal data class ExtensionPage(val status: DeviceBadge, val sections: List<PageSection>)

internal data class ExtensionPageView(val id: String, val name: String, val installed: Boolean, val running: Boolean, val settings: String, val page: ExtensionPage?)

internal data class CameraExtension(val id: String, val name: String, val href: String, val running: Boolean, val blocks: List<PageBlock.Folded>)

internal data class DeviceExtension(val id: String, val name: String, val state: String, val level: Int)

private val TONE_LEVELS = mapOf("ok" to DeviceLevel.Ready, "attention" to DeviceLevel.Warn, "problem" to DeviceLevel.Blocked)

private fun toneLevel(json: JSONObject?): Int = TONE_LEVELS[json?.optText("tone")] ?: DeviceLevel.Neutral

private fun toneBadge(json: JSONObject?): DeviceBadge = DeviceBadge(toneLevel(json), json?.optText("text").orEmpty())

private fun optToneBadge(json: JSONObject): DeviceBadge? = json.optJSONObject("badge")?.let(::toneBadge)

private fun parseField(json: JSONObject): PageField =
    PageField(
        name = json.optText("name"),
        label = json.optText("label"),
        type = json.optText("type"),
        value = json.optText("value"),
        placeholder = json.optText("placeholder"),
        hint = json.optText("hint"),
        options = parseOptions(json, "options"),
        required = json.optBoolean("required"),
    )

private fun textMap(json: JSONObject?): Map<String, String> = json?.keys()?.asSequence()?.associateWith { json.optText(it) }.orEmpty()

private fun parseForm(json: JSONObject?): PageForm? = json?.let { form ->
    DeviceMethod.entries.firstOrNull { it.name == form.optText("method") }?.let { method ->
        PageForm(
            label = form.optText("label"),
            method = method,
            path = form.optText("path"),
            success = form.optText("success"),
            confirm = form.optText("confirm"),
            danger = form.optBoolean("danger"),
            values = textMap(form.optJSONObject("values")),
            fields = form.deviceObjects("fields").map(::parseField),
            note = form.optText("note"),
        )
    }
}

private fun parseItem(json: JSONObject): PageItem =
    PageItem(
        title = json.optText("title"),
        at = json.optText("when"),
        lines = json.deviceTexts("lines"),
        badges = json.deviceObjects("badges").map(::toneBadge),
        actions = json.deviceObjects("actions").mapNotNull(::parseForm),
    )

private fun parseToggle(json: JSONObject?): PageToggle? {
    val start = parseForm(json?.optJSONObject("start")) ?: return null
    val stop = parseForm(json?.optJSONObject("stop")) ?: return null
    return PageToggle(json?.optText("label").orEmpty(), json?.optBoolean("on") == true, start, stop)
}

private fun lastReading(values: List<Double>, unit: String): String {
    val last = values.last()
    return when {
        last < 0 -> "no reading"
        unit == "percent" -> "${last.roundToInt()}%"
        else -> "${last.roundToInt()} $unit".trim()
    }
}

private fun parsePageChart(json: JSONObject): PageBlock.Chart? =
    parseChart(json.optJSONObject("chart"))?.takeIf { it.values.size > 1 }?.let { chart ->
        val badge = optToneBadge(json)
        val said = json.optText("text").ifEmpty { lastReading(chart.values, json.optJSONObject("chart")?.optText("unit").orEmpty()) }
        PageBlock.Chart(chart.copy(label = json.optText("title"), value = badge?.let { "$said · ${it.text}" } ?: said, level = badge?.level ?: DeviceLevel.Neutral))
    }

private fun parsePageVideo(json: JSONObject): PageVideo =
    PageVideo(json.optText("camera"), json.optText("url"), json.optText("size"), json.optText("from"), json.optText("to"), json.optBoolean("share"))

private fun parseMoment(index: Int, json: JSONObject): PageMoment =
    PageMoment(index, json.optText("at"), json.optText("text"), toneLevel(json), json.optText("note"), json.optText("badge"), json.optBoolean("minor"))

private fun parseTimeline(json: JSONObject): List<TimelinePart> {
    val parts = json.deviceObjects("timeline")
    return parts.mapIndexed { at, part ->
        val before = parts.take(at).sumOf { it.deviceObjects("moments").size }
        TimelinePart(
            title = part.optText("title"),
            span = part.optText("span"),
            videos = part.deviceObjects("videos").map(::parsePageVideo),
            moments = part.deviceObjects("moments").mapIndexed { index, moment -> parseMoment(before + index, moment) },
        )
    }
}

private fun parseFolded(json: JSONObject): PageBlock.Folded =
    PageBlock.Folded(
        key = json.optText("key"),
        title = json.optText("title"),
        text = json.optText("text"),
        badge = optToneBadge(json),
        open = json.optBoolean("open"),
        toggle = parseToggle(json.optJSONObject("toggle")),
        blocks = parseBlocks(json),
    )

private fun parseSignal(json: JSONObject): Int? = (json.opt("signal") as? Number)?.toDouble()?.coerceIn(0.0, 100.0)?.roundToInt()

private fun parseBlock(json: JSONObject): PageBlock? {
    val text = json.optText("text")
    return when (json.optText("type")) {
        "text" -> PageBlock.Text(text)
        "alert" -> PageBlock.Alert(toneBadge(json))
        "row" -> PageBlock.Row(json.optText("title"), text, optToneBadge(json), parseSignal(json))
        "details" -> PageBlock.Details(json.deviceObjects("details").map { CameraFact(it.optText("label"), it.optText("value")) })
        "chart" -> parsePageChart(json)
        "list" -> PageBlock.Items(text, json.deviceObjects("items").map(::parseItem))
        "form" -> parseForm(json.optJSONObject("form"))?.let { PageBlock.Form(it) }
        "address" -> PageBlock.Address(json.optText("path"))
        "timeline" -> PageBlock.Timeline(parseTimeline(json))
        "lanes" -> json.optJSONObject("lanes")?.takeIf { it.deviceObjects("lanes").isNotEmpty() }?.let { PageBlock.Lanes(it) }
        "links" -> PageBlock.Links(json.deviceObjects("links").map { BlockLink(it.optText("label"), it.optText("path"), it.optText("copy")) })
        "folded" -> parseFolded(json)
        else -> null
    }
}

private fun parseBlocks(json: JSONObject): List<PageBlock> = json.deviceObjects("blocks").mapNotNull(::parseBlock)

internal fun parseExtensionPage(json: JSONObject): ExtensionPageView =
    ExtensionPageView(
        id = json.optText("id"),
        name = json.optText("name"),
        installed = json.optBoolean("installed"),
        running = json.optBoolean("running"),
        settings = json.optText("settings"),
        page = json.optJSONObject("page")?.let { page ->
            ExtensionPage(toneBadge(page.optJSONObject("status")), page.deviceObjects("sections").map { PageSection(it.optText("title"), parseBlocks(it)) })
        },
    )

internal fun parseCameraExtensions(json: JSONObject?): List<CameraExtension> =
    json.deviceObjects("extensions").map {
        CameraExtension(it.optText("id"), it.optText("name"), it.optText("href"), it.optBoolean("running"), parseBlocks(it).filterIsInstance<PageBlock.Folded>())
    }

private val EXTENSION_STATES = mapOf(
    "running" to ("Running" to DeviceLevel.Ready),
    "crashing" to ("Keeps crashing" to DeviceLevel.Blocked),
    "stopped" to ("Stopped" to DeviceLevel.Neutral),
)

internal fun parseExtensionList(json: JSONObject): List<DeviceExtension>? =
    json.optJSONArray("extensions")?.deviceObjects()?.map {
        val state = it.optText("state")
        val (shown, level) = EXTENSION_STATES[state] ?: (state to DeviceLevel.Neutral)
        DeviceExtension(it.optText("id"), it.optText("name"), shown, level)
    }

internal fun cameraAnchor(id: String, key: String): String = if (key.isEmpty()) "cam-ext-$id" else "cam-ext-$id-$key"

internal fun entryAnchor(key: String): String = "entry-$key"

internal fun entryLink(base: String, path: String, key: String): String = "$base#device=${uriComponent("$path#${entryAnchor(key)}")}"

internal fun hasMoments(parts: List<TimelinePart>): Boolean = parts.any { it.moments.isNotEmpty() }

internal fun opensOnAlerts(parts: List<TimelinePart>): Boolean = parts.any { part -> part.moments.any { !it.minor } }

internal fun formParts(form: PageForm, values: Map<String, String>): Map<String, String> =
    form.values + form.fields
        .filter { it.type != "file" && (it.type != "checkbox" || (values[it.name] ?: it.value).isNotEmpty()) }
        .associate { it.name to if (it.type == "checkbox") "1" else values[it.name] ?: it.value }

internal fun missingField(form: PageForm, values: Map<String, String>, files: Map<String, File>): PageField? =
    form.fields.firstOrNull { it.required && if (it.type == "file") it.name !in files else (values[it.name] ?: it.value).isBlank() }

internal fun uploads(form: PageForm): Boolean = form.fields.any { it.type == "file" }

internal fun formRequest(form: PageForm): DeviceRequest = DeviceRequest(form.method, form.path, form.values.takeIf { it.isNotEmpty() }?.let { JSONObject(it) })

internal fun formConfirm(form: PageForm): ActionConfirm? = form.confirm.takeIf { it.isNotEmpty() }?.let { ActionConfirm(form.label, it, form.label) }

internal fun shareText(video: PageVideo): String =
    "Send about ${video.size} of ${video.camera} video to Aircast cloud to burn the telemetry in? It goes over this device's internet connection — on cellular it counts against the data plan."
