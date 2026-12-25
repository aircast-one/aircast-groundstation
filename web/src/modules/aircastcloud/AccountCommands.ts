import type { Json } from '@/bridge/Json';
import { Qgc } from '@/bridge/Qgc';

export const AccountCommands = {
  state: (): Promise<Json> => Qgc.get('account'),
  setApiBase: (apiBase: string): Promise<boolean> => Qgc.set('account.apiBase', apiBase),
  signIn: (): Promise<boolean> => Qgc.invoke('account.signIn'),
  signOut: (): Promise<boolean> => Qgc.invoke('account.signOut'),
  cancelSignIn: (): Promise<boolean> => Qgc.invoke('account.cancelSignIn'),
  createLink: async (name: string, apiBase: string, deviceId: string): Promise<boolean> => (await Qgc.invokeResult('links.createAircastCloudLink', name, apiBase, deviceId)) === true,
};
