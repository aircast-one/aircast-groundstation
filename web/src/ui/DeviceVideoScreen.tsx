import { DeviceSection, DeviceSwitchRow, DeviceText, DeviceWaiting } from '@/ui/DeviceKit';
import { StatusLine } from '@/ui/DeviceKitSettings';
import type { DeviceScreenProps } from '@/ui/DeviceScreens';
import { type PublicSharing, parseVideo } from '@/ui/DeviceVideo';
import { useDeviceView } from '@/ui/DeviceView';
import { SetupRow } from '@/ui/SetupRow';

export const VideoScreen = ({ onOpen }: DeviceScreenProps) => {
  const view = useDeviceView('video', parseVideo);
  if (view === null) return <DeviceWaiting page="video" />;
  return (
    <>
      <SharingSection sharing={view.sharing} />
      <StatusLine text="These apply to every camera on this device. Which camera goes where is set on the camera itself." />
      <SetupRow title={view.engineering.title} subtitle={view.engineering.summary} icon="ic_terminal" onClick={() => onOpen(view.engineering.href)} />
    </>
  );
};

const SharingSection = ({ sharing }: { sharing: PublicSharing }) => (
  <DeviceSection title="Public share links" badge={sharing.status}>
    <DeviceText text={sharing.needsCloud && !sharing.on ? 'Connect this device to the Aircast cloud first, then turn this on.' : 'Each camera gets a link anyone can open in a browser, with no login and no VPN.'} />
    <DeviceSwitchRow
      title="Give every camera a public share link"
      checked={sharing.on}
      enabled={sharing.on || !sharing.needsCloud}
      on={{ method: 'PUT', path: '/api/v1/settings/sharing', body: { enabled: 'true' } }}
      off={{ method: 'PUT', path: '/api/v1/settings/sharing', body: { enabled: 'false' } }}
      success="Public sharing is on."
      offSuccess="Public sharing is off. Links you sent stop working."
    />
  </DeviceSection>
);
