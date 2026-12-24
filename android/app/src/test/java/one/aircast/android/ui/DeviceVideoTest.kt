package one.aircast.android.ui

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Test

class DeviceVideoTest {
    private val served =
        """
        {
          "sharing": {"status": {"level": 3, "text": "off"}, "on": false, "needsCloud": true},
          "engineering": {"title": "Engineering", "href": "/settings/engineering", "icon": "server", "summary": "mediamtx"}
        }
        """

    @Test
    fun `reads the video page the device serves`() {
        val view = parseVideo(JSONObject(served))
        assertEquals(PublicSharing(DeviceBadge(3, "off"), on = false, needsCloud = true), view?.sharing)
        assertEquals(DevicePageLink("Engineering", "/settings/engineering", "mediamtx"), view?.engineering)
    }

    @Test
    fun `reads sharing that is on and treats missing flags as off`() {
        val on = JSONObject(served).put("sharing", JSONObject("""{"status": {"level": 0, "text": "on"}, "on": true}"""))
        assertEquals(PublicSharing(DeviceBadge(0, "on"), on = true, needsCloud = false), parseVideo(on)?.sharing)
        val bare = JSONObject(served).put("sharing", JSONObject())
        assertEquals(PublicSharing(DeviceBadge(0, ""), on = false, needsCloud = false), parseVideo(bare)?.sharing)
    }
}
