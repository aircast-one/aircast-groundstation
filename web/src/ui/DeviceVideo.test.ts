import { describe, expect, it } from 'vitest';
import { parseVideo } from '@/ui/DeviceVideo';

const served = {
  sharing: { status: { level: 3, text: 'off' }, needsCloud: true },
  engineering: { title: 'Engineering', href: '/settings/engineering', icon: 'server', summary: 'mediamtx' },
};

describe('DeviceVideoTest', () => {
  it('reads the video page the device serves', () => {
    const view = parseVideo(served);
    expect(view?.sharing).toEqual({ status: { level: 3, text: 'off' }, on: false, needsCloud: true });
    expect(view?.engineering).toEqual({ title: 'Engineering', href: '/settings/engineering', summary: 'mediamtx' });
  });

  it('reads sharing that is on and treats missing flags as off', () => {
    expect(parseVideo({ ...served, sharing: { status: { level: 0, text: 'on' }, on: true } })?.sharing).toMatchObject({ on: true, needsCloud: false });
    expect(parseVideo({ ...served, sharing: {} })?.sharing).toMatchObject({ on: false, needsCloud: false });
  });
});
