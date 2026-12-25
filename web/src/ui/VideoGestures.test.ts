import { describe, expect, it } from 'vitest';
import { wheelScale } from './VideoGestures';

describe('VideoGesturesTest', () => {
  it('the wheel rolled away zooms in, toward you zooms out, and line deltas count as pixels', () => {
    expect(wheelScale(-100, 0)).toBeGreaterThan(1.0);
    expect(wheelScale(100, 0)).toBeLessThan(1.0);
    expect(wheelScale(100, 0) * wheelScale(-100, 0)).toBeCloseTo(1.0);
    expect(wheelScale(1, 1)).toBeCloseTo(wheelScale(16, 0));
  });
});
