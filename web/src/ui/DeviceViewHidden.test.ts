// @vitest-environment jsdom
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { Qgc } from '@/bridge/Qgc';
import { DEVICE_VIEW, useDeviceReading } from './DeviceView';

const page = { state: 'visible' as DocumentVisibilityState };
const sendWatch = Qgc.sendWatch;

const turn = (state: DocumentVisibilityState) =>
  act(() => {
    page.state = state;
    document.dispatchEvent(new Event('visibilitychange'));
  });

const watching = () => Qgc.watchedPathsForTest().has(DEVICE_VIEW);

describe('the device view in a hidden tab', () => {
  beforeEach(() => {
    page.state = 'visible';
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => page.state });
    Qgc.sendWatch = () => undefined;
  });

  afterEach(() => {
    cleanup();
    Qgc.sendWatch = sendWatch;
    Qgc.forgetWatchesForTest();
    Reflect.deleteProperty(document, 'visibilityState');
  });

  it('is not followed while the tab is hidden, and is followed again once it is shown', () => {
    renderHook(() => useDeviceReading());
    expect(watching()).toBe(true);
    turn('hidden');
    expect(watching()).toBe(false);
    turn('visible');
    expect(watching()).toBe(true);
  });

  it('is never followed by a tab opened in the background', () => {
    page.state = 'hidden';
    renderHook(() => useDeviceReading());
    expect(watching()).toBe(false);
  });
});
