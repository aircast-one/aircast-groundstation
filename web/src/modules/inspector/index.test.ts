import { describe, expect, it } from 'vitest';
import { parseJson } from '@/bridge/Json';
import { analyzeGate, analyzePages } from '@/ui/AnalyzeScreen';
import { inspectorRateText } from './InspectorScreen';

describe('inspector module', () => {
  it('sits under vibration on the Analyze list and needs a vehicle', () => {
    const names = analyzePages().map((page) => page.name);
    expect(names[names.indexOf('Inspector') - 1]).toBe('Vibration');
    const gated = (connected: boolean) => analyzePages().filter((page) => analyzeGate(page, connected) !== null).map((page) => page.name);
    expect(gated(false)).toContain('Inspector');
    expect(gated(true)).toEqual([]);
  });

  it('its row reads the total message rate', () => {
    expect(inspectorRateText(parseJson('{"available":true,"messages":[{"rateHz":5.0},{"rateHz":10.4},{"rateHz":0}]}'))).toBe('15 messages/s');
    expect(inspectorRateText(parseJson('{"available":true,"messages":[]}'))).toBeNull();
  });
});
