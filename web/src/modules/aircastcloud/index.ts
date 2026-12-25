import { Module } from '../Module';
import { AccountCommands } from './AccountCommands';
import { AircastCloudFields, DEFAULT_ACCOUNT_SERVER, accountState, cloudApiBaseValid, cloudDeviceValid } from './AircastCloud';

export const module = Module({
  name: 'aircastcloud',
  cloudLink: {
    service: 'aircastcloud',
    title: 'Aircast Cloud',
    detail: 'Backup link via your account',
    about: 'A backup link to the aircraft through your Aircast account.',
    name: 'Aircast cloud',
    server: DEFAULT_ACCOUNT_SERVER,
    offered: async () => accountState(await AccountCommands.state()) !== null,
    valid: (apiBase, deviceId) => cloudApiBaseValid(apiBase) && cloudDeviceValid(deviceId),
    create: async (name, apiBase, deviceId) => {
      await AccountCommands.setApiBase(apiBase);
      return AccountCommands.createLink(name, apiBase, deviceId);
    },
    Fields: AircastCloudFields,
  },
});
