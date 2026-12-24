import SwiftUI

struct DeviceVideoScreen: View {
    let props: DeviceScreenProps
    @DeviceView("video") private var reading

    var body: some View {
        NativeForm {
            if let view = deviceView(reading, parseVideo) {
                SharingSection(sharing: view.sharing)
                FootNote(text: "These apply to every camera on this device. Which camera goes where is set on the camera itself.")
                Section {
                    SetupRow(title: view.engineering.title, onClick: { props.onOpen(view.engineering.href) }, icon: .terminal, subtitle: view.engineering.summary)
                }
            } else {
                FootNote(text: DEVICE_WAITING)
            }
        }
    }
}

private struct SharingSection: View {
    let sharing: PublicSharing

    var body: some View {
        DeviceSection(title: "Public share links", badge: sharing.status) {
            DeviceText(text: sharing.needsCloud && !sharing.on ? "Connect this device to the Aircast cloud first, then turn this on." : "Each camera gets a link anyone can open in a browser, with no login and no VPN.")
            DeviceSwitchRow(
                title: "Give every camera a public share link",
                checked: sharing.on,
                on: DeviceRequest(method: .PUT, path: "/api/v1/settings/sharing", body: deviceBody(["enabled": "true"])),
                off: DeviceRequest(method: .PUT, path: "/api/v1/settings/sharing", body: deviceBody(["enabled": "false"])),
                success: "Public sharing is on.",
                offSuccess: "Public sharing is off. Links you sent stop working.",
                enabled: sharing.on || !sharing.needsCloud
            )
        }
    }
}
