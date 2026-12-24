import type { ReactNode } from 'react';
import { ConnectScreen } from '@/ui/DeviceConnectScreen';
import { ExtensionMenuScreen, ExtensionSettingsScreen, ExtensionsScreen } from '@/ui/DeviceExtensionScreens';
import { EngineeringScreen } from '@/ui/DeviceEngineeringScreen';
import { RecordingsScreen } from '@/ui/DeviceRecordingsScreen';
import { DeviceSettingsScreen } from '@/ui/DeviceSettingsScreen';
import { NetworkScreen } from '@/ui/DeviceNetworkScreen';
import { CameraSetupScreen } from '@/ui/DeviceCameraSetupScreen';
import { CamerasScreen } from '@/ui/DeviceCamerasScreen';
import { SetupScreen } from '@/ui/DeviceSetupScreen';
import { TelemetryScreen } from '@/ui/DeviceTelemetryScreen';
import { VideoScreen } from '@/ui/DeviceVideoScreen';

export type DeviceScreenProps = {
  readonly href: string;
  readonly query: URLSearchParams;
  readonly onOpen: (href: string) => void;
  readonly onOpenFrom: (href: string, returnTo: string) => void;
  readonly onClose: () => void;
};

export type DeviceScreenEntry = { readonly title: string; readonly screen: (props: DeviceScreenProps) => ReactNode; readonly narrow?: boolean; readonly extension?: string };

const DEVICE_SCREENS: ReadonlyMap<string, DeviceScreenEntry> = new Map<string, DeviceScreenEntry>([
  ['/telemetry', { title: 'Telemetry', screen: TelemetryScreen }],
  ['/connect', { title: 'Ground station links', screen: ConnectScreen }],
  ['/settings/device', { title: 'Device', screen: DeviceSettingsScreen }],
  ['/settings/engineering', { title: 'Engineering', screen: EngineeringScreen }],
  ['/settings/video', { title: 'Video engine', screen: VideoScreen }],
  ['/extensions', { title: 'Extensions', screen: ExtensionsScreen }],
  ['/settings/recordings', { title: 'Recordings', screen: RecordingsScreen }],
  ['/network', { title: 'Connection', screen: NetworkScreen }],
  ['/streaming', { title: 'Cameras', screen: CamerasScreen }],
  ['/settings/camera', { title: 'Sharing & recording', screen: CameraSetupScreen }],
  ['/setup', { title: 'Device setup', screen: SetupScreen, narrow: true }],
]);

const EXTENSION_PATH = /^\/extensions\/(?!(?:add|guide)$)([^/]+)(\/settings)?$/;

export const deviceScreen = (path: string): DeviceScreenEntry | undefined => {
  const found = EXTENSION_PATH.exec(path);
  return found === null ? DEVICE_SCREENS.get(path) : { title: 'Extension', screen: found[2] === undefined ? ExtensionMenuScreen : ExtensionSettingsScreen, extension: decodeURIComponent(found[1] ?? '') };
};

export const devicePath = (href: string): { path: string; query: URLSearchParams } => {
  const url = new URL(href, 'http://device');
  return { path: url.pathname, query: url.searchParams };
};

export const deviceLinkOf = (hash: string): string | null => {
  const href = new URLSearchParams(hash.replace(/^#/, '')).get('device');
  return href !== null && href.startsWith('/') ? href : null;
};
