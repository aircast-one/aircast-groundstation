package one.aircast.android.modules.gcsbattery

import one.aircast.android.modules.AppModule
import one.aircast.android.modules.ModuleIndicator

internal val module = AppModule(
    name = "gcsbattery",
    indicators = listOf(
        ModuleIndicator("gcsBattery", after = "rtk", standalone = true) { rememberGcsBattery()?.let { { GcsBatteryCell(it) } } },
    ),
)
