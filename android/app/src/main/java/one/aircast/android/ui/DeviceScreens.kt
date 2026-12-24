package one.aircast.android.ui

import androidx.compose.runtime.Composable
import java.net.URI
import java.net.URLDecoder

internal data class DeviceScreenProps(
    val href: String,
    val query: Map<String, String>,
    val onOpen: (String) -> Unit,
    val onOpenFrom: (href: String, returnTo: String) -> Unit,
    val onClose: () -> Unit,
)

internal fun openedFrom(stack: List<String>, href: String, returnTo: String): List<String> = stack.dropLast(1) + returnTo + href

internal data class DeviceScreenEntry(val title: String, val screen: @Composable (DeviceScreenProps) -> Unit)

private val DEVICE_SCREENS: Map<String, DeviceScreenEntry> = mapOf(
    "/telemetry" to DeviceScreenEntry("Telemetry") { DeviceTelemetryScreen(it) },
    "/connect" to DeviceScreenEntry("Ground station links") { DeviceConnectScreen(it) },
    "/settings/device" to DeviceScreenEntry("Device") { DeviceSettingsScreen(it) },
    "/settings/engineering" to DeviceScreenEntry("Engineering") { DeviceEngineeringScreen(it) },
    "/settings/video" to DeviceScreenEntry("Video engine") { DeviceVideoScreen(it) },
    "/extensions" to DeviceScreenEntry("Extensions") { ExtensionsScreen(it) },
    "/settings/recordings" to DeviceScreenEntry("Recordings") { DeviceRecordingsScreen() },
    "/network" to DeviceScreenEntry("Connection") { DeviceNetworkScreen(it) },
    "/streaming" to DeviceScreenEntry("Cameras") { DeviceCamerasScreen(it) },
    "/settings/camera" to DeviceScreenEntry("Watching & recording") { DeviceCameraSetupScreen(it) },
    "/setup" to DeviceScreenEntry("Device setup") { DeviceSetupScreen(it) },
)

internal data class ExtensionPath(val id: String, val settings: Boolean)

internal fun extensionPath(path: String): ExtensionPath? {
    val parts = path.split('/').filter { it.isNotEmpty() }
    return when {
        parts.firstOrNull() != "extensions" -> null
        parts.size == 2 && parts[1] !in setOf("add", "guide") -> ExtensionPath(parts[1], settings = false)
        parts.size == 3 && parts[2] == "settings" -> ExtensionPath(parts[1], settings = true)
        else -> null
    }
}

internal fun deviceScreen(path: String): DeviceScreenEntry? {
    val ext = extensionPath(path) ?: return DEVICE_SCREENS[path]
    return DeviceScreenEntry("Extension") { if (ext.settings) ExtensionSettingsScreen(it) else ExtensionMenuScreen(it) }
}

internal data class DevicePath(val path: String, val query: Map<String, String>)

private fun decoded(text: String): String = URLDecoder.decode(text, "UTF-8")

internal fun devicePath(href: String): DevicePath {
    val uri = runCatching { URI(href) }.getOrNull()
    val query = uri?.rawQuery.orEmpty().split('&').filter { it.isNotEmpty() }.associate { pair ->
        decoded(pair.substringBefore('=')) to decoded(pair.substringAfter('=', ""))
    }
    return DevicePath(uri?.path?.ifEmpty { "/" } ?: href.substringBefore('?'), query)
}
