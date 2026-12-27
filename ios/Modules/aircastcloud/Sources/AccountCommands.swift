import Foundation

enum AccountCommands {
    static func state() -> JSON { Qgc.get("account") }
    @discardableResult static func setApiBase(_ apiBase: String) -> Bool { Qgc.set("account.apiBase", apiBase) }
    @discardableResult static func signIn() -> Bool { Qgc.invoke("account.signIn") }
    @discardableResult static func signOut() -> Bool { Qgc.invoke("account.signOut") }
    @discardableResult static func cancelSignIn() -> Bool { Qgc.invoke("account.cancelSignIn") }
    static func createLink(_ name: String, _ apiBase: String, _ deviceId: String) -> Bool { Qgc.invokeResult("links.createAircastCloudLink", name, apiBase, deviceId) == .bool(true) }
}
