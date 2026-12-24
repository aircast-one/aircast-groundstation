import { describe, expect, it } from 'vitest';
import { DeviceLevel } from '@/ui/DeviceLevel';
import { composeZoom, laneKeys, parseLanesChart, parseRender, renderPath, sampleAt, toggled } from '@/ui/DeviceLanes';

describe('DeviceLanesTest', () => {
  it('a chart opens with its own defaults until someone chooses', () => {
    expect(laneKeys(null, ['signal', 'bitrate'])).toEqual(['signal', 'bitrate']);
    expect(laneKeys(['cpu'], ['signal', 'bitrate'])).toEqual(['cpu']);
  });

  it('choosing nothing stays chosen', () => {
    expect(laneKeys([], ['signal'])).toEqual([]);
  });

  it('a chip adds the lane it names and takes it away again', () => {
    expect(toggled(['signal'], 'cpu')).toEqual(['signal', 'cpu']);
    expect(toggled(['signal', 'cpu'], 'signal')).toEqual(['cpu']);
  });

  it("draws the chart the core computed in the core's plot units", () => {
    const chart = parseLanesChart({
      lanes: [
        {
          key: 'signal',
          label: 'Modem signal',
          short: 'Signal',
          peak: '41%',
          shown: true,
          lines: [[[0, 5], [25, 50.5]], [[75, 95], [100, 5]]],
          grid: [{ y: 72.5, label: '25%' }],
          markers: [{ x: 50, label: '14:02:05 modem', index: 1 }],
          readings: ['14:00:00 · 80% · 4G', '14:00:30 · no reading'],
          ticks: [{ x: 0, label: '14:00' }],
          span: '6m in all',
        },
      ],
      spans: [{ label: 'Sortie 1', from: 0.1, to: 0.9 }],
    });
    const lane = chart?.lanes[0];
    expect(lane?.lines).toEqual(['0,5 25,50.5', '75,95 100,5']);
    expect(lane?.markers[0]).toEqual({ x: 50, label: '14:02:05 modem', level: DeviceLevel.Neutral, index: 1 });
    expect(lane?.grid[0]).toEqual({ y: 72.5, label: '25%' });
    expect(lane?.readings[1]).toBe('14:00:30 · no reading');
    expect(lane?.shown).toBe(true);
    expect(chart?.spans[0]).toEqual({ label: 'Sortie 1', from: 0.1, to: 0.9 });
    expect(parseLanesChart(null)).toBeNull();
  });

  it('a cursor snaps to the nearest sample of the lane it is over', () => {
    expect(sampleAt(3, 0.9)).toEqual({ index: 2, x: 100 });
    expect(sampleAt(5, 0.3)).toEqual({ index: 1, x: 25 });
    expect(sampleAt(1, 0.7)).toEqual({ index: 0, x: 0 });
    expect(sampleAt(0, 0.5)).toBeNull();
  });

  it('a drag inside a zoom narrows the zoom it is in', () => {
    expect(composeZoom(null, 0.6, 0.2)).toEqual([0.2, 0.6]);
    expect(composeZoom([0.5, 1], 0, 0.5)).toEqual([0.5, 0.75]);
  });

  it('a share version shows the render the core is following for it', () => {
    const share = { camera: 'cam2', from: '20260922T140210', to: '20260922T141240' };
    expect(renderPath(share)).toBe('view.deviceRender(cam2,20260922T140210,20260922T141240)');
    expect(parseRender(null)).toEqual({ canStart: true, progress: '', error: '', url: '', expiry: '' });
    expect(parseRender({ canStart: false, progress: 'Sending to Aircast cloud… 25%', error: '', url: '', expiry: '' }).progress).toBe('Sending to Aircast cloud… 25%');
    expect(parseRender({ canStart: false, url: 'https://r2/x.mp4', expiry: 'Link works until 22 Oct' })).toMatchObject({ canStart: false, url: 'https://r2/x.mp4', expiry: 'Link works until 22 Oct' });
  });
});
