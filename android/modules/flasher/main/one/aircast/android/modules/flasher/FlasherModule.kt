package one.aircast.android.modules.flasher

import one.aircast.android.R
import one.aircast.android.modules.AppModule
import one.aircast.android.modules.ModulePage
import one.aircast.android.modules.ModuleScreen
import one.aircast.android.ui.PageLook
import one.aircast.android.ui.SettingsGroup

internal val module = AppModule(
    name = "flasher",
    start = UsbDisks::initialize,
    pages = listOf(ModulePage(FLASHER_PAGE, after = "Firmware Upgrade", FLASHER_PAGE, PageLook(SettingsGroup.General, R.drawable.ic_usb))),
    screens = listOf(
        ModuleScreen(
            page = FLASHER_PAGE,
            summary = "Set up an SD card for a new drone",
            keywords = "sd card, image, flash, aircast os, wifi, hostname, ssh, tailscale",
            newDrone = "New drone? Flash an Aircast card",
            body = { FlasherScreen(it) },
        ),
    ),
)
