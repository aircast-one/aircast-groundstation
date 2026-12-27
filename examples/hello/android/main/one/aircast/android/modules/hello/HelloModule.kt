package one.aircast.android.modules.hello

import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.getValue
import one.aircast.android.bridge.qgcPath
import one.aircast.android.modules.AppModule

internal val module = AppModule(
    name = "hello",
    banner = { modifier ->
        val view by qgcPath("view.hello")
        view?.optString("text")?.let { Surface(modifier) { Text(it) } }
    },
)
