package one.aircast.android.ui

import one.aircast.map.optText
import org.json.JSONObject

internal data class PublicSharing(val status: DeviceBadge, val on: Boolean, val needsCloud: Boolean)

internal data class DevicePageLink(val title: String, val href: String, val summary: String)

internal data class VideoView(val sharing: PublicSharing, val engineering: DevicePageLink)

private fun parseSharing(json: JSONObject): PublicSharing =
    PublicSharing(parseBadge(json.optJSONObject("status")), json.optBoolean("on"), json.optBoolean("needsCloud"))

private fun parsePageLink(json: JSONObject?): DevicePageLink = DevicePageLink(json?.optText("title").orEmpty(), json?.optText("href").orEmpty(), json?.optText("summary").orEmpty())

internal fun parseVideo(json: JSONObject): VideoView? =
    json.optJSONObject("sharing")?.let { sharing ->
        VideoView(parseSharing(sharing), parsePageLink(json.optJSONObject("engineering")))
    }
