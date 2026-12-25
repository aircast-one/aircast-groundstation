package one.aircast.android.modules.viewer3d

import one.aircast.android.ui.SettingsGroup
import one.aircast.android.ui.SettingsPageEntry
import one.aircast.android.ui.tabPages
import org.junit.Assert.assertEquals
import org.junit.Test

class Viewer3DModuleTest {
    @Test
    fun `its page follows the maps page under Control`() {
        val pages = listOf("3D Viewer", "Maps", "Fly View").map { SettingsPageEntry(it, showsLinks = false, showsVideoSources = false, sectionCount = 1) }
        assertEquals(listOf("Fly View", "Maps", "3D Viewer"), tabPages(SettingsGroup.Control, pages).map { it.title })
    }
}
