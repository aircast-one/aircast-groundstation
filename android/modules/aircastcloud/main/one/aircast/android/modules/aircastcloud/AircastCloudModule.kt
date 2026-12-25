package one.aircast.android.modules.aircastcloud

import one.aircast.android.modules.AppModule
import one.aircast.android.modules.CloudLink

internal val module = AppModule(
    name = "aircastcloud",
    cloudLink = CloudLink(
        service = "aircastcloud",
        title = "Aircast Cloud",
        detail = "Backup link via your account",
        about = "A backup link to the aircraft through your Aircast account.",
        name = "Aircast cloud",
        offered = { accountState(AccountCommands.state()) != null },
        valid = { apiBase, deviceId -> cloudApiBaseValid(apiBase) && cloudDeviceValid(deviceId) },
        create = { name, apiBase, deviceId ->
            AccountCommands.setApiBase(apiBase)
            AccountCommands.createLink(name, apiBase, deviceId)
        },
        fields = { apiBase, deviceId, showErrors, onApiBase, onDeviceId -> AircastCloudFields(apiBase, deviceId, showErrors, onApiBase, onDeviceId) },
    ),
)
