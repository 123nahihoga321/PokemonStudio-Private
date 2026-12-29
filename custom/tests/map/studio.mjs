// Studio's pages in a real Chromium, for custom/tests/map/run.mjs and custom/tests/scenes/run.mjs: bundles a page with pictures of a
// small project, serves it and starts the browser. CHROMIUM = path of the browser, PLAYWRIGHT = a file next to a playwright's node_modules.
import { build } from 'esbuild';
import { createRequire } from 'module';
import fs from 'fs/promises';
import http from 'http';
import os from 'os';
import path from 'path';
import zlib from 'zlib';
const { chromium } = createRequire(process.env.PLAYWRIGHT ?? import.meta.url)('playwright');
const here = path.dirname(new URL(import.meta.url).pathname);

// ---- pictures: ground with walls on top, character sheets of 4 x 4 frames ------------------------------------------------------
const crcTable = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc = (bytes) => { let c = 0xffffffff; for (const b of bytes) c = crcTable[(c ^ b) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const chunk = (type, data) => { const body = Buffer.concat([Buffer.from(type), data]); const size = Buffer.alloc(4); size.writeUInt32BE(data.length); const sum = Buffer.alloc(4); sum.writeUInt32BE(crc(body)); return Buffer.concat([size, body, sum]); };
const png = (width, height, color) => {
  const rows = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) { const at = y * (width * 4 + 1) + 1 + x * 4; const c = color(x, y); rows[at] = c[0]; rows[at + 1] = c[1]; rows[at + 2] = c[2]; rows[at + 3] = c[3] ?? 255; }
  const head = Buffer.alloc(13); head.writeUInt32BE(width, 0); head.writeUInt32BE(height, 4); head[8] = 8; head[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', zlib.deflateSync(rows, { level: 1 })), chunk('IEND', Buffer.alloc(0))]);
};
const ground = (a, b) => (x, y) => (y < 64 ? [90, 84, 100] : ((x >> 5) + (y >> 5)) % 2 ? a : b);
const person = (shirt) => (x, y) => { const fx = x % 32, fy = y % 48, row = Math.floor(y / 48); if (fy < 8 || fx < 8 || fx > 23) return [0, 0, 0, 0]; if (fy < 22) { const face = { 0: fx > 10 && fx < 21 && fy > 13, 1: fx < 14 && fy > 13, 2: fx > 17 && fy > 13, 3: false }[row]; return face ? [240, 200, 160] : [90, 50, 30]; } return fy < 38 ? shirt : [40, 40, 70]; };
const images = {
  'Data/Tiled/Overviews/harbour.png': png(1280, 960, ground([96, 160, 90], [104, 170, 96])), 'Data/Tiled/Overviews/inn.png': png(480, 384, ground([150, 110, 70], [160, 120, 78])),
  'graphics/characters/npc_a': png(128, 192, person([60, 90, 200])), 'graphics/characters/npc_b': png(128, 192, person([190, 80, 60])), 'graphics/characters/npc_c': png(128, 192, person([90, 160, 90])),
};

/** @param store the global state: the tests' own, or one that hands out changes like Studio's (tracked_stub.tsx) */
export const openStudio = async ({ entry = path.join(here, 'map_entry.tsx'), store = path.join(here, '../render/world_stub.tsx') } = {}) => {
const out = await fs.mkdtemp(path.join(os.tmpdir(), 'verdia-map-'));
await build({
  entryPoints: [entry], bundle: true, platform: 'browser', format: 'iife', jsx: 'automatic', outfile: path.join(out, 'map.js'), logLevel: 'error',
  define: { 'process.env.NODE_ENV': '"production"', 'import.meta.env': '{}', global: 'window' },
  loader: { '.png': 'dataurl', '.ttf': 'dataurl', '.woff': 'dataurl', '.woff2': 'dataurl', '.otf': 'dataurl' },
  alias: { '@src/GlobalStateProvider': store, '@src/i18n': path.join(here, '../render/i18n_stub.ts') },
  plugins: [
    { name: 'svg', setup(b) { b.onLoad({ filter: /\.svg$/ }, () => ({ contents: 'export default () => null;', loader: 'js' })); } },
    // project:// only exists in Electron
    { name: 'images', setup(b) { b.onLoad({ filter: /ResourceImage\.tsx$/ }, async (args) => ({ contents: (await fs.readFile(args.path, 'utf8')).replace("'project://--/'", 'window.location.origin + "/project/"'), loader: 'tsx' })); } },
    { name: 'select-options', setup(b) { b.onLoad({ filter: /hooks[\\/]useSelectOptions\.ts$/ }, async (args) => {
      const marker = 'export const addSelectOption = (key: TextSourceKey, state: State) => {';
      return { contents: (await fs.readFile(args.path, 'utf8')).replace(marker, `${marker}\n  if ((globalThis as any).__SKIP_SELECT_OPTIONS__) return;`), loader: 'ts' };
    }); } },
  ],
});
const api = `window.__SKIP_SELECT_OPTIONS__ = true; window.api = { isDev: false, platform: 'win32', shortcut: { on: () => {}, removeListener: () => {} }, log: { error: () => {}, info: () => {} },
  fileExists: ({ filePath }, done) => (setTimeout(() => done({ result: !/map014|Overviews\\/\\.png/.test(filePath) })), () => {}),
  // Data/checkpoints as src/backendTasks/checkpoints.ts keeps it, in memory; what the game would be started with is in window.started
  files: {}, saves: [], order: [],
  checkpoints: (input, done) => { const a = window.api; a.order.push(input.action); if (input.action === 'write') a.files[input.name] = input.content; if (input.action === 'delete') { delete a.files[input.name]; if (input.save) a.saves = a.saves.filter((s) => s !== input.save); } if (input.action === 'start') (window.started ??= []).push(JSON.parse(input.content)); const answer = { files: Object.values(a.files), saves: [...a.saves] }; setTimeout(() => done(answer)); return () => {}; },
  ...Object.fromEntries(['saveProjectData', 'saveProjectConfigs', 'saveProjectTexts', 'saveTextInfos', 'saveMapInfo', 'saveRMXPMapInfo', 'saveEventTree', 'saveWorldStateIds', 'projectStudioFile'].map((name) => [name, (_, done) => { window.api.order.push(name); setTimeout(() => done({})); return () => {}; }])), md5: (text) => text,
  readSoundLengths: ({ names }, done) => (setTimeout(() => done({ seconds: Object.fromEntries(names.filter((name) => /fanfare|knock/.test(name)).map((name) => [name, /knock/.test(name) ? 0.5 : 2])) })), () => {}),
  getFilePathsFromFolder: ({ folderPath }, done) => (setTimeout(() => done({ filePaths: /audio.se$/.test(folderPath) ? ['knock.ogg', 'door_slam.wav'] : /audio.me$/.test(folderPath) ? ['fanfare.ogg'] : /bgm$/.test(folderPath) ? ['sad_town.mid'] : /graphics.characters$/.test(folderPath) ? ['npc_a.png', 'npc_b.png'] : [] })), () => {}),
  worldStateImportSources: (_, done) => (setTimeout(() => done({ switches: [], variables: [] })), () => {}),
  readRMXPEvents: ({ mapId }, done) => (setTimeout(() => done({ rmxpEvents: mapId === 12 ? [{ id: 4, name: 'EV004', x: 3, y: 25, pages: [{ graphic: { characterName: '', direction: 2 } }] }] : [] })), () => {}),
};`;
await fs.writeFile(path.join(out, 'index.html'), '<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="map.css"><style>html,body,#root{height:100%;margin:0}#root{display:flex;height:100vh}</style><div id="root"></div><div id="dialogs"></div><script>' + api + '</script><script src="map.js"></script>');
const server = http.createServer(async (req, res) => {
  const url = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (url.startsWith('/project/')) {
    const name = url.slice(9);
    images['Data/Tiled/Overviews/big.png'] ??= name.endsWith('big.png') ? png(6400, 6400, ground([96, 160, 90], [104, 170, 96])) : undefined;
    const image = images[name];
    res.statusCode = image ? 200 : 404;
    return res.end(image);
  }
  const file = path.join(out, path.basename(url) || 'index.html');
  try { const body = await fs.readFile(file); res.setHeader('content-type', { '.js': 'text/javascript', '.css': 'text/css' }[path.extname(file)] ?? 'text/html'); res.end(body); } catch { res.statusCode = 404; res.end(); }
}).listen(0, '127.0.0.1');
await new Promise((done) => server.once('listening', done));
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined, args: ['--no-sandbox'] });
return { browser, url: `http://127.0.0.1:${server.address().port}/`, close: async () => { await browser.close(); server.close(); } };
};
