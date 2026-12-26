import { existsSync, readFileSync } from 'node:fs';
import { basename, join, resolve, sep } from 'node:path';
import type { Plugin } from 'vite';

const VIRTUAL = 'virtual:modules';
const RESOLVED = `\0${VIRTUAL}`;

export type Listed = { readonly name: string; readonly core: string; readonly web: string; readonly outside: boolean };

export const moduleLines = (list: string): string[] =>
  list
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line !== '');

export const listed = (repository: string, line: string): Listed =>
  line.includes('/')
    ? { name: basename(line), core: resolve(repository, line, 'core'), web: resolve(repository, line, 'web'), outside: true }
    : { name: line, core: join(repository, 'groundstation/src/modules', line), web: join(repository, 'web/src/modules', line), outside: false };

export const registrySource = (folders: readonly string[]): string =>
  [...folders.map((folder, at) => `import { module as module${at} } from ${JSON.stringify(folder)};`), `export const MODULES = [${folders.map((_, at) => `module${at}`).join(', ')}];`].join('\n');

export const webModules = (all: readonly Listed[], exists: (folder: string) => boolean): Listed[] => {
  const unknown = all.filter((it) => !exists(it.core));
  if (unknown.length > 0) throw new Error(`modules.txt names ${unknown.map((it) => it.name).join(', ')}, but there is no ${unknown.map((it) => it.core).join(', ')}`);
  return all.filter((it) => exists(it.web));
};

export const moduleList = (root: string): string => resolve(root, '..', 'modules.txt');

export const listedModules = (root: string): Listed[] =>
  webModules(
    moduleLines(readFileSync(moduleList(root), 'utf8')).map((line) => listed(resolve(root, '..'), line)),
    existsSync,
  );

const bare = (id: string): boolean => /^[\w@]/.test(id) && !id.startsWith('@/');

export const modules = (root: string): Plugin => {
  const outside = listedModules(root).filter((it) => it.outside);
  return {
    name: 'modules',
    enforce: 'pre',
    resolveId(id, importer, options) {
      if (id === VIRTUAL) return RESOLVED;
      const from = outside.some((it) => importer?.startsWith(it.web + sep));
      return from && bare(id) ? this.resolve(id, join(root, 'src/main.tsx'), { ...options, skipSelf: true }) : undefined;
    },
    transform(code, id) {
      return outside.length > 0 && code.includes('@import "tailwindcss"') ? `${code}\n${outside.map((it) => `@source ${JSON.stringify(it.web)};`).join('\n')}\n` : undefined;
    },
    load(id) {
      if (id !== RESOLVED) return undefined;
      this.addWatchFile(moduleList(root));
      return registrySource(listedModules(root).map((it) => it.web));
    },
  };
};
