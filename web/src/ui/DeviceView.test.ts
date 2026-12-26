import { describe, expect, it } from 'vitest';
import { deviceReading, resolveDeviceUrl } from '@/ui/DeviceView';

describe('DeviceViewTest', () => {
  it('a device URL is the path itself on the device, and the device address anywhere else', () => {
    expect(resolveDeviceUrl('', '/telemetry')).toBe('/telemetry');
    expect(resolveDeviceUrl('http://192.168.1.100', '/streaming')).toBe('http://192.168.1.100/streaming');
    expect(resolveDeviceUrl('http://falcon.local:8080', '/')).toBe('http://falcon.local:8080/');
  });

  it('reads as the device it came from and the view the device last sent', () => {
    expect(deviceReading({ kind: 'object', page: 'aircraft', origin: 'http://falcon.local', host: 'falcon.local', view: { headline: 'Ready' } })).toEqual({ origin: 'http://falcon.local', host: 'falcon.local', view: { headline: 'Ready' } });
    expect(deviceReading(null)).toEqual({ origin: '', host: '', view: null });
  });
});
