import { describe, expect, it } from 'vitest';
import { requestableSheets } from '@/ui/FlyScreenState';
import { makeFact } from '@/bridge/Qgc';
import { pilotWorded } from '@/ui/PilotSettings';
import { SettingsGroup, SettingsPageEntry, pageTitle, tabPages } from '@/ui/SettingsScreen';

const page = (title: string) => SettingsPageEntry({ title, showsLinks: false, showsVideoSources: false, sectionCount: 0 });

describe('traffic module', () => {
  it('puts its server page first among the safety pages under a readable title', () => {
    const pages = ['Remote ID', 'Fly View', 'ADSB Server', 'Video'].map(page);
    expect(tabPages(SettingsGroup.Safety, pages).map((it) => it.title)).toEqual(['Fly View', 'ADSB Server', 'Remote ID']);
    expect(pageTitle('ADSB Server')).toBe('ADS-B server');
  });

  it('words its switch for a pilot', () => {
    const fact = makeFact({ path: 'settings.adsbVehicleManagerSettings.adsbServerConnectEnabled', name: 'adsbServerConnectEnabled', description: '', units: '', valueString: '', value: 0, enumStrings: [], enumIndex: -1, isBool: true, isString: false, readOnly: false });
    expect(pilotWorded(fact).shortLabel).toBe('Show nearby aircraft (ADS-B)');
  });

  it('lets a request open its sheet', () => {
    expect(requestableSheets()).toContain('traffic');
  });
});
