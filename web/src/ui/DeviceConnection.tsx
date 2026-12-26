import { useState } from 'react';
import { DeviceLink, deviceServed } from '@/app/DeviceLink';
import { useValue } from '@/kotlin/State';
import { FilledTonalButton, OutlinedTextField, Text, TextButton } from '@/m3';
import { Drawable } from '@/res/Icon';
import { useDeviceReading } from '@/ui/DeviceView';
import { SettingsCard } from '@/ui/SetupRow';

export const DeviceConnection = () => {
  const served = useValue(deviceServed);
  const { origin, host } = useDeviceReading();
  if (served) return null;
  return <SettingsCard>{origin === '' ? <ConnectDevice /> : <ConnectedDevice host={host} />}</SettingsCard>;
};

const ConnectDevice = () => {
  const [address, setAddress] = useState('');
  const [busy, setBusy] = useState(false);
  const [refusal, setRefusal] = useState('');
  const connect = () => {
    setBusy(true);
    void DeviceLink.connect(address).then((refused) => {
      setBusy(false);
      setRefusal(refused ?? '');
    });
  };
  return (
    <div className="flex items-start gap-3 px-4 py-3">
      <OutlinedTextField
        className="min-w-0 flex-1"
        label="Aircast device address"
        value={address}
        placeholder="192.168.1.100 or falcon.local"
        keyboardType="uri"
        autoCorrect={false}
        isError={refusal !== ''}
        supportingText={refusal !== '' ? refusal : undefined}
        onValueChange={setAddress}
        onDone={connect}
      />
      <div className="flex h-14 items-center">
        <FilledTonalButton enabled={!busy} onClick={connect}>
          Connect
        </FilledTonalButton>
      </div>
    </div>
  );
};

const ConnectedDevice = ({ host }: { host: string }) => (
  <div className="flex min-h-14 items-center gap-3 px-4 py-2">
    <Drawable name="ic_developer_board" size={24} />
    <Text typography="bodyLarge" className="min-w-0 flex-1 break-words">
      {host}
    </Text>
    <TextButton onClick={() => void DeviceLink.disconnect()}>Disconnect</TextButton>
  </div>
);
