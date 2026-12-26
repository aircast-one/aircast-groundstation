import { describe, expect, it, vi } from 'vitest';
import { cloudLink, cloudLinks } from './cloudLink';
import { showMapView } from './mapView';

const shown = vi.hoisted(() => new Map<string, boolean>());

vi.mock('virtual:modules', () => ({
  MODULES: ['first', 'second'].map((name) => ({
    name,
    cloudLink: { service: name, name: `${name} cloud` },
    mapView: { action: name, show: (on: boolean) => shown.set(name, on) },
  })),
}));

describe('module slots', () => {
  it('several modules can each bring a cloud, and a link finds its own', () => {
    expect(cloudLinks().map((it) => it.service)).toEqual(['first', 'second']);
    expect(cloudLink('second')?.name).toBe('second cloud');
    expect(cloudLink('gone')).toBeNull();
  });

  it('showing one map view hides the others', () => {
    showMapView('first');
    expect([...shown]).toEqual([['second', false], ['first', true]]);
    showMapView('second');
    expect(Object.fromEntries(shown)).toEqual({ first: false, second: true });
  });
});
