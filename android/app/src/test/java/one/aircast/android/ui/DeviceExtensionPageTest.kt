package one.aircast.android.ui

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

class DeviceExtensionPageTest {
    private fun blocks(json: String): List<PageBlock> =
        parseExtensionPage(JSONObject("""{"id":"kite","name":"Kite","installed":true,"running":true,"page":{"status":{"text":"on air","tone":"ok"},"sections":[{"title":"Link","blocks":[$json]}]}}"""))
            .page!!.sections.first().blocks

    @Test
    fun `reads a page and says why there is none`() {
        assertEquals(
            ExtensionPageView("kite", "Kite", installed = true, running = false, settings = "/extensions/kite/settings", page = null),
            parseExtensionPage(JSONObject("""{"id":"kite","name":"Kite","installed":true,"running":false,"settings":"/extensions/kite/settings"}""")),
        )
        assertEquals(listOf(PageBlock.Alert(DeviceBadge(DeviceLevel.Blocked, "Too hot"))), blocks("""{"type":"alert","text":"Too hot","tone":"problem"}"""))
    }

    @Test
    fun `leaves out a block it does not know and a form that cannot be sent`() {
        assertEquals(listOf(PageBlock.Text("hi")), blocks("""{"type":"hologram"},{"type":"form","form":{"label":"Go","method":"BREW","path":"/x"}},{"type":"text","text":"hi"}"""))
    }

    @Test
    fun `reads the last value of a chart and leaves out one with nothing to draw`() {
        assertEquals(
            listOf(PageBlock.Chart(DeviceChartView("Signal", listOf(80.0, 41.4), 100, "41% · weak", DeviceLevel.Warn))),
            blocks("""{"type":"chart","title":"Signal","chart":{"values":[80,41.4],"max":100,"unit":"percent"},"badge":{"text":"weak","tone":"attention"}}"""),
        )
        assertEquals(emptyList<PageBlock>(), blocks("""{"type":"chart","title":"Signal","chart":{"values":[80],"max":100}}"""))
    }

    @Test
    fun `counts moments across the parts of a timeline the way chart markers do`() {
        val timeline = blocks(
            """{"type":"timeline","timeline":[{"title":"Before","moments":[{"at":"14:00","text":"a","minor":true},{"at":"14:01","text":"b","minor":true}]},{"title":"After","moments":[{"at":"14:02","text":"c","tone":"problem"}]}]}""",
        ).first() as PageBlock.Timeline
        assertEquals(listOf(0, 1, 2), timeline.parts.flatMap { part -> part.moments.map { it.index } })
        assertTrue(opensOnAlerts(timeline.parts))
        assertFalse(opensOnAlerts(timeline.parts.take(1)))
    }

    @Test
    fun `a copied link opens the fly app straight on that entry`() {
        assertEquals("http://falcon.local/fly/#device=%2Fextensions%2Fkite%23entry-20261029", entryLink("http://falcon.local/fly/", "/extensions/kite", "20261029"))
    }

    @Test
    fun `sends fixed values, typed fields and a checkbox only when it is on`() {
        val form = (
            blocks(
                """{"type":"form","form":{"label":"Save","method":"PUT","path":"/api/v1/extensions/kite/settings","values":{"camera":"cam2"},"fields":[
                {"name":"channel","label":"Channel","type":"number","value":"165","required":true},{"name":"boost","label":"Boost","type":"checkbox"},{"name":"key","label":"Key","type":"file","required":true}]}}""",
            ).first() as PageBlock.Form
            ).form
        assertEquals(mapOf("camera" to "cam2", "channel" to "40"), formParts(form, mapOf("channel" to "40")))
        assertEquals(mapOf("camera" to "cam2", "channel" to "165", "boost" to "1"), formParts(form, mapOf("boost" to "1")))
        assertEquals("channel", missingField(form, mapOf("channel" to " "), emptyMap())?.name)
        assertEquals("key", missingField(form, emptyMap(), emptyMap())?.name)
        assertNull(missingField(form, emptyMap(), mapOf("key" to File("key"))))
        assertTrue(uploads(form))
    }

    @Test
    fun `lists extensions with their state`() {
        assertEquals(
            listOf(DeviceExtension("rtk", "RTK", "Running", DeviceLevel.Ready), DeviceExtension("lander", "Lander", "Keeps crashing", DeviceLevel.Blocked), DeviceExtension("x", "X", "updating", DeviceLevel.Neutral)),
            parseExtensionList(JSONObject("""{"extensions":[{"id":"rtk","name":"RTK","state":"running"},{"id":"lander","name":"Lander","state":"crashing"},{"id":"x","name":"X","state":"updating"}]}""")),
        )
        assertNull(parseExtensionList(JSONObject("{}")))
    }
}
