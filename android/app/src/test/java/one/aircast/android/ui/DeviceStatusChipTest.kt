package one.aircast.android.ui

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class DeviceStatusChipTest {
    private fun served(level: Int) = JSONObject("""{"origin":"http://falcon.local","view":{"name":"falcon","level":$level,"headline":"Camera is not sending video"}}""")

    @Test
    fun `the chip names the device and what is wrong, and hides once it is ready or silent`() {
        val trouble = deviceTrouble(served(2))
        assertEquals(DeviceTrouble("http://falcon.local", "falcon", 2, "Camera is not sending video"), trouble)
        assertEquals("falcon · Camera is not sending video", chipText(trouble!!))
        assertNull(deviceTrouble(served(0)))
        assertNull(deviceTrouble(JSONObject("""{"origin":"","view":null}""")))
        assertNull(deviceTrouble(null))
    }
}
