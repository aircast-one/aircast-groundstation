package one.aircast.android.modules.routerecorder

import androidx.compose.runtime.getValue
import androidx.compose.runtime.rememberCoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import one.aircast.android.bridge.qgcDerived
import one.aircast.android.modules.AppModule
import one.aircast.android.modules.ModuleWidget

internal val module = AppModule(
    name = "routerecorder",
    widget = ModuleWidget("routeRecording") { RouteRecordingPill() },
    moreTile = { onRefusal ->
        val recorder by qgcDerived(ROUTE_RECORDER_VIEW, ::routeRecorder)
        val scope = rememberCoroutineScope()
        routeTile(recorder) { recording -> scope.launch { onRefusal(withContext(Dispatchers.Default) { toggleRoute(recording) }) } }
    },
    notice = { onOpenPlan -> RouteSavedNotice(onOpenPlan) },
)
