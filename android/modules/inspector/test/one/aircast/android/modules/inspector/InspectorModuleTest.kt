package one.aircast.android.modules.inspector

import one.aircast.android.ui.ANALYZE_PAGES
import one.aircast.android.ui.analyzeGate
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class InspectorModuleTest {
    private val page = module.tools.single().page

    @Test
    fun `it sits under vibration on the Analyze list and needs a vehicle`() {
        assertEquals("Vibration", ANALYZE_PAGES[ANALYZE_PAGES.indexOf(page) - 1].name)
        assertEquals("Requires a connected vehicle", analyzeGate(page, connected = false))
        assertNull(analyzeGate(page, connected = true))
    }

    @Test
    fun `its row reads the total message rate`() {
        assertEquals("15 messages/s", inspectorRateText(JSONObject("""{"available":true,"messages":[{"rateHz":5.0},{"rateHz":10.4},{"rateHz":0}]}""")))
        assertNull(inspectorRateText(JSONObject("""{"available":true,"messages":[]}""")))
    }
}
