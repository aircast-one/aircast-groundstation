import { Surface, Text } from '@/m3';
import { MaterialIcon } from '@/res/Icon';
import { Color, aircast, md, withAlpha } from '@/theme/Colors';
import { DeviceLevel } from '@/ui/DeviceLevel';
import { type DeviceStatus, deviceNeedsAttention, useDeviceStatus } from '@/ui/DeviceStatus';
import { openDevicePage } from '@/ui/DeviceView';
import { useFlyIsPortrait } from '@/ui/FlyShell';
import { useOsdBackdrop } from '@/ui/Osd';

const levelColor = (level: number): string => (level === DeviceLevel.Warn ? aircast('warning') : level === DeviceLevel.Blocked ? aircast('alert') : md('onSurfaceVariant'));

export const chipText = (status: DeviceStatus): string => (status.name !== '' ? `${status.name} · ${status.headline}` : status.headline);

const openDeviceHome = (): void => openDevicePage('/');

export const DeviceStatusChip = () => {
  const status = useDeviceStatus();
  const backdrop = useOsdBackdrop(withAlpha(Color.Black, 0.45));
  const narrow = useFlyIsPortrait();
  if (status === null || !deviceNeedsAttention(status)) return null;
  return narrow ? (
    <Surface shape="full" color={backdrop} contentColor={aircast('outdoorForeground')} className="relative grid size-10 shrink-0 place-items-center" label={`${status.name}: ${status.headline}`} title={chipText(status)} onClick={openDeviceHome}>
      <MaterialIcon name="developer_board" size={22} />
      <span className="absolute top-1.5 right-1.5 size-2.5 rounded-full ring-2 ring-black/40" style={{ background: levelColor(status.level) }} />
    </Surface>
  ) : (
    <Surface shape="full" color={backdrop} contentColor={aircast('outdoorForeground')} className="min-w-0 shrink px-3 py-1.5" label={`${status.name}: ${status.headline}`} onClick={openDeviceHome}>
      <span className="flex min-w-0 items-center gap-2">
        <span className="size-2 shrink-0 rounded-full" style={{ background: levelColor(status.level) }} />
        <Text typography="labelLarge" maxLines={1} ellipsis>
          {chipText(status)}
        </Text>
      </span>
    </Surface>
  );
};
