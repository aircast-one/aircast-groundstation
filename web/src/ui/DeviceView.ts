import { useMemo } from 'react';
import { type Json, opt, optBoolean, optJSONObject, optText, parseJson } from '@/bridge/Json';
import { Qgc } from '@/bridge/Qgc';
import { useQgcPathHoldingLast } from '@/bridge/QgcState';
import { call } from '@/core/client';
import { usePageShown } from '@/kotlin/PageShown';
import { openUri } from '@/kotlin/Platform';

export const DEVICE_CONNECT = 'device.connect';
export const DEVICE_DISCONNECT = 'device.disconnect';
const DEVICE_READ = 'device.read';
export const DEVICE_VIEW = 'view.device(aircraft)';

export type DeviceReading = { readonly origin: string; readonly host: string; readonly view: Json | null };

export const deviceReading = (json: Json | null): DeviceReading => ({
  origin: optText(json, 'origin'),
  host: optText(json, 'host'),
  view: optJSONObject(json, 'view'),
});

export const useDeviceReading = (): DeviceReading => {
  const json = useQgcPathHoldingLast(DEVICE_VIEW, usePageShown());
  return useMemo(() => deviceReading(json), [json]);
};

export const useDeviceView = <T,>(parse: (json: unknown) => T | null): T | null => {
  const { view } = useDeviceReading();
  return useMemo(() => (view === null ? null : parse(view)), [view]);
};

export const resolveDeviceUrl = (origin: string, path: string): string => (origin === '' ? path : new URL(path, origin).href);

export const openDevicePage = (path: string): void => openUri(resolveDeviceUrl(deviceReading(Qgc.path(DEVICE_VIEW)).origin, path));

export const deviceInvoke = async (path: string, ...args: unknown[]): Promise<Json | null> => {
  const reply = await call<unknown>('deviceInvoke', path, JSON.stringify(args));
  return typeof reply === 'string' ? parseJson(reply) : null;
};

export const deviceRead = async <T,>(path: string, parse: (json: unknown) => T | null): Promise<T | null> => {
  const answer = await deviceInvoke(DEVICE_READ, path);
  return optBoolean(answer, 'ok') ? parse(opt(answer, 'result')) : null;
};
