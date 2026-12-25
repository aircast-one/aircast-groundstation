package one.aircast.android.modules.geotag

import one.aircast.android.ui.ANALYZE_PAGES
import one.aircast.android.ui.analyzeGate
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class GeoTagModuleTest {
    @Test
    fun `it sits under the flight logs and works with no vehicle`() {
        val page = module.tools.single().page
        assertEquals("LogDownload", ANALYZE_PAGES[ANALYZE_PAGES.indexOf(page) - 1].name)
        assertNull(analyzeGate(page, connected = false))
    }
}
