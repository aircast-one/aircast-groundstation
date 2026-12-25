package one.aircast.android.modules.geotag

import one.aircast.android.R
import one.aircast.android.modules.AnalyzeTool
import one.aircast.android.modules.AppModule
import one.aircast.android.ui.AnalyzePage
import one.aircast.android.ui.AnalyzeSection

internal val module = AppModule(
    name = "geotag",
    tools = listOf(
        AnalyzeTool(
            AnalyzePage("GeoTag", "Geotag images", "Match photos to the flight log", AnalyzeSection.FlightData, R.drawable.ic_photo_camera) { GeoTagScreen() },
            after = AnalyzePage.LogDownload,
        ),
    ),
)
