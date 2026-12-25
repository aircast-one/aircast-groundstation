import { expect, it } from 'vitest';
import { SettingsGroup, SettingsPageEntry, tabPages } from '@/ui/SettingsScreen';

it('the 3D viewer page follows the plan view page under Control', () => {
  const pages = ['3D Viewer', 'Plan View', 'Fly View'].map((title) => SettingsPageEntry({ title, showsLinks: false, showsVideoSources: false, sectionCount: 1 }));
  expect(tabPages(SettingsGroup.Control, pages).map((it) => it.title)).toEqual(['Fly View', 'Plan View', '3D Viewer']);
});
