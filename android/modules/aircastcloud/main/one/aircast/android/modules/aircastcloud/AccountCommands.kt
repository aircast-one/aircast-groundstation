package one.aircast.android.modules.aircastcloud

import one.aircast.android.bridge.Qgc
import org.json.JSONObject

internal object AccountCommands {
    fun state(): JSONObject = Qgc.get("account")
    fun setApiBase(apiBase: String): Boolean = Qgc.set("account.apiBase", apiBase)
    fun signIn(): Boolean = Qgc.invoke("account.signIn")
    fun signOut(): Boolean = Qgc.invoke("account.signOut")
    fun cancelSignIn(): Boolean = Qgc.invoke("account.cancelSignIn")
    fun createLink(name: String, apiBase: String, deviceId: String): Boolean = Qgc.invokeResult("links.createAircastCloudLink", name, apiBase, deviceId) == true
}
