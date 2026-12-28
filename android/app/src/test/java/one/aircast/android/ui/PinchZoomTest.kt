package one.aircast.android.ui

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.size
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.test.TouchInjectionScope
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.performTouchInput
import androidx.compose.ui.unit.dp
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

@RunWith(RobolectricTestRunner::class)
class PinchZoomTest {
    @get:Rule
    val rule = createComposeRule()

    private fun TouchInjectionScope.spreadFingers() {
        down(0, center - Offset(10f, 0f))
        down(1, center + Offset(10f, 0f))
        moveBy(1, Offset(20f, 0f))
        moveBy(1, Offset(40f, 0f))
    }

    private fun pinched(vararg scales: Float): List<Int> = buildList {
        val pinch = PinchZoom { add(it) }
        scales.forEach(pinch::scaleTo)
        pinch.end()
    }

    @Test
    fun `fingers moving apart zoom in once and keep zooming until they lift`() {
        assertEquals(listOf(1, 0), pinched(1f, 1.02f, 1.2f, 1.6f, 2.4f, 3f))
    }

    @Test
    fun `fingers moving together only ever zoom out`() {
        assertEquals(listOf(-1, 0), pinched(1f, 0.98f, 0.8f, 0.5f, 0.3f))
    }

    @Test
    fun `fingers back where they started stop the lens, and a touch without a pinch sends nothing`() {
        assertEquals(listOf(1, 0, -1, 0), pinched(1.5f, 1f, 0.5f))
        assertEquals(emptyList<Int>(), pinched(1f, 1.05f, 0.95f))
    }

    @Test
    fun `the lens zooms from the first movement until a finger lifts, the touch is cancelled or the camera goes`() {
        val sent = mutableListOf<Int>()
        var zoomable by mutableStateOf(true)
        rule.setContent { Box(Modifier.size(200.dp).testTag("picture").pinchZoom(zoomable) { sent += it }) }
        val picture = rule.onNodeWithTag("picture")

        picture.performTouchInput { spreadFingers() }
        rule.runOnIdle { assertEquals(listOf(1), sent) }
        picture.performTouchInput { up(1) }
        rule.runOnIdle { assertEquals(listOf(1, 0), sent) }
        picture.performTouchInput { up(0) }

        picture.performTouchInput { spreadFingers(); cancel() }
        rule.runOnIdle { assertEquals(listOf(1, 0, 1, 0), sent) }

        picture.performTouchInput { spreadFingers() }
        zoomable = false
        rule.runOnIdle { assertEquals(listOf(1, 0, 1, 0, 1, 0), sent) }
    }

    @Test
    fun `bringing the fingers together never starts by zooming in`() {
        val sent = mutableListOf<Int>()
        rule.setContent { Box(Modifier.size(200.dp).testTag("picture").pinchZoom(true) { sent += it }) }
        rule.onNodeWithTag("picture").performTouchInput {
            down(0, center - Offset(60f, 0f))
            down(1, center + Offset(60f, 0f))
            moveBy(1, Offset(-30f, 0f))
            moveBy(1, Offset(-40f, 0f))
            up(1)
            up(0)
        }
        rule.runOnIdle { assertEquals(listOf(-1, 0), sent) }
    }
}
