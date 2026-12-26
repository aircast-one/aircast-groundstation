package one.aircast.android.modules.map3d

import one.aircast.android.ui.LOOKING_TITLE
import one.aircast.android.ui.MapPoint
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class Map3dViewTest {
    @Test
    fun `the 3d map waits for an aircraft unless it holds a spot, then says nothing once it has drawn`() {
        val following = map3dState(null)
        val holding = map3dState(JSONObject("""{"heading":0,"following":false,"aircraft":false}"""))
        assertEquals(LOOKING_TITLE, map3dNote(null, following))
        assertEquals(LOOKING_TITLE, map3dNote(JSONObject("""{"available":false,"native":true}"""), following))
        assertEquals("Loading 3D view…", map3dNote(JSONObject("""{"available":false,"draw":"loading"}"""), holding))
        assertEquals("Loading 3D view…", map3dNote(JSONObject("""{"available":true,"draw":"loading"}"""), following))
        assertNull(map3dNote(JSONObject("""{"available":true,"draw":"drawn"}"""), following))
    }

    @Test
    fun `the 3d map state follows the aircraft until the core says otherwise`() {
        assertEquals(Map3dState(0.0, following = true, aircraft = false), map3dState(null))
        assertEquals(Map3dState(250.0, following = false, aircraft = true), map3dState(JSONObject("""{"heading":250,"following":false,"aircraft":true}""")))
    }

    @Test
    fun `a press on the 3D map opens the menu only where the core found ground`() {
        assertEquals(MapPoint(-35.36, 149.16), pickedPoint(JSONObject("""{"ok":true,"latitude":-35.36,"longitude":149.16}""")))
        assertEquals(null, pickedPoint(JSONObject("""{"ok":false,"reason":"There is no ground under that point."}""")))
        assertEquals(null, pickedPoint(JSONObject("""{"ok":true}""")))
        assertEquals(null, pickedPoint(null))
    }
}
