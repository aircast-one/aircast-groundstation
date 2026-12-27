import { expect, it } from 'vitest';
import { analyzeGate, analyzePages } from '@/ui/AnalyzeScreen';

it('geotagging sits under the flight logs and works with no vehicle', () => {
  const names = analyzePages().map((page) => page.name);
  expect(names[names.indexOf('GeoTag') - 1]).toBe('LogDownload');
  expect(analyzePages().filter((page) => analyzeGate(page, false) === null).map((page) => page.name)).toContain('GeoTag');
});
