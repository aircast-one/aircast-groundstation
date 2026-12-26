import { describe, expect, it } from 'vitest';
import { moduleLines, listed, registrySource, webModules } from './modules';

describe('modules', () => {
  it('reads one module a line and skips blank lines', () => {
    expect(moduleLines('traffic\n\n  rangefinder \n')).toEqual(['traffic', 'rangefinder']);
    expect(moduleLines('')).toEqual([]);
  });

  it('finds a named module in this repository and a path outside it', () => {
    expect(listed('/repo', 'traffic')).toEqual({ name: 'traffic', core: '/repo/groundstation/src/modules/traffic', web: '/repo/web/src/modules/traffic', outside: false });
    expect(listed('/repo', '../mine/hello')).toEqual({ name: 'hello', core: '/mine/hello/core', web: '/mine/hello/web', outside: true });
    expect(listed('/repo', '/mine/hello').web).toBe('/mine/hello/web');
  });

  it('imports only the listed modules', () => {
    expect(registrySource(['/repo/web/src/modules/traffic'])).toBe('import { module as module0 } from "/repo/web/src/modules/traffic";\nexport const MODULES = [module0];');
    expect(registrySource([])).toBe('export const MODULES = [];');
  });

  it('leaves out a module the web has no part of and refuses a name nothing has', () => {
    const all = ['routerecorder', 'traffic'].map((name) => listed('/repo', name));
    const exists = (folder: string) => folder !== '/repo/web/src/modules/routerecorder' && !folder.includes('trafic');
    expect(webModules(all, exists).map((it) => it.name)).toEqual(['traffic']);
    expect(() => webModules([listed('/repo', 'trafic')], exists)).toThrow('trafic');
  });
});
