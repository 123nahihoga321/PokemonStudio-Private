// The map view (Habitat H2.1) with mouse and keyboard in a real Chromium: the owner's playtest steps, then what Studio saved is
// written to <export>-map for the game (custom/tests/world/world_places_test.rb plays it).
// One-time: npm i --no-save esbuild playwright    Run: node custom/tests/map/run.mjs [screenshot folder]
// CHROMIUM = path of the browser; VERDIA_EXPORT = export folder (default /tmp/verdia-studio-export)
import { build } from 'esbuild';
import { createRequire } from 'module';
import fs from 'fs/promises';
import http from 'http';
import os from 'os';
import path from 'path';
import zlib from 'zlib';
const { chromium } = createRequire(process.env.PLAYWRIGHT ?? import.meta.url)('playwright');
const here = path.dirname(new URL(import.meta.url).pathname);
const out = await fs.mkdtemp(path.join(os.tmpdir(), 'verdia-map-'));
const shots = process.argv[2];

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

await build({
  entryPoints: [path.join(here, 'map_entry.tsx')], bundle: true, platform: 'browser', format: 'iife', jsx: 'automatic', outfile: path.join(out, 'map.js'), logLevel: 'error',
  define: { 'process.env.NODE_ENV': '"production"', 'import.meta.env': '{}', global: 'window' },
  loader: { '.png': 'dataurl', '.ttf': 'dataurl', '.woff': 'dataurl', '.woff2': 'dataurl', '.otf': 'dataurl' },
  alias: { '@src/GlobalStateProvider': path.join(here, '../render/world_stub.tsx'), '@src/i18n': path.join(here, '../render/i18n_stub.ts') },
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

let failed = 0;
const expect = (label, ok) => { if (!ok) failed++; console.log(ok ? 'PASS' : 'FAIL', label); };
let page;
const open = async (query = '') => {
  await page?.close();
  page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  page.on('pageerror', (e) => { failed++; console.log('FAIL page error:', e.message, e.stack?.split('\n').slice(1, 4).join(' | ')); });
  page.on('console', (m) => { if (m.type() === 'error' && !/404/.test(m.text())) { failed++; console.log('FAIL console:', m.text().slice(0, 300)); } });
  await page.goto(`http://127.0.0.1:${server.address().port}/?${query}`);
  await page.waitForSelector('.react-flow__node');
  await settle(700);
};
/** Longer than the time in which two changes count as one undo step */
const settle = (ms = 320) => page.waitForTimeout(ms);
const data = () => page.evaluate(() => { const s = window.getTestState(); return { ...s.projectData, text: s.projectText, saving: [...s.savingData.map], selected: s.selectedDataIdentifier }; });
const file = async (map = 'map012') => (await data()).eventPlacements[map];
const shot = async (name) => shots && page.screenshot({ path: path.join(shots, `${name}.png`) });
/** Middle of a tile of the open map, in the window */
const tile = (x, y) => page.evaluate(([tx, ty]) => {
  const box = document.querySelector('.react-flow__node-picture[data-id="ground"]').getBoundingClientRect();
  const s = window.getTestState(); const size = s.projectData.maps[s.selectedDataIdentifier.map].tileMetadata;
  return { x: box.left + ((tx + 0.5) * box.width) / size.width, y: box.top + ((ty + 0.5) * box.height) / size.height };
}, [x, y]);
const clickTile = async (x, y, options) => { const p = await tile(x, y); await page.mouse.click(p.x, p.y, options); await settle(80); };
const dragTile = async (from, to) => { const a = await tile(...from), b = await tile(...to); await page.mouse.move(a.x, a.y); await page.mouse.down(); await page.mouse.move(a.x + 5, a.y + 5, { steps: 3 }); await page.mouse.move(b.x, b.y, { steps: 10 }); await page.mouse.up(); await settle(); };
const press = async (key) => { await page.keyboard.press(key); await settle(); };
const dialog = () => page.getByRole('dialog', { name: 'What goes here?' });
const pick = async (label) => { await dialog().locator('button.row', { hasText: label }).first().click(); await settle(); };
const card = () => page.locator('[data-card]');
const thing = (id) => page.locator(`[data-thing="${id}"]`).first();
const isHere = (id) => thing(id).getAttribute('data-here').then((value) => value === 'true');

try {
  // ---- 1. open -----------------------------------------------------------------------------------------------------------------
  await open();
  expect('the map opens with its name, picture and everyone on it', (await page.locator('h3').first().textContent()) === 'Verdale Harbour' && (await page.locator('.react-flow__node-thing').count()) === 3);
  expect('the page fits the window under the Windows title bar', await page.evaluate(() => { const b = document.querySelector('.react-flow').getBoundingClientRect(); return b.bottom <= innerHeight && b.bottom > innerHeight - 60 && b.right <= innerWidth - 379; }));
  expect('its picture is drawn', await page.evaluate(() => { const c = document.querySelector('[data-id="ground"] canvas'); return c.width === 1280 && c.getContext('2d').getImageData(200, 500, 1, 1).data[1] > 100; }));
  expect('older events are there in grey and can be hidden', (await thing('r:4').count()) === 1);
  await page.getByText('older (1)').click(); await settle(80);
  expect('... hidden', (await thing('r:4').count()) === 0);
  await page.getByText('older (1)').click(); await settle(80);
  const hoverText = async (x, y) => { const p = await tile(x, y); await page.mouse.move(p.x, p.y); await settle(60); return page.evaluate(() => [...document.querySelectorAll('div.muted')].map((d) => d.textContent).find((t) => /^x \d+, y/.test(t))); };
  expect('hovering tells the tile and whether it is a wall', (await hoverText(10, 1)) === 'x 10, y 1 · wall' && (await hoverText(10, 12)) === 'x 10, y 12 · walkable');
  await shot('1-open');

  // ---- 2. two villagers, one with a line of his own ---------------------------------------------------------------------------------
  await clickTile(10, 12);
  await pick('Person'); await shot('2-person');
  await pick('Old villager');
  await clickTile(12, 12); await pick('Person'); await pick('Old villager');
  let f = await file();
  expect('two clicks put a villager on the tile, with no event file', f.placements.length === 4 && f.placements[2].who === '@old_villager' && f.placements[2].event === '' && f.placements[2].x === 10 && f.placements[2].y === 12 && f.placements[3].uid === 4 && f.nextUid === 5);
  expect('his card is open and he looks like his type', (await card().getAttribute('data-card')) === 'p:map012:4' && (await thing('p:map012:4').locator('.sprite').getAttribute('data-sprite')) === 'npc_b');
  await card().getByRole('button', { name: 'Add a line: Only this one says' }).click(); await settle();
  await card().locator('[data-lines="map012#4"] textarea').first().fill('Mind the third plank.');
  await card().locator('[data-lines="map012#4"] textarea').first().blur(); await settle();
  f = await file();
  let d = await data();
  expect('a line of his own: words in the map\'s file', f.placements[3].lines.length === 1 && f.csvFileId === 740012 && d.text[740012][f.placements[3].lines[0].text + 1][0] === 'Mind the third plank.');
  const said = async () => { await card().getByRole('button', { name: /Talk to/ }).click(); await settle(60); return (await card().getByLabel('They said').textContent()).trim(); };
  const talks = [await said(), await said(), await said(), await said()];
  expect('talking: his own words, then the shared ones, then a new round', talks[0] === 'Mind the third plank.' && talks.slice(1, 3).sort().join() === 'My knees hurt.,Nice weather.' && talks[3] === 'Mind the third plank.');
  await shot('3-own-line');

  // ---- 3. a named character: one person, several places --------------------------------------------------------------------------------
  await clickTile(20, 20); await pick('Person'); await pick('Tomas');
  d = await data();
  expect('Tomas stands here: the place is in his own file', d.characters.tomas.places.length === 1 && d.characters.tomas.places[0].map === 12 && d.characters.tomas.places[0].x === 20 && (await file()).placements.length === 4);
  const openMap = (symbol) => page.evaluate((map) => { const s = window.getTestState(); window.setTestState({ ...s, selectedDataIdentifier: { ...s.selectedDataIdentifier, map } }); }, symbol);
  await openMap('map013'); await settle(600);
  await clickTile(4, 6);
  await dialog().getByLabel('Search what to place').fill('tom'); await settle(60);
  await page.keyboard.press('Enter'); await settle(80);
  expect('placing him again asks what is meant', /is one person/.test(await dialog().textContent()));
  await shot('4-also-here');
  await pick('Also here, when');
  await card().getByLabel('Add condition').selectOption('period'); await settle();
  d = await data();
  expect('"Also here, when…": a second place, first in his list, at night', d.characters.tomas.places.length === 2 && d.characters.tomas.places[0].map === 13 && JSON.stringify(d.characters.tomas.places[0].when) === '{"all":[{"kind":"period","periods":["night"]}]}');

  // ---- 4. as if ---------------------------------------------------------------------------------------------------------------------------
  const inn = 'c:tomas:p2', harbour = 'c:tomas:p1';
  expect('by day he is not at the inn', !(await isHere(inn)));
  await page.getByRole('button', { name: /^As if/ }).click(); await page.getByLabel('time of day', { exact: true }).selectOption('night'); await settle(80);
  expect('as if night: he is', await isHere(inn));
  await page.keyboard.press('Escape'); await openMap('map012'); await settle(600);
  await page.getByRole('button', { name: /^As if/ }).click(); await page.getByLabel('time of day', { exact: true }).selectOption('night'); await settle(80);
  expect('as if night at the harbour: an outline', !(await isHere(harbour)));
  await shot('5-as-if');
  await page.getByRole('button', { name: 'Back to a new game' }).click(); await settle(80);
  expect('back to a new game: he is here again', await isHere(harbour));

  // ---- 5. move, copy to another map, delete, undo ----------------------------------------------------------------------------------------------
  await dragTile([12, 12], [15, 14]);
  f = await file();
  expect('dragging moves by whole tiles', f.placements[3].x === 15 && f.placements[3].y === 14);
  await press('ArrowRight');
  expect('arrow keys move what is picked', (await file()).placements[3].x === 16);
  await page.keyboard.press('Control+C'); await openMap('map013'); await settle(600);
  const target = await tile(8, 8); await page.mouse.move(target.x, target.y); await settle(60); await press('Control+V');
  let innFile = await file('map013'); d = await data();
  expect('copied to another map with words of its own', innFile.placements.length === 1 && innFile.placements[0].x === 8 && innFile.placements[0].y === 8 && innFile.placements[0].lines.length === 1 && d.text[740013][innFile.placements[0].lines[0].text + 1][0] === 'Mind the third plank.');
  await press('Delete');
  expect('Delete removes it', (await file('map013')).placements.length === 0);
  await press('Control+Z');
  expect('Ctrl+Z brings it back', (await file('map013')).placements.length === 1);
  await press('Control+Z');
  innFile = await file('map013');
  expect('... and again: not pasted; its number is not used again', innFile.placements.length === 0 && innFile.nextUid === 2);
  await openMap('map012'); await settle(600);
  await press('Control+Z'); await press('Control+Z');
  expect('undo reaches the other map too', (await file()).placements[3].x === 12 && (await file()).placements[3].y === 12);
  await press('Control+Y'); await press('Control+Shift+Z');
  expect('redo', (await file()).placements[3].x === 16);
  const a = await tile(8, 10), b = await tile(18, 16);
  await page.keyboard.down('Shift'); await page.mouse.move(a.x, a.y); await page.mouse.down(); await page.mouse.move(b.x, b.y, { steps: 8 }); await page.mouse.up(); await page.keyboard.up('Shift'); await settle();
  expect('a box picks several', /2 things/.test(await page.locator('body').textContent()));
  await press('ArrowDown');
  f = await file();
  expect('... and they move together', f.placements[2].y === 13 && f.placements[3].y === 15);
  await press('Control+Z');

  // ---- 6. area, memory, sign, spot ----------------------------------------------------------------------------------------------------------------
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: '▦ Area' }).click(); await settle(80);
  await dragTile([22, 18], [27, 21]);
  f = await file();
  expect('an area is drawn by dragging', f.areas.length === 1 && JSON.stringify(f.areas[0].rects) === '[{"x":22,"y":18,"w":6,"h":4}]' && f.areas[0].key === 'a1');
  await card().getByLabel('Name', { exact: true }).fill('pier'); await page.keyboard.press('Enter'); await settle();
  await clickTile(20, 20);
  expect('clicking Tomas opens his card', (await card().getAttribute('data-card')) === harbour);
  await card().getByRole('button', { name: 'Add a line: Tomas says' }).click(); await settle();
  await card().locator('[data-line="2"] textarea').first().fill('So you saw the pier!'); await card().locator('[data-line="2"] textarea').first().blur(); await settle();
  await card().locator('[data-line="2"]').getByLabel('When', { exact: true }).click(); await settle();
  await card().locator('[data-line="2"]').getByLabel('Add condition').selectOption('happened'); await settle();
  await card().locator('[data-line="2"]').getByLabel('What happened').selectOption('place.entered'); await settle();
  await card().locator('[data-line="2"]').getByLabel('Who or what').selectOption({ label: 'pier (Verdale Harbour)' }); await settle();
  d = await data();
  expect('Memory: visited the pier', JSON.stringify(d.characters.tomas.lines[1].when).includes('"signal":"place.entered","subject":"map012.a1"'));
  await shot('6-pier');
  await clickTile(6, 1); await pick('Sign');
  await card().locator('textarea').first().fill('Verdale Harbour\n\nMind the gulls.'); await card().locator('textarea').first().blur(); await settle();
  f = await file(); d = await data();
  const sign = f.placements.find((p) => p.behaviours.length);
  expect('a sign with its words, and no name', sign && sign.x === 6 && sign.y === 1 && sign.who === '' && d.text[740012][sign.lines[0].text + 1][0].startsWith('Verdale Harbour'));
  await clickTile(24, 25); await pick('Spot'); await card().getByLabel('Name', { exact: true }).fill('bench'); await page.keyboard.press('Enter'); await settle();
  await clickTile(20, 20); await card().getByLabel('Spot', { exact: true }).selectOption({ label: 'bench' }); await settle();
  await clickTile(24, 25);
  // Tomas and the spot share the tile: pick the spot in the list and move it
  await page.getByRole('button', { name: '‹ Everything on this map' }).click(); await page.locator('[data-row="s:map012:s2"]').click(); await settle(400);
  await press('ArrowRight');
  d = await data();
  const box = async (id) => (await thing(id).boundingBox()).x;
  expect('moving a spot moves who stands on it', d.eventPlacements.map012.spots[0].x === 25 && d.characters.tomas.places[1].spot === 's2' && Math.abs((await box(harbour)) - (await box('s:map012:s2'))) < 2);

  // ---- here when, problems, events ------------------------------------------------------------------------------------------------------------------
  await clickTile(10, 12); // the first villager
  await card().getByLabel('Here when', { exact: true }).last().click(); await settle();
  await card().getByLabel('Add condition').last().selectOption('state'); await settle();
  expect('"Here when" a flag: in a new game he is an outline', !(await isHere('p:map012:3')) && JSON.stringify((await file()).placements[2].here).includes('"uid":1'));
  await card().getByLabel('Movement').selectOption('wander'); await settle();
  await card().getByRole('button', { name: 'Face left' }).click(); await settle();
  f = await file();
  expect('he wanders and faces left', f.placements[2].movement.moveType === 1 && f.placements[2].direction === 4);
  await clickTile(30, 20);
  await page.getByRole('button', { name: 'Make this a simple person' }).click(); await settle(80); await page.getByRole('alertdialog').getByRole('button', { name: 'Make simple' }).click(); await settle();
  d = await data();
  expect('an event that only was someone with lines becomes a simple person; its file goes', d.eventPlacements.map012.placements[0].event === '' && d.eventPlacements.map012.placements[0].who === '@old_villager' && !d.events.villager_npc && d.saving.some(([k, v]) => k === 'events/villager_npc' && v === 'DELETE'));
  await page.keyboard.press('Escape'); await press('Control+Z');
  d = await data();
  expect('Ctrl+Z brings the event back', !!d.events.villager_npc && d.eventPlacements.map012.placements[0].event === 'villager_npc' && d.saving.some(([k, v]) => k === 'events/villager_npc' && v === 'UPDATE'));
  await press('Control+Y');
  await clickTile(15, 20); await pick('Person');
  await dialog().getByLabel('Search what to place').fill('Sailor Jim'); await settle(60); await pick('New background person');
  d = await data();
  expect('someone new without leaving the map', !!d.characterTypes.sailor_jim && d.text[d.characterTypes.sailor_jim.csvFileId][1][0] === 'Sailor Jim' && d.eventPlacements.map012.placements.slice(-1)[0].who === '@sailor_jim');
  await page.getByRole('button', { name: 'Problems' }).click(); await settle(80);
  expect('problems of the map in a list', /has no sprite|nothing to say/.test(await page.locator('body').textContent()));
  await shot('7-problems');

  // ---- the full editor --------------------------------------------------------------------------------------------------------------------------------
  await clickTile(16, 14); await card().getByRole('button', { name: 'Open full editor' }).click(); await settle();
  d = await data();
  const villager = d.eventPlacements.map012.placements.find((p) => p.uid === 4);
  expect('"Open full editor" gives him an event graph; he keeps his words', !!villager.event && d.events[villager.event].characterType === 'old_villager' && villager.lines.length === 1 && (await page.locator('[data-page]').textContent()) === `event ${villager.event}`);

  // ---- export for the game ------------------------------------------------------------------------------------------------------------------------------
  const folder = `${process.env.VERDIA_EXPORT ?? '/tmp/verdia-studio-export'}-map`;
  await fs.rm(folder, { recursive: true, force: true });
  const put = async (name, entities) => { await fs.mkdir(`${folder}/Data/Studio/${name}`, { recursive: true }); for (const [id, entity] of Object.entries(entities)) await fs.writeFile(`${folder}/Data/Studio/${name}/${id}.json`, JSON.stringify(entity, null, 2)); };
  for (const name of ['eventPlacements', 'characters', 'characterTypes', 'events', 'worldStates']) await put(name, d[name]);
  await fs.writeFile(`${folder}/texts.json`, JSON.stringify(Object.fromEntries(Object.entries(d.text).map(([id, rows]) => [id, rows.slice(1).map((row) => row[0])]))));

  // ---- H2.2: doors, items and jobs --------------------------------------------------------------------------------------------------------------------------
  await open('page=jobs');
  const picker = () => page.getByRole('dialog', { name: 'Where does it lead?' });
  /** Middle of a tile on the picture of the door picker */
  const targetTile = async (x, y, width) => { const box = await page.locator('[data-target-map]').boundingBox(); const side = box.width / width; await page.mouse.click(box.x + (x + 0.5) * side, box.y + (y + 0.5) * side); await settle(); };
  const place = async (symbol, uid) => (await file(symbol)).placements.find((p) => p.uid === uid);
  const words = async (label, text) => { const field = card().getByLabel(label, { exact: true }); await field.fill(text); await field.blur(); await settle(); };
  const textOf = async (id) => (await data()).text[740012][id + 1][0];

  await clickTile(8, 1); await pick('Door');
  expect('a door: its place on the wall, and the question where it leads', (await picker().count()) === 1 && (await place('map012', 3)).direction === 2);
  await picker().getByLabel('Search a map').fill('inn'); await page.keyboard.press('Enter'); await settle(500);
  await shot('10-door');
  await targetTile(7, 11, 15);
  let door = (await place('map012', 3)).behaviours[0], inside = await place('map013', 1);
  expect('one click makes the door on the other side, facing into the room, and both lead to each other', (await picker().count()) === 0 && door.to.map === 13 && door.to.door === 1 && inside.x === 7 && inside.y === 11 && inside.direction === 8 && inside.behaviours[0].to.map === 12 && inside.behaviours[0].to.door === 3);
  expect('the card says where it leads', /Anchor Inn/.test(await card().textContent()) && /walks into it/.test(await card().textContent()) && !/⚠/.test(await card().textContent()));
  await card().getByRole('button', { name: 'Go there →' }).click(); await settle(600);
  expect('"Go there" opens the inn with its door picked', (await data()).selected.map === 'map013' && (await card().getAttribute('data-card')) === 'p:map013:1' && /stepping on it/.test(await card().textContent()));
  await press('ArrowLeft');
  expect('moving that door keeps the pair', (await place('map013', 1)).x === 6 && (await place('map012', 3)).behaviours[0].to.door === 1);
  await card().getByRole('button', { name: 'Go there →' }).click(); await settle(600);
  await card().getByRole('button', { name: 'Open when' }).click(); await settle();
  await card().getByLabel('Add condition').selectOption('state'); await settle();
  await words('Words when it is locked', 'It is locked.');
  door = (await place('map012', 3)).behaviours[0];
  expect('locked until…, with words', JSON.stringify(door.when).includes('"uid":1') && (await textOf(door.locked)) === 'It is locked.');
  await clickTile(20, 1); await pick('Door'); await picker().locator('[data-map="map012"]').click(); await settle(400);
  await picker().getByLabel('make the way back too').uncheck(); await targetTile(35, 1, 40);
  expect('a door into a wall is a problem', /arrive in a wall/.test(await card().textContent()));
  await card().getByRole('button', { name: 'Lead somewhere else…' }).click(); await settle(300); await picker().locator('[data-map="map012"]').click(); await targetTile(35, 5, 40);
  expect('... to elsewhere on the same map, one way', (await place('map012', 4)).behaviours[0].to.y === 5 && (await place('map012', 4)).behaviours[0].to.door === 0 && !/⚠/.test(await card().textContent()));

  await clickTile(5, 10); await dialog().getByLabel('Search what to place').fill('pot'); await settle(60);
  await dialog().locator('button.row', { hasText: /^🎒Potion/ }).click(); await settle();
  let item = await place('map012', 5);
  expect('typing finds items: two clicks', item.behaviours[0].kind === 'item' && item.behaviours[0].item === 'potion' && /cannot be seen/.test(await card().textContent()));
  await card().getByLabel('hidden: nothing to see').check(); await settle(); await card().getByLabel('How many').fill('2'); await settle();
  item = await place('map012', 5);
  expect('hidden, two of them, no problem left', item.behaviours[0].hidden && item.behaviours[0].count === 2 && !/⚠/.test(await card().textContent()));

  await clickTile(10, 10); await pick('Trainer'); await pick('Joey');
  d = await data(); const joey = await place('map012', 6);
  expect('a trainer from the database stands there as a youngster, with his own look', joey.who === '@youngster' && d.characterTypes.youngster.sprites[0] === 'npc_c' && joey.behaviours[0].trainer === 'trainer_1' && (await thing('p:map012:6').locator('.sprite').getAttribute('data-sprite')) === 'npc_c');
  expect('what he sees is drawn on the map', (await page.locator('[data-sight]').getAttribute('data-sight')) === '4');
  await card().getByRole('button', { name: 'Face up' }).click(); await card().getByLabel('Sees how far').fill('12'); await settle();
  expect('... until the first wall', (await page.locator('[data-sight]').getAttribute('data-sight')) === '8');
  await card().getByRole('button', { name: 'Face right' }).click(); await card().getByLabel('Sees how far').fill('5'); await settle();
  await words('Words before the fight', 'Hey, you!');
  await card().getByLabel('Rematch', { exact: true }).selectOption('days'); await settle(); await card().getByLabel('Rematch days').fill('2'); await settle();
  await words('Words before a rematch', 'Again!');
  const fight = (await place('map012', 6)).behaviours[0];
  expect('his words and a rematch after two days', (await textOf(fight.before)) === 'Hey, you!' && (await textOf(fight.again)) === 'Again!' && fight.rematch.days === 2 && fight.sight === 5);
  await shot('11-trainer');
  await page.keyboard.press('Escape'); await clickTile(10, 10); await page.keyboard.press('Control+C'); { const p = await tile(30, 10); await page.mouse.move(p.x, p.y); } await settle(60); await press('Control+V');
  const twin = (await place('map012', 7)).behaviours[0];
  expect('a copy has words of its own', twin.before !== fight.before && (await textOf(twin.before)) === 'Hey, you!' && /more than one place/.test(await card().textContent()));
  await press('Delete');

  await clickTile(20, 10); await pick('Person'); await pick('Old villager');
  await card().getByLabel('Add a job').selectOption('gift'); await settle();
  const gift = card().locator('[data-lines="map012#8"] [data-line="1"]');
  await gift.locator('textarea').first().fill('Take this!'); await gift.locator('textarea').first().blur(); await settle();
  await gift.getByRole('button', { name: /Then$/ }).click(); await gift.getByLabel('Item', { exact: true }).selectOption({ label: 'Super Potion' }); await settle();
  let giver = await place('map012', 8);
  expect('"Gives an item" is a line: always first, once, with jingle', giver.lines[0].priority === 'first' && giver.lines[0].repeat === 'once' && giver.lines[0].then[0].item === 'super_potion' && giver.lines[0].then[0].announce === true && /Gives Super Potion/.test(await card().locator('[data-gift="1"]').textContent()));
  await card().getByLabel('Add a job').selectOption('shop'); await settle();
  await card().getByLabel('New shop').fill('Poké Mart'); await page.keyboard.press('Enter'); await settle();
  d = await data();
  expect('a new shop from the clerk\'s card', d.shops.poke_mart?.name === 'Poké Mart' && (await place('map012', 8)).behaviours[0].shop === 'poke_mart' && d.saving.some(([k, v]) => k === 'shops/poke_mart' && v === 'UPDATE'));
  await card().getByLabel('Add an item').selectOption({ label: 'Old Map' }); await settle();
  expect('something without a price is pointed out', /has no price/.test(await card().textContent()));
  await card().locator('[data-ware="old_map"]').getByLabel('Price').fill('900'); await settle();
  await shot('12-clerk');
  await card().getByRole('button', { name: 'Open', exact: true }).last().click(); await settle(400);
  expect('its page, with its clerk', (await page.getByLabel('Shop name').inputValue()) === 'Poké Mart' && /Old villager, Verdale Harbour/.test(await page.locator('body').textContent()));
  for (const label of ['Potion', 'Poké Ball', 'Super Potion']) { await page.getByLabel('Add an item').selectOption({ label }); await settle(); }
  await page.locator('[data-ware="poke_ball"]').getByLabel('Price').fill('150'); await settle();
  await page.locator('[data-ware="super_potion"]').getByRole('button', { name: 'Sold when' }).click(); await settle(); await page.locator('[data-ware="super_potion"]').getByLabel('Add condition').selectOption('state'); await settle();
  d = await data();
  expect('things for sale, a price, a "sold when"', d.shops.poke_mart.items.map((w) => w.item).join() === 'potion,poke_ball,super_potion' && d.shops.poke_mart.items[1].price === 150 && JSON.stringify(d.shops.poke_mart.items[2].when).includes('"uid":1'));
  await shot('13-shop');
  await page.getByRole('button', { name: 'Old villager, Verdale Harbour' }).click(); await settle(700);

  await clickTile(25, 10); await pick('Person'); await pick('Old villager');
  await card().getByLabel('Add a job').selectOption('healer'); await settle();
  await words('Question first', 'Shall I heal them?'); await words('Words after healing', 'All better!');
  const healer = (await place('map012', 9)).behaviours[0];
  expect('a healer', (await textOf(healer.ask)) === 'Shall I heal them?' && (await textOf(healer.after)) === 'All better!' && healer.returnHere);

  await clickTile(20, 20); await pick('Person'); await pick('Tomas'); await card().getByLabel('Add a job').selectOption('blocks'); await settle();
  expect('blocking for ever is a problem', /never free/.test(await card().textContent()));
  await card().getByRole('button', { name: 'Until' }).click(); await settle(); await card().locator('[data-job="blocks"]').getByLabel('Add condition').selectOption('state'); await settle();
  await words('Words while the way is blocked', 'No entry!');
  await card().getByRole('button', { name: '▦ Draw' }).click(); await settle(80); await dragTile([19, 19], [19, 21]);
  await card().getByLabel('Once the way is free').selectOption('aside'); await settle();
  d = await data(); const guard = d.characters.tomas.behaviours[0];
  expect('Tomas guards the area just drawn; his words are in his own file', guard.area === 'map012.a1' && guard.place === 'p1' && d.eventPlacements.map012.areas[0].rects[0].h === 3 && d.text[700000][guard.text + 1][0] === 'No entry!' && guard.after === 'aside');
  await shot('14-guard');
  await card().getByLabel('Once the way is free').selectOption('leaves'); await settle();
  await page.getByRole('button', { name: /^As if/ }).click(); await page.getByLabel('verdale.bridge_repaired', { exact: true }).click(); await settle(80);
  expect('as if the way is free: he has left', !(await isHere('c:tomas:p1')));
  await page.getByRole('button', { name: 'Back to a new game' }).click(); await card().locator('h3').first().click(); await settle(80);
  await card().getByLabel('Once the way is free').selectOption('aside'); await settle();
  await page.getByRole('button', { name: '‹ Everything on this map' }).click(); await page.locator('[data-row="a:map012:a1"]').click(); await settle();
  expect('the area says who guards it', /Tomas guards it/.test(await card().textContent()));

  d = await data();
  const jobsFolder = `${process.env.VERDIA_EXPORT ?? '/tmp/verdia-studio-export'}-jobs`;
  await fs.rm(jobsFolder, { recursive: true, force: true });
  for (const name of ['eventPlacements', 'characters', 'characterTypes', 'events', 'worldStates', 'shops']) { await fs.mkdir(`${jobsFolder}/Data/Studio/${name}`, { recursive: true }); for (const [id, entity] of Object.entries(d[name])) await fs.writeFile(`${jobsFolder}/Data/Studio/${name}/${id}.json`, JSON.stringify(entity, null, 2)); }
  await fs.writeFile(`${jobsFolder}/texts.json`, JSON.stringify(Object.fromEntries(Object.entries(d.text).map(([id, rows]) => [id, rows.slice(1).map((row) => row[0])]))));

  await openMap('map013'); await settle(600); await page.locator('[data-row="p:map013:1"]').click(); await settle(); await page.keyboard.press('Escape'); await clickTile(6, 11); await press('Delete');
  door = (await place('map012', 3)).behaviours[0];
  expect('deleting one door: the other keeps leading to its place', door.to.door === 0 && door.to.map === 13 && door.to.x === 6 && door.to.y === 10);
  await press('Control+Z');
  expect('Ctrl+Z joins them again', (await place('map012', 3)).behaviours[0].to.door === 1 && (await file('map013')).placements.length === 1);

  // ---- H4.1: Play from here and checkpoints -----------------------------------------------------------------------------------------------------------------
  await open('page=play');
  const rightTile = async (x, y) => { const p = await tile(x, y); await page.mouse.click(p.x, p.y, { button: 'right' }); await settle(80); };
  const menuItem = (label) => page.getByRole('menuitem', { name: label }).or(page.locator('.react-flow button', { hasText: label })).first();
  const started = async () => { await settle(200); return page.evaluate(() => window.started?.at(-1)); };
  const asIf = async (label, value) => { if (!(await page.locator('[aria-label="As if"]').count())) await page.getByRole('button', { name: /^As if/ }).click(); const field = page.getByLabel(label, { exact: true }); if (value === true) await field.click(); else if ((await field.evaluate((e) => e.tagName)) === 'SELECT') await field.selectOption(value); else { await field.fill(String(value)); } await settle(80); };
  const present = async () => { const out = {}; for (const id of ['c:tomas:p1', 'c:tomas:p2', 'c:lyra:p1', 'p:map012:1', 'p:map012:2', 'p:map012:3']) out[id] = await isHere(id); return out; };
  const exports = [];
  const keepExport = async () => exports.push({ start: await started(), present: await present() });

  await rightTile(12, 14); await menuItem('Play from here').click();
  let s = await started();
  expect('right-click a tile, Play from here: that tile, a new game at noon', JSON.stringify(s.place) === '{"x":12,"y":14,"direction":2,"map":12}' && s.facts.time === '12:00' && s.save === '' && s.party === null);
  await keepExport();
  expect('nothing to save: the project was not saved first', !(await page.evaluate(() => window.api.order.includes('saveProjectData'))));
  await asIf('time of day', 'night'); await asIf('Old Rod', 'stage:find').catch(() => asIf('old_rod', 'stage:find')); await asIf('verdale.bridge_repaired', true); await asIf('verdale.trust', 80); await asIf('verdale.chapter', 'two');
  await shot('10-as-if-play');
  await page.locator('h3').first().click(); await settle(80);
  const shownNow = await present();
  expect('as if: night, the quest at its second stage, trust, chapter two', JSON.stringify(Object.values(shownNow)) === JSON.stringify([true, false, true, true, false, true]));
  await rightTile(12, 14); await menuItem('Play from here').click();
  s = await started();
  if (shots) console.log('  started with', JSON.stringify(s));
  expect('Play from here takes all of it along, trust for the one who asks', s.facts.time === '22:00' && !('period' in s.facts) && s.facts['quest:old_rod'] === 'stage:find' && s.facts['state:1:this'] === true && s.facts['state:2:lyra'] === 80 && s.facts['state:3:this'] === 'two' && !('map' in s.facts));
  await keepExport();
  const lyra = await tile(10, 6); await page.mouse.click(lyra.x, lyra.y, { button: 'right' }); await settle(80); await menuItem('Play from in front of them').click();
  s = await started();
  expect('right-click a person: in front of them, looking at them', s.place.x === 10 && s.place.y === 7 && s.place.direction === 8);
  await page.keyboard.press('Escape');

  await rightTile(9, 15); await shot('11-menu'); await menuItem('New checkpoint here').click(); await settle();
  expect('New checkpoint here: its page opens', (await page.locator('[data-editor]').getAttribute('data-editor')) === 'checkpoint_1');
  const cp = (name = 'checkpoint_1') => page.evaluate((n) => JSON.parse(window.api.files[n] ?? 'null'), name);
  const editor = () => page.locator('[data-editor]');
  await editor().getByLabel('Name', { exact: true }).fill('Act 1, before the betrayal'); await editor().getByLabel('Name', { exact: true }).blur(); await settle(80);
  await editor().getByLabel('Add a Pokémon').selectOption('pikachu'); await settle(80);
  await editor().getByLabel('Level').fill('12'); await editor().getByLabel('Held item').selectOption('potion'); await editor().getByLabel('Add a move').selectOption('tackle'); await editor().getByLabel('Add a Pokémon').selectOption('eevee'); await settle(80);
  await editor().getByLabel('Money').fill('3000'); await editor().getByLabel('Badge 1').check(); await editor().getByLabel('Add an item').selectOption('poke_ball'); await editor().getByLabel('How many: Poké Ball').fill('5'); await settle(80);
  await editor().getByRole('button', { name: '＋ Add anything…' }).click(); await editor().getByLabel('Add condition').selectOption('happened'); await settle(80);
  await editor().getByRole('button', { name: 'Add', exact: true }).click(); await settle(80);
  let c = await cp();
  expect('its page: name, party, money, badge, bag and a memory, each written at once', c.name === 'Act 1, before the betrayal' && c.place.x === 9 && c.party.length === 2 && c.party[0].levelSetup.level === 12 && c.party[1].levelSetup.level === 12 && c.party[0].expandPokemonSetup.length === 2 && c.facts.money === 3000 && c.facts['badge:1:1'] === true && c.facts['item:poke_ball'] === 5 && Object.keys(c.facts).some((id) => id.startsWith('memory:') && c.facts[id] === 1) && c.facts['quest:old_rod'] === 'stage:find' && c.facts['state:2:lyra'] === 80);
  expect('nothing of it is unsaved work of the project', (await data()).saving.length === 0);
  await shot('12-checkpoint');
  await editor().getByLabel('y', { exact: true }).fill('1'); await settle(80);
  expect('a start inside a wall is told', /wall/.test(await editor().getByLabel('Problems').textContent()));
  await editor().getByLabel('y', { exact: true }).fill('15'); await settle(80);
  await editor().getByRole('button', { name: '▶ Play' }).click(); s = await started();
  expect('Play on its page', s.name === 'Act 1, before the betrayal' && s.place.y === 15 && s.party.length === 2);
  await editor().getByLabel("Copy a trainer's party").selectOption('trainer_1'); await settle(80);
  expect('a trainer\'s party can be copied, with everything only their page can say', (await cp()).party.length === 1 && (await cp()).party[0].specie === 'eevee' && (await cp()).party[0].expandPokemonSetup[0].value === 'adamant');

  await editor().getByRole('button', { name: 'Show on the map' }).click(); await page.waitForSelector('.react-flow__node'); await settle(700);
  expect('Show on the map: as if at that moment', /As if: Act 1, before the betrayal/.test(await page.getByRole('button', { name: /^As if/ }).textContent()) && JSON.stringify(await present()) === JSON.stringify(shownNow));
  await rightTile(11, 16); await menuItem('Move “Act 1').click(); await settle(80);
  expect('right-click: move the start', (await cp()).place.x === 11 && (await cp()).place.y === 16);
  await asIf('verdale.bridge_repaired', true); await page.locator('h3').first().click(); await settle(80);
  await rightTile(12, 14); await menuItem('Play from here').click(); s = await started();
  expect('a change on top of it: party and bag from the checkpoint, the change wins', s.facts['state:1:this'] === false && s.facts['item:poke_ball'] === 5 && s.party.length === 1 && s.place.x === 12 && (await cp()).facts['state:1:this'] === true);
  await keepExport();
  await page.getByRole('button', { name: /^As if/ }).click(); await page.getByRole('button', { name: 'Keep in this checkpoint' }).click(); await settle(80);
  expect('or it is kept in the checkpoint', (await cp()).facts['state:1:this'] === false && /As if: Act 1, before the betrayal ▾/.test(await page.getByRole('button', { name: /^As if/ }).textContent()));

  // the game keeps a moment (F9) while Studio is open
  await page.evaluate(() => { const a = window.api; a.saves.push('moment_20261227_153000'); a.files.moment_20261227_153000 = JSON.stringify({ klass: 'Checkpoint', dbSymbol: 'moment_20261227_153000', name: '', save: 'moment_20261227_153000', facts: {}, taken: { at: '2026-12-27 15:30', day: 2, place: { map: 12, x: 5, y: 9, direction: 4 }, player: 'Red', party: [{ specie: 'pikachu', form: 0, level: 9 }], facts: { time: '23:10', period: 'night', weekday: '3', weather: '', money: 120, map: '12', 'quest:old_rod': 'available', 'state:2:lyra': 65, 'memory:character.talked:lyra': 2, 'memory:character.talked': 2 }, ago: { 'character.talked:lyra': 1 } } }); window.dispatchEvent(new Event('focus')); });
  await settle(200);
  await page.getByRole('button', { name: /^As if/ }).click(); await page.getByLabel('Start from').selectOption('moment_20261227_153000'); await page.locator('h3').first().click(); await settle(80);
  const kept = await present();
  expect('a moment kept with F9 appears by itself and the map shows it: night, Lyra trusts, the quest not started', JSON.stringify(Object.values(kept)) === JSON.stringify([true, false, true, false, true, false]));
  await rightTile(12, 14); await menuItem('Play from here').click(); s = await started();
  expect('Play from here on top of it: its save, and nothing else changed', s.save === 'moment_20261227_153000' && JSON.stringify(s.facts) === '{}' && s.place.x === 12);
  await page.locator('nav > div').hover(); await settle(400); await shot('13-play-menu');
  expect('the Play menu lists them', (await page.locator('.play-menu span').allTextContents()).filter((text) => /Act 1|Verdale Harbour, 23:10/.test(text)).length === 2);
  expect('... inside the window', await page.evaluate(() => { const b = document.querySelector('.play-menu').getBoundingClientRect(); return b.top >= 0 && b.bottom <= innerHeight; }));
  await page.evaluate(() => { const s = window.getTestState(); const saving = Object.assign(Object.create(Object.getPrototypeOf(s.savingData)), { map: new Map([['characters/lyra', 'UPDATE']]) }); saving.getSavingData = () => []; window.setTestState({ ...s, savingData: saving }); window.api.order.length = 0; });
  await page.locator('.play-menu span', { hasText: 'Act 1' }).click(); s = await started(); await settle(300);
  expect('unsaved work is saved first, then the game starts', await page.evaluate(() => { const o = window.api.order; return o.includes('saveProjectData') && o.indexOf('saveProjectData') < o.indexOf('start'); }));
  await page.locator('nav > div').hover(); await settle(400); await page.locator('.play-menu span', { hasText: 'Checkpoints…' }).click(); await settle();
  await page.locator('[data-checkpoint="moment_20261227_153000"]').click(); await settle(80); await editor().getByRole('button', { name: /What was true then/ }).click(); await settle(80); await shot('14-kept');
  expect('its page tells what was true', /trust of Lyra: 65/.test(await editor().textContent()) && /pikachu 9/.test(await editor().textContent()));
  await editor().getByRole('button', { name: 'Duplicate' }).click(); await settle();
  expect('a copy shares the save', (await editor().getAttribute('data-editor')) === 'checkpoint_2' && (await cp('checkpoint_2')).save === 'moment_20261227_153000');
  await editor().getByRole('button', { name: 'Delete' }).click(); await settle(80); await page.getByRole('alertdialog').getByRole('button', { name: 'Delete' }).click(); await settle(200);
  expect('deleting the copy keeps the save the other one needs', (await cp('checkpoint_2')) === null && (await page.evaluate(() => window.api.saves.length)) === 1);
  await page.locator('[data-checkpoint="moment_20261227_153000"]').click(); await settle(80); await editor().getByRole('button', { name: 'Delete' }).click(); await settle(80); await page.getByRole('alertdialog').getByRole('button', { name: 'Delete' }).click(); await settle(200);
  expect('deleting the last one deletes it', await page.evaluate(() => window.api.saves.length === 0 && Object.keys(window.api.files).join() === 'checkpoint_1'));

  d = await data();
  const playFolder = `${process.env.VERDIA_EXPORT ?? '/tmp/verdia-studio-export'}-checkpoints`;
  await fs.rm(playFolder, { recursive: true, force: true });
  for (const name of ['eventPlacements', 'characters', 'characterTypes', 'events', 'worldStates', 'quests']) { await fs.mkdir(`${playFolder}/Data/Studio/${name}`, { recursive: true }); for (const [id, entity] of Object.entries(d[name])) await fs.writeFile(`${playFolder}/Data/Studio/${name}/${id}.json`, JSON.stringify(entity, null, 2)); }
  await fs.writeFile(`${playFolder}/starts.json`, JSON.stringify(exports, null, 2));

  // ---- Memory (H4.2): a debt with bands, a named When, both used on the map ---------------------------------------------------------------------------------
  await open('page=play'); await page.setViewportSize({ width: 1366, height: 768 });
  const go = async (to) => { await page.evaluate((path) => window.go(path), to); await settle(); };
  await go('/world/memory');
  const detail = () => page.locator('[data-memory]');
  await page.getByRole('button', { name: /^Meters/ }).click(); await page.getByLabel('New name').fill('oars_rest/Debt'); await page.getByRole('button', { name: '＋ meter' }).click(); await settle(80);
  const fill = async (label, value, at = 0) => { const el = detail().getByLabel(label, { exact: true }).nth(at); await el.fill(value); await el.blur(); await settle(40); };
  await fill('Highest', '5000');
  for (const [from, name] of [['0', 'Clear'], ['1', 'Owing'], ['500', 'Pressed'], ['1500', 'Hunted']]) { await detail().getByRole('button', { name: '＋ Band' }).click(); await settle(40); const at = (await detail().locator('[data-band]').count()) - 1; await fill('From', from, at); await fill('Name of the band', name, at); }
  await detail().locator('[data-band="b3"]').getByRole('button', { name: /When it gets here/ }).click(); await detail().locator('[data-band="b3"]').getByLabel('Add effect').selectOption('give_item'); await settle(40);
  await detail().locator('[data-band="b3"]').getByLabel('Item').selectOption('old_map'); await settle(40);
  await detail().getByLabel('Each day').selectOption('up'); await detail().getByLabel('By', { exact: true }).fill('2'); await detail().getByLabel('Unit').selectOption('percent');
  await detail().getByLabel('Player sees it').selectOption('always'); await detail().getByLabel(/short message/).check(); await fill('Name for the player', 'What you owe'); await settle();
  let entry = async (label) => Object.values((await data()).worldStates).flatMap((g) => g.entries).find((e) => e.label === label);
  const debt = await entry('Debt');
  expect('Memory: a meter with four bands, a Then, a change per day and a message', debt.meter.bands.length === 4 && debt.meter.bands[2].then[0].item === 'old_map' && debt.meter.daily.unit === 'percent' && debt.meter.show.message && (await data()).text[760000].length === 6);
  expect('its scale, and the message as the player will see it', (await detail().getByLabel('Scale').textContent()) === 'ClearOwingPressedHunted' && (await detail().getByLabel('Example').textContent()) === 'What you owe: Clear');
  await shot('15-meter');
  expect('the page fits a small screen', await page.evaluate(() => document.querySelector('[data-memory]').getBoundingClientRect().right <= innerWidth && document.documentElement.scrollWidth <= innerWidth));
  await page.getByRole('button', { name: /^Situations/ }).click(); await page.getByLabel('New name').fill('oars_rest/The collector is after you'); await page.getByRole('button', { name: '＋ situation' }).click(); await settle(80);
  const pickMemory = async (scope, words, mark) => { await scope.getByTitle('Pick from Memory').last().click(); await scope.getByLabel('Search Memory').last().fill(words); await scope.locator('[role="option"]', { hasText: mark ?? words }).first().click(); await settle(40); };
  await detail().getByLabel('Add condition').first().selectOption('state'); await pickMemory(detail(), 'Debt'); await detail().getByLabel('Comparison').selectOption('band_ge'); await detail().getByLabel('Band', { exact: true }).selectOption('b3');
  await detail().getByLabel('Add condition').first().selectOption('period'); await settle(40);
  await detail().getByRole('button', { name: '▸ Then' }).click(); await detail().getByLabel('Add effect').selectOption('set_state'); await detail().getByTitle('Pick from Memory').last().click(); await detail().getByLabel('Search Memory').fill('oars_rest/Collector was sent'); await shot('16-new-from-picker'); await detail().getByRole('button', { name: '＋ yes / no' }).click(); await settle(80);
  const chased = await entry('The collector is after you'); const sent = await entry('Collector was sent');
  expect('a situation: at least Pressed, at night; its Then uses a yes / no made on the spot', chased.when.all.length === 2 && chased.when.all[0].value === 'b3' && chased.then[0].uid === sent.uid && sent.type === 'flag');
  await shot('17-situation');

  // used on the map: a person who is only here then
  await go('/world/view'); await page.setViewportSize({ width: 1600, height: 900 }); await settle(500);
  await page.locator('[data-row="p:map012:2"]').click(); await settle();
  await card().getByRole('button', { name: /▸ Here when/ }).click(); await settle(80); await shot('18-here-when');
  await card().getByRole('button', { name: '＋ And…' }).click(); await settle(60);
  const adders = card().getByLabel('Add condition');
  await adders.first().selectOption('situation'); await settle(40); await card().getByLabel('Situation', { exact: true }).last().selectOption(String(chased.uid)); await settle();
  const here = (await file()).placements.find((p) => p.uid === 2).here;
  expect('Here when: the situation, as one word', JSON.stringify(here).includes(`{"kind":"situation","uid":${chased.uid}}`));
  await page.getByRole('button', { name: /^As if/ }).click(); await settle(80);
  const debtRow = page.locator('label', { hasText: 'Debt' });
  expect('As if asks what the situation depends on, with the bands by name', (await debtRow.count()) === 1 && (await debtRow.locator('select option').allTextContents()).join() === 'Clear,Owing,Pressed,Hunted');
  await debtRow.locator('select').selectOption('b4'); await settle(80);
  expect('choosing a band sets where it begins', (await debtRow.locator('input').inputValue()) === '1500');
  await page.locator('label', { hasText: 'time of day' }).locator('select').selectOption('night'); await settle(80); await shot('19-as-if-band');
  await page.locator('h3').first().click(); await settle(80);
  const withDebt = await present();
  expect('and he is here', withDebt['p:map012:2'] === true && here.all.length === 2);
  await rightTile(12, 14); await menuItem('Play from here').click(); const memoryStart = await started();
  expect('Play from here sets the debt, not the situation', memoryStart.facts[`state:${debt.uid}:this`] === 1500 && memoryStart.facts.time === '22:00' && !Object.keys(memoryStart.facts).some((id) => id.startsWith('situation')));
  await go('/world/memory');
  expect('back in Memory, what was open is open', (await detail().getAttribute('data-memory')) === String(chased.uid));
  const usedIn = detail().getByLabel('Used in');
  expect('used by: the person on the harbour map', /Verdale Harbour, Old villager/.test(await usedIn.textContent())); await shot('20-used-in');
  await usedIn.getByRole('button').click(); await settle(700);
  expect('a click goes to him', (await card().getAttribute('data-card')) === 'p:map012:2');
  await go('/world/memory'); await page.getByRole('button', { name: /Problems/ }).click(); await settle(80); await shot('21-problems');

  d = await data();
  const memoryFolder = `${process.env.VERDIA_EXPORT ?? '/tmp/verdia-studio-export'}-memory`;
  await fs.rm(memoryFolder, { recursive: true, force: true });
  for (const name of ['eventPlacements', 'characters', 'characterTypes', 'events', 'worldStates', 'quests']) { await fs.mkdir(`${memoryFolder}/Data/Studio/${name}`, { recursive: true }); for (const [id, one] of Object.entries(d[name])) await fs.writeFile(`${memoryFolder}/Data/Studio/${name}/${id}.json`, JSON.stringify(one, null, 2)); }
  await fs.writeFile(`${memoryFolder}/texts.json`, JSON.stringify(d.text[760000]));

  // ---- facts (H4.3): written on the Memory page, taught by a line, told in a choice ----------------------------------------------------------------------------
  await page.setViewportSize({ width: 1366, height: 768 }); await settle();
  await page.getByRole('button', { name: /^Facts/ }).click(); await settle(80);
  expect('Memory has facts, and says what one is', /Something the player can find out/.test(await page.textContent('body')));
  await page.getByLabel('New name').fill('oars_rest/The rebel camp'); await page.getByRole('button', { name: '＋ fact' }).click(); await settle(80);
  await fill('When the player hears it', 'They meet at the old mill.'); await fill('Once they know it is true, instead', 'I saw their fires at the mill.');
  await detail().getByLabel('Who knows it').selectOption('lyra'); await settle(40);
  await detail().getByRole('button', { name: '▸ Then' }).click(); await detail().getByLabel('Add effect').selectOption('add_state'); await settle(60);
  let camp = await entry('The rebel camp');
  expect('a fact: a switch of its own, its words as texts to translate, who knows it, a Then', camp.type === 'fact' && camp.switchId > 200 && camp.fact.knownBy.join() === 'lyra' && camp.fact.show.see === 'always' && camp.then.length === 1 && (await data()).text[760000][camp.fact.heard + 1][0] === 'They meet at the old mill.' && camp.fact.refuted === null);
  expect('nobody teaches it yet: said in words', /Nobody tells it, and nothing asks about it/.test(await detail().textContent()));
  await shot('22-fact');
  expect('its page fits a small screen', await page.evaluate(() => document.querySelector('[data-memory]').getBoundingClientRect().right <= innerWidth && document.documentElement.scrollWidth <= innerWidth));

  await page.evaluate(() => { const s = window.getTestState(); s.selectedDataIdentifier.character = 'tomas'; }); await go('/world/characters'); await settle(300); await page.locator('button.tab', { hasText: 'Lines' }).click(); await settle(120);
  const lineCard = (key) => page.locator(`[data-line="${key}"]`);
  const tomas = async () => (await data()).characters.tomas;
  const addLine = async (words) => { await page.getByRole('button', { name: '＋ Talk', exact: true }).click(); await settle(120); const key = (await tomas()).lines.at(-1).key; const area = lineCard(key).getByLabel('Line text').first(); await area.fill(words); await area.blur(); await settle(60); return key; };
  const pickFact = async (scope, words) => { await scope.getByTitle('Pick from Memory').last().click(); await scope.getByLabel('Search Memory').last().fill(words); await scope.locator('[role="option"]', { hasText: words }).first().click(); await settle(60); };
  const tells = await addLine('You did not hear it from me: the old mill.');
  await lineCard(tells).getByRole('button', { name: '▸ Then' }).click(); await lineCard(tells).getByLabel('Add effect').selectOption('fact'); await settle(40);
  expect('a Then without a fact says so', /pick a fact/.test(await lineCard(tells).textContent()));
  await pickFact(lineCard(tells), 'The rebel camp');
  expect('Then: the player hears it, from whoever is talking', JSON.stringify((await tomas()).lines.at(-1).then) === JSON.stringify([{ kind: 'fact', uid: camp.uid, do: 'hear' }]));
  await shot('23-line-teaches');
  const asks = await addLine('What is it?');
  await lineCard(asks).getByLabel('Then play').selectOption('inline'); await settle(80);
  await lineCard(asks).getByTitle('Add a block here').last().click(); await lineCard(asks).getByRole('button', { name: 'Choice', exact: true }).click(); await settle(80);
  await lineCard(asks).getByRole('button', { name: '＋ Option: tell a fact' }).click(); await settle(40); await pickFact(lineCard(asks), 'The rebel camp'); await settle(80);
  const choice = (await tomas()).lines.at(-1).scene.blocks.find((b) => b.kind === 'choice'); const telling = choice.options.at(-1);
  expect('"Option: tell a fact": offered once it is known and until it was told, and it tells it', JSON.stringify(telling.condition) === JSON.stringify({ all: [{ kind: 'fact', uid: camp.uid, ask: 'known' }, { not: { kind: 'fact', uid: camp.uid, ask: 'told' } }] }) && telling.effects[0].do === 'tell' && (await data()).text[700000][telling.text + 1][0] === 'The rebel camp');
  await shot('24-tell-option');
  // a line that only comes after telling him; a fact made on the spot
  const after = await addLine('So you know. Keep it quiet.');
  await lineCard(after).getByLabel('When', { exact: true }).first().click(); await settle(60); await lineCard(after).getByLabel('Add condition').first().selectOption('fact'); await settle(40);
  await lineCard(after).getByTitle('Pick from Memory').last().click(); await lineCard(after).getByLabel('Search Memory').last().fill('oars_rest/The missing boat'); await shot('25-new-fact'); await lineCard(after).getByRole('button', { name: '＋ fact' }).click(); await settle(80);
  const boat = await entry('The missing boat');
  expect('a new fact made in a When', boat?.type === 'fact' && boat.uid !== camp.uid && (await tomas()).lines.at(-1).when.all[0].uid === boat.uid);
  await pickFact(lineCard(after), 'The rebel camp'); await lineCard(after).getByLabel('Fact is').selectOption('told'); await settle(60);
  expect('When: the player told it to this person', JSON.stringify((await tomas()).lines.at(-1).when.all[0]) === JSON.stringify({ kind: 'fact', uid: camp.uid, ask: 'told' }) && /the player told this person “The rebel camp”/.test(await lineCard(after).textContent()));

  // As if, and Play from here
  await go('/world/view'); await page.setViewportSize({ width: 1600, height: 900 }); await settle(500);
  await page.locator('[data-row^="c:tomas"]').first().click(); await settle(300);
  await page.getByRole('button', { name: /^As if/ }).click(); await settle(80);
  const toldRow = page.locator('label', { hasText: 'the player told this person: The rebel camp' });
  expect('As if asks whether he was told', (await toldRow.count()) === 1); await toldRow.locator('input').check(); await settle(80); await shot('26-as-if-fact');
  await page.locator('h3').first().click(); await settle(80);
  await rightTile(12, 14); await menuItem('Play from here').click(); const factStart = await started();
  expect('Play from here says it for him, with what follows: he knows it', factStart.facts[`fact:${camp.uid}:told:tomas`] === true && factStart.facts[`fact:${camp.uid}:knows:tomas`] === true && !Object.keys(factStart.facts).some((id) => id.endsWith(':this') && id.startsWith('fact')));

  // used by, problems, the pages' names, a checkpoint
  await go('/world/memory'); await settle(80); await page.locator('[role="button"]', { hasText: 'The rebel camp' }).click(); await settle(80);
  expect('it knows who tells it and who asks', /Tomas.*You did not hear it.*the player hears/.test(await detail().getByLabel('Changed by').textContent()) && /Tomas/.test(await detail().getByLabel('Read by').textContent())); await shot('27-fact-used');
  await page.getByRole('button', { name: /Problems/ }).click(); await settle(80); await page.getByRole('button', { name: '▸ Details' }).click(); await settle(60);
  const title = page.getByLabel('Name of the page of facts'); await title.fill('Notes'); await title.blur(); await settle(60); await shot('28-page-names');
  const ids = await page.evaluate(() => window.getTestState().worldStateIds);
  expect('the page of the journal has a name of its own', typeof ids.journal.facts === 'number' && ids.journal.standing === null && (await data()).text[760000][ids.journal.facts + 1][0] === 'Notes' && ids.nextText > ids.journal.facts);
  await go('/world/checkpoints'); await settle(200); await page.getByRole('button', { name: '＋ New checkpoint' }).click(); await settle(200);
  await page.getByRole('button', { name: '＋ Add anything…' }).click(); const adding = page.getByLabel('Add facts'); await adding.getByLabel('Add condition').first().selectOption('fact'); await pickFact(adding, 'The rebel camp'); await adding.getByRole('button', { name: 'Add', exact: true }).click(); await settle(120);
  const factRow = page.locator(`[data-fact="fact:${camp.uid}"]`);
  expect('a checkpoint can say what the player knows', (await factRow.locator('select').inputValue()) === 'heard'); await shot('29-checkpoint-fact');

  d = await data();
  const factFolder = `${process.env.VERDIA_EXPORT ?? '/tmp/verdia-studio-export'}-facts`;
  await fs.rm(factFolder, { recursive: true, force: true });
  for (const name of ['eventPlacements', 'characters', 'characterTypes', 'events', 'worldStates', 'quests']) { await fs.mkdir(`${factFolder}/Data/Studio/${name}`, { recursive: true }); for (const [id, one] of Object.entries(d[name])) await fs.writeFile(`${factFolder}/Data/Studio/${name}/${id}.json`, JSON.stringify(one, null, 2)); }
  await fs.writeFile(`${factFolder}/Data/Studio/worldStateIds.json`, JSON.stringify(ids));
  await fs.writeFile(`${factFolder}/texts.json`, JSON.stringify({ 760000: d.text[760000], 700000: d.text[700000], 700001: d.text[700001] }));
  await fs.writeFile(`${factFolder}/plan.json`, JSON.stringify({ teller: 'tomas', tells, asks, after }));

  // ---- scenes (H4.4): written inside a line, moved to World > Scenes, played by a situation too -----------------------------------------------------------------
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.evaluate(() => { const s = window.getTestState(); s.selectedDataIdentifier.character = 'tomas'; }); await go('/world/characters'); await settle(300); await page.locator('button.tab', { hasText: 'Lines' }).click(); await settle(120);
  const trip = await addLine('Come, I will show you something.');
  await lineCard(trip).getByRole('button', { name: '＋ Another wording' }).click(); await settle(80);
  const second = lineCard(trip).getByLabel('Line text').nth(1); await second.fill('Ready? Follow me.'); await second.blur(); await settle(60);
  await lineCard(trip).getByLabel('Emotion').nth(1).selectOption('happy'); await lineCard(trip).getByLabel('Priority').selectOption('first'); await settle(60);
  let shown = (await tomas()).lines.at(-1);
  expect('a line with two wordings, each with its own face, always first', shown.wordings.length === 1 && shown.wordings[0].emotion === 'happy' && shown.emotion === '' && shown.priority === 'first' && (await data()).text[700000][shown.wordings[0].text + 1][0] === 'Ready? Follow me.');
  await lineCard(trip).getByLabel('Then play').selectOption('inline'); await settle(80);
  const addBlock = async (name) => { await lineCard(trip).getByTitle('Add a block here').last().click(); await settle(30); await lineCard(trip).getByRole('menu').getByRole('button', { name, exact: true }).click(); await settle(60); };
  const start = lineCard(trip).getByLabel('Line text').last(); await start.fill('Close your eyes.'); await start.blur(); await settle(40);
  await addBlock('Screen'); await lineCard(trip).getByTitle('Add a block here').last().click(); await settle(60); await shot('30-scene-menu'); await lineCard(trip).getByTitle('Add a block here').last().click();
  await addBlock('Go to'); expect('a Go to without a place says so', /Choose where the player goes/.test(await lineCard(trip).textContent()));
  await lineCard(trip).getByRole('button', { name: 'Choose where…' }).click(); await settle(100);
  const where = page.getByRole('dialog', { name: 'Where does the player go?' }); await where.locator('[data-map="map014"]').click(); await settle(300); await shot('31-go-to');
  const picture = where.locator('[data-target-map]'); const area = await picture.boundingBox(); await page.mouse.click(area.x + area.width * 0.5, area.y + area.height * 0.5); await settle(100);
  shown = (await tomas()).lines.at(-1); const goTo = shown.scene.blocks.find((b) => b.kind === 'go_to');
  expect('Go to: a click on the picture of another map', goTo.to?.map === 14 && goTo.to.x > 0 && goTo.to.door === 0 && (await where.count()) === 0);
  await lineCard(trip).getByLabel('Facing').selectOption({ label: 'up' }); await settle(40);
  await addBlock('Line'); const words2 = lineCard(trip).getByLabel('Line text').last(); await words2.fill('Here it is.'); await words2.blur(); await settle(40);
  await addBlock('Screen'); await lineCard(trip).getByLabel('What the screen does').last().selectOption('normal'); await settle(40);
  await addBlock('Bubble'); await lineCard(trip).getByLabel('Over whom').selectOption('player'); await lineCard(trip).getByLabel('Bubble', { exact: true }).selectOption('exclamation2'); await settle(40);
  await addBlock('Battle'); await lineCard(trip).getByLabel('Trainer', { exact: true }).selectOption({ index: 1 }); await lineCard(trip).getByText('losing is allowed').click(); await settle(80);
  const winning = lineCard(trip).getByLabel('If the player wins'); await winning.getByTitle('Add a block here').last().click(); await winning.getByRole('menu').getByRole('button', { name: 'Effects' }).click(); await settle(60);
  await winning.getByLabel('Add effect').selectOption('badge'); await settle(60); await winning.getByLabel('Badge', { exact: true }).fill('3'); await settle(60);
  const losing = lineCard(trip).getByLabel('If the player loses'); expect('what follows a loss says that the party has to be healed', /Heal the party/.test(await losing.textContent()));
  await losing.getByTitle('Add a block here').last().click(); await losing.getByRole('menu').getByRole('button', { name: 'Effects' }).click(); await settle(60); await losing.getByLabel('Add effect').selectOption('heal_party'); await settle(60);
  await shot('32-scene-battle');
  shown = (await tomas()).lines.at(-1); const duel = shown.scene.blocks.find((b) => b.kind === 'battle');
  expect('a battle: won, a badge; lost, healed; no problem left on the line', duel.trainer && duel.canLose && duel.win[0].effects[0].badge === 3 && duel.lose[0].effects[0].kind === 'heal_party' && !/⚠/.test(await lineCard(trip).textContent()) && !/Heal the party” before/.test(await losing.textContent()));
  expect('the scene fits a small screen', await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await lineCard(trip).getByRole('button', { name: 'Make reusable…' }).click(); await lineCard(trip).getByLabel('Name of the scene').fill('tomas_trip'); await lineCard(trip).getByRole('button', { name: 'Move it there' }).click(); await settle(100);
  await lineCard(trip).getByRole('button', { name: 'Open', exact: true }).click(); await settle(200); await shot('33-scenes');
  expect('Open goes to World > Scenes, where the scene is', /\/world\/scenes/.test(await page.evaluate(() => window.path())) && /tomas_trip/.test(await page.locator('h3').first().textContent()));
  await page.getByRole('button', { name: 'Script', exact: true }).click(); await settle(60);
  const script = await page.getByLabel('Scene script').inputValue();
  expect('the script has short words for all of it', /\[screen dark\]/.test(script) && /\[go to 14 \d+ \d+ up\]/.test(script) && /\[bubble player exclamation2\]/.test(script) && /\[battle \w+, may lose\]\nwon\n/.test(script)); await shot('34-scene-script');
  // without ids, in one order
  const plainBlocks = async () => { const plain = (v) => Array.isArray(v) ? v.map(plain) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).filter(([key]) => key !== 'id').sort(([a], [b]) => a.localeCompare(b)).map(([key, x]) => [key, plain(x)])) : v; return JSON.stringify(plain((await data()).conversations.tomas_trip.blocks)); };
  const asBefore = await plainBlocks();
  await page.getByRole('button', { name: 'Apply script' }).click(); await settle(80);
  expect('... and reads back the same', (await plainBlocks()) === asBefore);

  await go('/world/memory'); await settle(80); await page.getByRole('button', { name: /^Situations/ }).click(); await settle(80);
  await page.getByLabel('New name').fill('oars_rest/The letter comes'); await page.getByRole('button', { name: '＋ situation' }).click(); await settle(80);
  await detail().getByLabel('Add condition').first().selectOption('money'); await settle(60); await detail().getByRole('button', { name: '＋ New', exact: true }).click(); await settle(40);
  await page.getByLabel('Name of the new scene').press('Enter'); await settle(100);
  const comes = await entry('The letter comes'); await shot('35-situation-scene');
  expect('a situation plays a scene, made on the spot', comes.scene === 'the_letter_comes' && (await data()).conversations.the_letter_comes.blocks.length === 1 && (await detail().getByLabel('How often').count()) === 1);
  await detail().getByRole('button', { name: 'Open', exact: true }).click(); await settle(150); await page.getByLabel('Line text').first().fill('A letter for you.'); await page.getByLabel('Line text').first().blur(); await settle(60);
  await page.getByRole('button', { name: 'Used by (1)' }).click(); await settle(60);
  expect('the scene knows the situation that plays it', (await page.getByRole('button', { name: 'The letter comes' }).count()) === 1); await shot('36-scene-used');

  d = await data();
  const sceneFolder = `${process.env.VERDIA_EXPORT ?? '/tmp/verdia-studio-export'}-scenes`;
  await fs.rm(sceneFolder, { recursive: true, force: true });
  for (const name of ['eventPlacements', 'characters', 'characterTypes', 'events', 'worldStates', 'quests', 'conversations']) { await fs.mkdir(`${sceneFolder}/Data/Studio/${name}`, { recursive: true }); for (const [id, one] of Object.entries(d[name])) await fs.writeFile(`${sceneFolder}/Data/Studio/${name}/${id}.json`, JSON.stringify(one, null, 2)); }
  await fs.writeFile(`${sceneFolder}/texts.json`, JSON.stringify(Object.fromEntries(Object.entries(d.text).map(([id, rows]) => [id, rows.slice(1).map((row) => row[0])]))));
  await fs.writeFile(`${sceneFolder}/plan.json`, JSON.stringify({ line: trip, to: goTo.to, trainer: duel.trainer }));

  // ---- the owner's screen ---------------------------------------------------------------------------------------------------------------------------------
  await open(); await page.setViewportSize({ width: 1366, height: 768 }); await settle(); await page.locator('[data-row="p:map012:1"]').click(); await settle(500); await shot('9-small-screen');
  expect('1366 x 768: map and card side by side', await page.evaluate(() => document.querySelector('.react-flow').clientWidth > 500 && document.querySelector('[data-card]').getBoundingClientRect().right <= innerWidth));

  // ---- a big map ----------------------------------------------------------------------------------------------------------------------------------------
  await open('page=big'); await settle(1500);
  expect('200 x 200 tiles with 300 people opens with the small picture', await page.evaluate(() => document.querySelector('[data-id="ground"] canvas').width === 2048 && !document.querySelector('[data-id="ground"] img') && document.querySelectorAll('.react-flow__node-thing').length === 300 + 1));
  const frames = async (run) => { await page.evaluate(() => { window.times = []; let last = performance.now(); const tick = (now) => { window.times.push(now - last); last = now; window.ticking = requestAnimationFrame(tick); }; window.ticking = requestAnimationFrame(tick); }); await run(); return page.evaluate(() => { cancelAnimationFrame(window.ticking); const t = window.times.slice(1).sort((x, y) => x - y); return [t[Math.floor(t.length / 2)], t[Math.floor(t.length * 0.95)]].map((v) => Math.round(v)); }); };
  const pan = async () => { await page.mouse.move(500, 700); await page.mouse.down(); for (let i = 0; i < 40; i++) await page.mouse.move(500 + i * 4, 700 - i * 4); await page.mouse.up(); };
  const far = await frames(pan);
  await page.mouse.move(760, 450); for (let i = 0; i < 9; i++) { await page.mouse.wheel(0, -240); await settle(30); }
  await settle(1500);
  const near = await frames(pan);
  expect(`moving it: ${far[0]} ms a frame zoomed out, ${near[0]} ms close up (95%: ${far[1]} and ${near[1]}), without a graphics card`, far[0] <= 34 && near[0] <= 34);
  expect('close up the full picture is used', await page.evaluate(() => getComputedStyle(document.querySelector('[data-id="ground"] img')).visibility === 'visible'));
  await shot('8-big');
} catch (e) {
  failed++;
  console.log('FAIL stopped:', e.message.split('\n').slice(0, 6).join(' | '), e.stack?.split('\n').find((row) => row.includes('run.mjs')));
  await shot('failed');
}
await browser.close();
server.close();
console.log(`${failed} failure(s)`);
process.exit(failed ? 1 : 0);
