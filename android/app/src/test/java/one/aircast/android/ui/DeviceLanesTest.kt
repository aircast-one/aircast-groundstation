package one.aircast.android.ui

import androidx.compose.ui.geometry.Offset
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class DeviceLanesTest {
    @Test
    fun `a chart opens with its own defaults until someone chooses`() {
        assertEquals(listOf("signal", "bitrate"), laneKeys(null, listOf("signal", "bitrate")))
        assertEquals(listOf("cpu"), laneKeys(listOf("cpu"), listOf("signal", "bitrate")))
    }

    @Test
    fun `choosing nothing stays chosen`() {
        assertEquals(emptyList<String>(), laneKeys(emptyList(), listOf("signal")))
    }

    @Test
    fun `a chip adds the lane it names and takes it away again`() {
        assertEquals(listOf("signal", "cpu"), toggled(listOf("signal"), "cpu"))
        assertEquals(listOf("cpu"), toggled(listOf("signal", "cpu"), "signal"))
    }

    @Test
    fun `draws the chart the core computed in the core's plot units`() {
        val chart = parseLanesChart(
            JSONObject(
                """{"lanes":[{"key":"signal","label":"Modem signal","short":"Signal","peak":"41%","shown":true,
                  "lines":[[[0,5],[25,50.5]],[[75,95],[100,5]]],
                  "grid":[{"y":72.5,"label":"25%"}],
                  "markers":[{"x":50,"label":"14:02:05 modem","index":1}],
                  "readings":["14:00:00 · 80% · 4G","14:00:30 · no reading"],
                  "ticks":[{"x":0,"label":"14:00"}],
                  "span":"6m in all"}],
                "spans":[{"label":"Sortie 1","from":0.1,"to":0.9}]}""",
            ),
        )
        val lane = chart?.lanes?.first()
        assertEquals(listOf(listOf(Offset(0f, 5f), Offset(25f, 50.5f)), listOf(Offset(75f, 95f), Offset(100f, 5f))), lane?.lines)
        assertEquals(ChartMarker(50f, "14:02:05 modem", DeviceLevel.Neutral, 1), lane?.markers?.first())
        assertEquals(ChartGrid(72.5f, "25%"), lane?.grid?.first())
        assertEquals("14:00:30 · no reading", lane?.readings?.get(1))
        assertTrue(lane?.shown == true)
        assertEquals(ChartSpan("Sortie 1", 0.1, 0.9), chart?.spans?.first())
        assertNull(parseLanesChart(null))
    }

    @Test
    fun `a cursor snaps to the nearest sample of the lane it is under`() {
        assertEquals(LaneSample(2, 100f), sampleAt(3, 0.9))
        assertEquals(LaneSample(1, 25f), sampleAt(5, 0.3))
        assertEquals(LaneSample(0, 0f), sampleAt(1, 0.7))
        assertNull(sampleAt(0, 0.5))
    }

    @Test
    fun `a drag inside a zoom narrows the zoom it is in`() {
        assertEquals(Zoom(0.2, 0.6), composeZoom(null, 0.6, 0.2))
        assertEquals(Zoom(0.5, 0.75), composeZoom(Zoom(0.5, 1.0), 0.0, 0.5))
    }

    @Test
    fun `a share version shows the render the core is following for it`() {
        val video = PageVideo("cam2", "", "1.2 MB", "20260922T140210", "20260922T141240", share = true)
        assertEquals("view.deviceRender(cam2,20260922T140210,20260922T141240)", renderPath(video))
        assertEquals(VideoRender(canStart = true, progress = "", error = "", url = "", expiry = ""), parseRender(null))
        assertEquals(
            VideoRender(canStart = false, progress = "", error = "", url = "https://r2/x.mp4", expiry = "Link works until 22 Oct"),
            parseRender(JSONObject("""{"canStart":false,"progress":"","error":"","url":"https://r2/x.mp4","expiry":"Link works until 22 Oct"}""")),
        )
    }
}
