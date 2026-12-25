import SwiftUI

let aircastcloudModule = AppModule(
    name: "aircastcloud",
    cloudLink: CloudLink(
        service: "aircastcloud",
        title: "Aircast Cloud",
        detail: "Backup link via your account",
        about: "A backup link to the aircraft through your Aircast account.",
        name: "Aircast cloud",
        offered: { accountState(AccountCommands.state()) != nil },
        valid: { apiBase, deviceId in cloudApiBaseValid(apiBase) && cloudDeviceValid(deviceId) },
        create: { name, apiBase, deviceId in
            AccountCommands.setApiBase(apiBase)
            return AccountCommands.createLink(name, apiBase, deviceId)
        },
        fields: { apiBase, deviceId, showErrors, onApiBase, onDeviceId in
            AnyView(AircastCloudFields(apiBase: apiBase, deviceId: deviceId, showErrors: showErrors, onApiBase: onApiBase, onDeviceId: onDeviceId))
        }
    )
)
