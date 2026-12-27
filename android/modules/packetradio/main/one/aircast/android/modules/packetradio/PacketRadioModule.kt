package one.aircast.android.modules.packetradio

import one.aircast.android.R
import one.aircast.android.modules.AppModule
import one.aircast.android.modules.ModulePage
import one.aircast.android.ui.PageLook
import one.aircast.android.ui.SettingsGroup

internal val module = AppModule(
    name = "packetradio",
    start = WfbUsb::initialize,
    pages = listOf(ModulePage("Packet Radio", after = "MAVLink", title = "Packet Radio", look = PageLook(SettingsGroup.Transmission, R.drawable.ic_wifi))),
    headers = mapOf("Packet Radio" to { onWrite -> PacketRadioSection(onWrite) }),
)
