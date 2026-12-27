package one.aircast.android.modules.gpsresilience

import one.aircast.android.modules.AppModule
import one.aircast.android.modules.ModuleIndicator

internal val module = AppModule(
    name = "gpsresilience",
    indicators = listOf(ModuleIndicator("gpsResilience", after = "remoteId", standalone = false) { { GpsResilienceCell() } }),
)
