package one.aircast.android.ui

import androidx.compose.runtime.Composable
import one.aircast.android.R
import org.json.JSONObject

@Composable
internal fun DeviceVideoScreen(props: DeviceScreenProps) {
    val view = deviceView("video", ::parseVideo) ?: return FootNote("Waiting for the device to answer…")
    SharingSection(view.sharing)
    StatusLine("These apply to every camera on this device. Which camera goes where is set on the camera itself.")
    SetupRow(title = view.engineering.title, subtitle = view.engineering.summary, icon = R.drawable.ic_terminal, onClick = { props.onOpen(view.engineering.href) })
}

@Composable
private fun SharingSection(sharing: PublicSharing) {
    DeviceSection("Public share links", sharing.status) {
        DeviceText(if (sharing.needsCloud && !sharing.on) "Connect this device to the Aircast cloud first, then turn this on." else "Each camera gets a link anyone can open in a browser, with no login and no VPN.")
        DeviceSwitchRow(
            title = "Give every camera a public share link",
            checked = sharing.on,
            on = DeviceRequest(DeviceMethod.PUT, "/api/v1/settings/sharing", JSONObject(mapOf("enabled" to "true"))),
            off = DeviceRequest(DeviceMethod.PUT, "/api/v1/settings/sharing", JSONObject(mapOf("enabled" to "false"))),
            success = "Public sharing is on.",
            offSuccess = "Public sharing is off. Links you sent stop working.",
            enabled = sharing.on || !sharing.needsCloud,
        )
    }
}
