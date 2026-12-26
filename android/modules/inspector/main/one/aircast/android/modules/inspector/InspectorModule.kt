package one.aircast.android.modules.inspector

import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import one.aircast.android.R
import one.aircast.android.bridge.qgcPath
import one.aircast.android.modules.AnalyzeTool
import one.aircast.android.modules.AppModule
import one.aircast.android.ui.AnalyzePage
import one.aircast.android.ui.AnalyzeSection

@Composable
private fun rateText(): String? {
    val view by qgcPath(INSPECTOR_VIEW)
    return remember(view) { inspectorRateText(view) }
}

internal val module = AppModule(
    name = "inspector",
    tools = listOf(
        AnalyzeTool(
            AnalyzePage("Inspector", "MAVLink inspector", "Live message rates and field values", AnalyzeSection.Live, R.drawable.ic_analytics, requiresVehicle = true) { InspectorScreen() },
            after = AnalyzePage.Vibration,
            liveText = { rateText() },
        ),
    ),
)
