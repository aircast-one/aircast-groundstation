import { type Json, isJson, jsonObjects, optInt, optJSONArray, optText } from '@/bridge/Json';
import { DeviceLevel } from '@/ui/DeviceLevel';
import { useDeviceView } from '@/ui/DeviceView';

export type DeviceCheck = { readonly level: number; readonly href: string };

export type DeviceStatus = {
  readonly name: string;
  readonly level: number;
  readonly headline: string;
  readonly checks: readonly DeviceCheck[];
};

const parseCheck = (check: Json): DeviceCheck => ({ level: optInt(check, 'level'), href: optText(check, 'href') });

export const parseDeviceStatus = (json: unknown): DeviceStatus | null =>
  isJson(json) && optText(json, 'headline') !== ''
    ? { name: optText(json, 'name'), level: optInt(json, 'level'), headline: optText(json, 'headline'), checks: jsonObjects(optJSONArray(json, 'checks')).map(parseCheck) }
    : null;

export const deviceNeedsAttention = (status: DeviceStatus | null): boolean => status !== null && status.level !== DeviceLevel.Ready;

export const useDeviceStatus = (): DeviceStatus | null => useDeviceView(parseDeviceStatus);
