package one.aircast.android.modules.traffic

import one.aircast.android.bridge.Fact
import one.aircast.android.ui.REQUESTABLE_SHEETS
import one.aircast.android.ui.SettingsGroup
import one.aircast.android.ui.SettingsPageEntry
import one.aircast.android.ui.pageTitle
import one.aircast.android.ui.pilotWorded
import one.aircast.android.ui.tabPages
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class TrafficModuleTest {
    @Test
    fun `its server page comes first among the safety pages under a readable title`() {
        val pages = listOf("Remote ID", "Fly View", "ADSB Server", "Video").map { SettingsPageEntry(it, showsLinks = false, showsVideoSources = false, sectionCount = 0) }
        assertEquals(listOf("Fly View", "ADSB Server", "Remote ID"), tabPages(SettingsGroup.Safety, pages).map { it.title })
        assertEquals("ADS-B server", pageTitle("ADSB Server"))
    }

    @Test
    fun `its switch is worded for a pilot`() {
        val fact = Fact(
            path = "settings.adsbVehicleManagerSettings.adsbServerConnectEnabled", name = "adsbServerConnectEnabled", description = "", units = "", valueString = "", value = 0,
            enumStrings = emptyList(), enumIndex = -1, isBool = true, isString = false, readOnly = false,
        )
        assertEquals("Show nearby aircraft (ADS-B)", pilotWorded(fact).shortLabel)
    }

    @Test
    fun `a request can open its sheet`() = assertTrue(TRAFFIC_SHEET in REQUESTABLE_SHEETS)
}
