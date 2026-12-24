import { describe, expect, it } from 'vitest';
import { cameraAnchor, entryLink, formParts, isEntry, missingField, opensOnAlerts, parseCameraExtensions, parseExtensionPage, uploads } from '@/ui/DeviceExtensionPage';
import { DeviceLevel } from '@/ui/DeviceLevel';

const page = (...blocks: readonly unknown[]) =>
  parseExtensionPage({ id: 'kite', name: 'Kite', installed: true, running: true, settings: '/extensions/kite/settings', page: { status: { text: 'on air', tone: 'ok' }, sections: [{ title: 'Link', blocks }] } })?.page?.sections[0]?.blocks ?? [];

describe('DeviceExtensionPageTest', () => {
  it('reads a page and says why there is none', () => {
    const view = parseExtensionPage({ id: 'kite', name: 'Kite', installed: true, running: false, settings: '/extensions/kite/settings' });
    expect(view).toMatchObject({ id: 'kite', installed: true, running: false, page: null });
    expect(parseExtensionPage(null)).toBeNull();
    expect(page({ type: 'alert', text: 'Too hot', tone: 'problem' })).toEqual([{ type: 'alert', notice: { level: DeviceLevel.Blocked, text: 'Too hot' } }]);
  });

  it('leaves out a block it does not know, and a form that cannot be sent', () => {
    expect(page({ type: 'hologram' }, { type: 'form', form: { label: 'Go', method: 'BREW', path: '/x' } }, { type: 'text', text: 'hi' })).toEqual([{ type: 'text', text: 'hi' }]);
  });

  it('reads the last value of a chart, and leaves out a chart with nothing to draw', () => {
    expect(page({ type: 'chart', title: 'Signal', chart: { values: [80, 41.4], max: 100, unit: 'percent' }, badge: { text: 'weak', tone: 'attention' } })).toEqual([
      { type: 'chart', chart: { label: 'Signal', values: [80, 41.4], max: 100, value: '41% · weak', level: DeviceLevel.Warn } },
    ]);
    expect(page({ type: 'chart', title: 'Signal', chart: { values: [80], max: 100 } })).toEqual([]);
  });

  it('counts moments across the parts of a timeline, the way chart markers do', () => {
    const [block] = page({ type: 'timeline', timeline: [{ title: 'Before', moments: [{ at: '14:00', text: 'a', minor: true }, { at: '14:01', text: 'b', minor: true }] }, { title: 'After', moments: [{ at: '14:02', text: 'c', tone: 'problem' }] }] });
    const parts = block?.type === 'timeline' ? block.parts : [];
    expect(parts.flatMap((part) => part.moments.map((moment) => moment.index))).toEqual([0, 1, 2]);
    expect(opensOnAlerts(parts)).toBe(true);
    expect(opensOnAlerts(parts.slice(0, 1))).toBe(false);
  });

  it('a keyed folded block is an entry someone can link to', () => {
    const [entry, plain] = page({ type: 'folded', key: '20261029', title: 'Thu' }, { type: 'folded', title: 'More' });
    expect(entry !== undefined && isEntry(entry)).toBe(true);
    expect(plain !== undefined && isEntry(plain)).toBe(false);
    expect(entryLink('http://falcon.local/fly/', '/extensions/kite', '20261029')).toBe('http://falcon.local/fly/#device=%2Fextensions%2Fkite%23entry-20261029');
  });

  it('sends what a form asks for: fixed values, typed fields, and a checkbox only when it is on', () => {
    const [block] = page({
      type: 'form',
      form: {
        label: 'Save',
        method: 'PUT',
        path: '/api/v1/extensions/kite/settings',
        values: { camera: 'cam2' },
        fields: [
          { name: 'channel', label: 'Channel', type: 'number', value: '165', required: true },
          { name: 'boost', label: 'Boost', type: 'checkbox' },
          { name: 'key', label: 'Key', type: 'file', required: true },
        ],
      },
    });
    if (block?.type !== 'form') throw new Error('the form is missing');
    expect(formParts(block.form, { channel: '40', boost: '' })).toEqual({ camera: 'cam2', channel: '40' });
    expect(formParts(block.form, { channel: '40', boost: '1' })).toEqual({ camera: 'cam2', channel: '40', boost: '1' });
    expect(missingField(block.form, { channel: ' ' }, {})?.name).toBe('channel');
    expect(missingField(block.form, { channel: '40' }, {})?.name).toBe('key');
    expect(missingField(block.form, { channel: '40' }, { key: new File(['k'], 'k') })).toBeUndefined();
    expect(uploads(block.form)).toBe(true);
  });

  it('reads the rows extensions add to a camera', () => {
    const rows = parseCameraExtensions({ extensions: [{ id: 'kite', name: 'Kite', href: '/extensions/kite/settings', running: true, blocks: [{ type: 'folded', key: 'send', title: 'Send' }, { type: 'text', text: 'loose' }] }] });
    expect(rows[0]?.blocks.map((block) => block.title)).toEqual(['Send']);
    expect(cameraAnchor('kite', 'send')).toBe('cam-ext-kite-send');
    expect(cameraAnchor('kite', '')).toBe('cam-ext-kite');
    expect(parseCameraExtensions(null)).toEqual([]);
  });
});
