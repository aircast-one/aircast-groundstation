/// <reference types="vitest/config" />
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath, URL } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { modules, listedModules } from './scripts/modules';
import { FULL_ICON_FONT, ICON_FONT_SUBSET, iconFont } from './scripts/iconFont';

const device = process.env.QGC_WEB_DEVICE?.replace(/^.*@/, '');
const aircastd = device && `http://${device}`;
const root = fileURLToPath(new URL('.', import.meta.url));
const core = join(root, 'src/core/pkg/groundstation_bg.wasm');
const installed = listedModules(root);
const outside = installed.filter((it) => it.outside).map((it) => it.web);
const leftOut = readdirSync(join(root, 'src/modules'), { withFileTypes: true })
  .filter((entry) => entry.isDirectory() && !installed.some((it) => !it.outside && it.name === entry.name))
  .map((entry) => entry.name);
const commit = (): string => {
  try {
    return execFileSync('git', ['rev-parse', '--short=10', 'HEAD'], { cwd: root, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
  } catch {
    return process.env.GITHUB_SHA?.slice(0, 10) ?? 'unknown';
  }
};

export default defineConfig(({ command }) => ({
  plugins: [modules(root), react(), tailwindcss(), iconFont(root)],
  base: './',
  define: { 'import.meta.env.CORE_BYTES': existsSync(core) ? statSync(core).size : 0, __DESKTOP__: JSON.stringify(Boolean(process.env.TAURI_ENV_PLATFORM)), __BUILD_SHA__: JSON.stringify(commit()) },
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
      '@icon-font': join(root, dirname(command === 'build' ? ICON_FONT_SUBSET : FULL_ICON_FONT)),
    },
  },
  worker: { format: 'es' },
  server: {
    port: aircastd ? 8801 : 8800,
    strictPort: true,
    fs: { allow: [fileURLToPath(new URL('..', import.meta.url)), ...outside] },
    proxy: aircastd
      ? {
          '^/(device\\.json|mavlink|socket|files|proxy|settings)\\b': {
            target: aircastd,
            ws: true,
            changeOrigin: true,
            rewrite: (path) => `/fly${path}`,
            configure: (proxy) => proxy.on('proxyReqWs', (request) => request.setHeader('origin', aircastd)),
          },
          '^/api/': { target: aircastd, changeOrigin: true },
        }
      : undefined,
  },
  preview: { port: 8800, strictPort: true },
  build: { target: 'es2023' },
  test: { environment: 'node', include: ['src/**/*.test.{ts,tsx}', 'scripts/**/*.test.ts', ...outside.map((folder) => `${relative(root, folder)}/**/*.test.{ts,tsx}`)], exclude: leftOut.map((name) => `src/modules/${name}/**`) },
}));
