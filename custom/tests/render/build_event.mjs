// Bundles a render test entry (default event_entry.tsx -> /tmp/event-render.cjs): SVG icons become empty components
// (Studio uses svgr). Usage: node build_event.mjs [entry.tsx] [outfile]
import { build } from 'esbuild';
import path from 'path';
import fs from 'fs/promises';
const here = path.dirname(new URL(import.meta.url).pathname);
await build({
  entryPoints: [path.join(here, process.argv[2] ?? 'event_entry.tsx')],
  bundle: true,
  platform: 'node',
  format: 'cjs',
  jsx: 'automatic',
  outfile: process.argv[3] ?? '/tmp/event-render.cjs',
  logLevel: 'error',
  external: ['jsdom', 'react', 'react-dom', 'styled-components', 'i18next', 'react-i18next'],
  alias: { '@src/GlobalStateProvider': path.join(here, 'world_stub.tsx'), '@src/i18n': path.join(here, 'i18n_stub.ts') },
  plugins: [
    { name: 'svg', setup(b) { b.onLoad({ filter: /\.svg$/ }, () => ({ contents: 'export default () => null;', loader: 'js' })); } },
    {
      // dropdown lists are rebuilt from the project's texts, which this test does not load: skip only that rebuild
      name: 'select-options',
      setup(b) {
        b.onLoad({ filter: /hooks[\\/]useSelectOptions\.ts$/ }, async (args) => {
          const source = await fs.readFile(args.path, 'utf8');
          const marker = 'export const addSelectOption = (key: TextSourceKey, state: State) => {';
          if (!source.includes(marker)) throw new Error('addSelectOption changed: update build_event.mjs');
          return { contents: source.replace(marker, `${marker}\n  if ((globalThis as any).__SKIP_SELECT_OPTIONS__) return;`), loader: 'ts' };
        });
      },
    },
  ],
});
