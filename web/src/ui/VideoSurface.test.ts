import { describe, expect, it, vi } from 'vitest';
import { CameraStatus } from '@/ui/Cameras';
import { SYNTHETIC_SOURCE } from '@/ui/SyntheticView';
import { VIDEO_FILL, VIDEO_FIT_HEIGHT, VIDEO_FIT_WIDTH, VIDEO_NO_CROP, PinchZoom, backupCamera, videoAspect, videoContentSize } from '@/ui/VideoSurface';

describe('PinchZoomTest', () => {
  const pinched = (...scales: number[]) => {
    const zoom = vi.fn();
    const pinch = new PinchZoom(zoom);
    scales.map((scale) => pinch.scaleTo(scale));
    pinch.end();
    return zoom.mock.calls.flat();
  };

  it('fingers moving apart zoom in once and keep zooming until they lift', () => {
    expect(pinched(1, 1.02, 1.2, 1.6, 2.4, 3)).toEqual([1, 0]);
  });

  it('fingers moving together only ever zoom out', () => {
    expect(pinched(1, 0.98, 0.8, 0.5, 0.3)).toEqual([-1, 0]);
  });

  it('fingers back where they started stop the lens, and a touch without a pinch sends nothing', () => {
    expect(pinched(1.5, 1, 0.5)).toEqual([1, 0, -1, 0]);
    expect(pinched(1, 1.05, 0.95)).toEqual([]);
  });
});

describe('VideoFitTest', () => {
  const wide = 16.0 / 9.0;
  const expectSize = (actual: readonly [number, number], expected: readonly [number, number], message = '') => {
    expect(actual[0], message).toBeCloseTo(expected[0], 2);
    expect(actual[1], message).toBeCloseTo(expected[1], 2);
  };

  it('each fit mode sizes the picture like FlightDisplayViewVideo', () => {
    expectSize(videoContentSize(1000, 1000, wide, VIDEO_FIT_WIDTH), [1000, 562.5]);
    expectSize(videoContentSize(1000, 1000, wide, VIDEO_FIT_HEIGHT), [1777.7778, 1000]);
    expectSize(videoContentSize(1000, 1000, wide, VIDEO_FILL), [1777.7778, 1000], 'a square box is filled by cropping the sides');
    expectSize(videoContentSize(1000, 1000, wide, VIDEO_NO_CROP), [1000, 562.5], 'no crop letterboxes');
    expectSize(videoContentSize(1000, 400, 0.0, VIDEO_NO_CROP), [1000, 400], 'no aspect known fills the box');
  });

  it("the stream's own size wins over the aspect ratio setting", () => {
    expect(videoAspect({ width: 640, height: 480 }, wide)).toBeCloseTo(4.0 / 3.0, 9);
    expect(videoAspect(null, wide)).toBeCloseTo(wide, 9);
    expect(videoAspect({ width: 0, height: 0 }, null)).toBeCloseTo(0.0, 9);
  });
});

describe('BackupVideoTest', () => {
  const camera = (slot: number, source: string) => ({ slot, stored: slot, title: source, short: source, name: source, source, url: '', tilt: null, problem: null, fromDrone: false, active: false, status: CameraStatus.Idle });

  it('a streamed camera stands by as the backup and the synthetic view never does', () => {
    const lens = camera(1, 'WebRTC (WHEP) Video Stream');
    expect(backupCamera([camera(0, 'RTSP Video Stream'), lens], 1)).toBe(lens);
    expect(backupCamera([camera(0, 'RTSP Video Stream'), camera(1, SYNTHETIC_SOURCE)], 1)).toBeNull();
    expect(backupCamera([lens], null)).toBeNull();
  });
});
