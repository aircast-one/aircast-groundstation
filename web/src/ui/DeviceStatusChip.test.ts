import { describe, expect, it } from 'vitest';
import { deviceNeedsAttention, parseDeviceStatus } from '@/ui/DeviceStatus';
import { chipText } from '@/ui/DeviceStatusChip';

const served = { name: 'falcon', level: 2, headline: 'Camera is not sending video', checks: [{ label: 'Camera', value: 'no video', level: 2, href: '/streaming' }] };

describe('DeviceStatusChipTest', () => {
  it('says what the device is missing, and nothing once it is ready', () => {
    const status = parseDeviceStatus(served);
    expect(status).toEqual({ name: 'falcon', level: 2, headline: 'Camera is not sending video', checks: [{ level: 2, href: '/streaming' }] });
    expect(status !== null && chipText(status)).toBe('falcon · Camera is not sending video');
    expect(deviceNeedsAttention(status)).toBe(true);
    expect(deviceNeedsAttention(parseDeviceStatus({ ...served, level: 0 }))).toBe(false);
    expect(parseDeviceStatus({ name: 'falcon' })).toBeNull();
    expect(parseDeviceStatus(null)).toBeNull();
  });
});
