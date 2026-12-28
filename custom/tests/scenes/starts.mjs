// "Morning at home" without talking to anyone (Habitat H5.3), made in a real Chromium: an area is drawn on the map, on its card "A scene starts here", the scene
// is written, its "only when" is set; then "What starts it" on the page of the scene. Saved to <export>-starts; custom/tests/world/world_starts_test.rb walks in.
// One-time: npm i --no-save esbuild playwright    Run: node custom/tests/scenes/starts.mjs [screenshot folder]
import fs from 'fs/promises';
import path from 'path';
import { openStudio } from '../map/studio.mjs';
const here = path.dirname(new URL(import.meta.url).pathname);
const shots = process.argv[2];
const { browser, url, close } = await openStudio({ store: path.join(here, '../render/tracked_stub.tsx') });

let failed = 0;
const expect = (label, ok, got) => { if (!ok) failed++; console.log(ok ? 'PASS' : 'FAIL', label, ok || got === undefined ? '' : JSON.stringify(got)); };
const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
page.on('pageerror', (e) => { failed++; console.log('FAIL page error:', e.message, e.stack?.split('\n').slice(1, 4).join(' | ')); });
page.on('console', (m) => { if (m.type() === 'error' && !/404/.test(m.text())) { failed++; console.log('FAIL console:', m.text().slice(0, 300)); } });
const settle = (ms = 60) => page.waitForTimeout(ms);
const shot = async (name) => shots && page.screenshot({ path: path.join(shots, `${name}.png`) });
const data = () => page.evaluate(() => { const s = window.getTestState(); return { ...s.projectData, text: s.projectText }; });
const scene = async (name) => (await data()).conversations[name];
const type = async (words) => { await page.keyboard.type(words); await settle(40); };
const press = async (...keys) => { for (const key of keys) await page.keyboard.press(key); await settle(40); };
/** "/vex gate" and Enter: takes what the menu offers first */
const step = async (words) => { await type(`/${words}`); const first = await page.locator('.step-menu .entry.current').textContent().catch(() => 'nothing'); await press('Enter'); return first?.trim(); };
const chips = () => page.locator('.chip').allTextContents();
const chip = (words) => page.locator('.chip', { hasText: words }).first();
const settings = () => page.getByRole('region', { name: 'Settings of the step' });
const kinds = async (name) => (await scene(name)).blocks.map((b) => b.kind).join();

const tile = (x, y) => page.evaluate(([tx, ty]) => { const box = document.querySelector('.react-flow__node-picture[data-id="ground"]').getBoundingClientRect(); return { x: box.left + (box.width * (tx + 0.5)) / 40, y: box.top + (box.height * (ty + 0.5)) / 30 }; }, [x, y]);
const situations = async () => Object.values((await data()).worldStates).flatMap((group) => group.entries.filter((entry) => entry.type === 'situation' && entry.scene).map((entry) => ({ ...entry, folder: group.path || group.dbSymbol })));
try {
  await page.goto(`${url}?page=play`); await page.waitForSelector('.react-flow__node'); await settle(300);
  // the yard: Doran, who is always there; Vex, who is on no map; a gate and a house (its walls)
  await page.evaluate(() => {
    const s = window.getTestState(); const d = s.projectData; const { places: _, ...plain } = d.characters.lyra;
    const person = (id, dbSymbol, places) => ({ ...plain, id, dbSymbol, csvFileId: 700000 + id, sprite: 'npc_a', lines: [], places });
    const place = { ...d.characters.tomas.places[1], key: 'p1', x: 8, y: 10, direction: 2, when: null };
    const map = d.maps.map012; const layerData = map.tileMetadata.layerData.map((layers, i) => { const x = i % 40, y = Math.floor(i / 40); return y === 12 && x >= 4 && x <= 14 ? [1] : layers; });
    window.setTestState({ ...s, projectData: { ...d,
      maps: { ...d.maps, map012: { ...map, tileMetadata: { ...map.tileMetadata, layerData } } },
      characters: { ...d.characters, doran: person(5, 'doran', [place]), vex: person(6, 'vex', []) },
      eventPlacements: { ...d.eventPlacements, map012: { ...d.eventPlacements.map012, spots: [{ key: 's1', name: 'gate', x: 24, y: 16, direction: 4 }], areas: [], placements: [] } } },
      projectText: { ...s.projectText, 700005: [['en', 'fr'], ['Doran', '']], 700006: [['en', 'fr'], ['Vex', '']] } });
  });
  await settle(300);
  // ---- on the map -------------------------------------------------------------------------------------------------------------------------------------------------------
  await page.getByRole('button', { name: '▦ Area' }).click(); await settle(80);
  const a = await tile(16, 20), b = await tile(19, 22); await page.mouse.move(a.x, a.y); await page.mouse.down(); await page.mouse.move(a.x + 5, a.y + 5, { steps: 3 }); await page.mouse.move(b.x, b.y, { steps: 10 }); await page.mouse.up(); await settle(400); console.log('INFO card open after drawing:', await page.locator('[data-card]').count()); if (!(await page.locator('[data-card]').count())) { await page.locator('[role="button"]', { hasText: 'area' }).last().click(); await settle(); }
  const card = page.locator('[data-card]'); await card.getByLabel('Name', { exact: true }).fill('Yard'); await press('Enter'); await settle();
  const here = page.getByRole('region', { name: 'Scenes that start here' }); await here.getByRole('button', { name: '＋ A scene starts here' }).click(); await settle(100);
  expect('nothing is made before a scene is picked', (await situations()).length === 0);
  await here.getByRole('button', { name: '＋ New' }).click(); expect('the name of the area is offered', (await here.getByLabel('Name of the new scene').inputValue()) === 'yard');
  await here.getByLabel('Name of the new scene').fill('morning'); await press('Enter'); await settle(200); await shot('50-area');
  let [start] = await situations();
  expect('one situation: in the area, once, in a folder of its own', start?.scene === 'morning' && start.repeat === 'once' && start.folder === 'scene_starts' && /^Yard \(.*\): morning$/.test(start.label) && JSON.stringify(start.when) === '{"all":[{"kind":"inside","place":"map012.a1"}]}', start);
  await here.getByRole('button', { name: 'Only when' }).click(); await settle(100); await here.getByLabel('Add condition').first().selectOption('money'); await settle(100); await shot('51-only-when');
  [start] = await situations(); expect('"only when" is added to it', JSON.stringify(start.when.all.map((part) => part.kind ?? Object.keys(part)[0])) === '["inside","all"]' && start.when.all[1].all[0].kind === 'money', start.when);
  await here.getByLabel('How often').selectOption('every'); await settle(100); expect('... and how often', (await situations())[0].repeat === 'every'); await here.getByLabel('How often').selectOption('once');
  await here.getByRole('button', { name: 'Remove the condition' }).click(); await settle(100); expect('... and taken away again', (await situations())[0].when.all.length === 1);

  // ---- the scene, and what starts it --------------------------------------------------------------------------------------------------------------------------------------
  await here.getByRole('button', { name: 'Open', exact: true }).click(); await settle(300);
  await page.getByLabel('Line text').first().click(); await press('Control+a'); await press('Backspace'); await step('doran player'); await type('Doran: Money is short again.'); await press('Enter'); await step('doran comes along'); await settle(200);
  expect('words typed after a step was added from an empty page are a new line', (await scene('morning')).blocks.map(({ kind }) => kind).join() === 'walk,line,effects' && Object.values((await data()).text).flat(2).includes('Money is short again.'));
  const where = page.getByRole('button', { name: 'Where and when it is played' }); expect('▶ is played in the area', /^in Yard/.test((await where.textContent()).trim()), await where.textContent());
  await step('camera looks at a place'); await chip('?').click(); await settle(); await settings().getByRole('button', { name: 'Choose where…' }).click(); await settle(300);
  const dialog = page.getByRole('dialog'); expect('a place is looked for on the map it starts on', (await dialog.locator('[data-target-map="map012"], [data-target-map]').count()) === 1);
  await dialog.locator('[data-map]:not([data-map="map012"])').first().click(); await settle(300); const box = await dialog.locator('[data-target-map]').boundingBox(); await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2); await settle(300);
  expect('the camera on another map: known from where it starts, although Doran may be anywhere', /cannot look at another map/.test((await page.locator('.chip.wrong').getAttribute('title').catch(() => '')) ?? ''), await chips());
  await page.getByTitle('Undo (Ctrl+Z)').click(); await page.getByTitle('Undo (Ctrl+Z)').click(); await settle(200);
  await page.getByRole('button', { name: 'What starts it (1)' }).click(); await settle(200);
  const section = page.getByRole('region', { name: 'It starts by itself' }); await section.getByRole('button', { name: '＋ When the player walks somewhere…' }).click(); await settle(100);
  await section.getByLabel('What the player does').last().selectOption('map'); await settle(100); await section.getByLabel('Map', { exact: true }).last().selectOption({ index: 2 }); await settle(200); await shot('52-starts');
  let all = await situations(); expect('a second start: on arriving on a map', all.length === 2 && all[1].when.all[0].kind === 'map' && all[1].when.all[0].maps.length === 1 && all[1].scene === 'morning', all[1]);
  await section.locator('[data-start]').last().getByRole('button', { name: 'Does not start the scene any more' }).click(); await settle(200); expect('... and gone again', (await situations()).length === 1 && (await section.locator('[data-start]').count()) === 1);
  await section.getByRole('button', { name: 'In Memory' }).click(); await settle(300); expect('it is an ordinary situation', /\/world\/memory/.test(await page.evaluate(() => window.path())) && /the player is in|in a spot or area/i.test(await page.locator('body').textContent())); await shot('53-memory');

  all = await data(); const out = `${process.env.VERDIA_EXPORT ?? '/tmp/verdia-studio-export'}-starts`; await fs.rm(out, { recursive: true, force: true });
  for (const name of ['eventPlacements', 'characters', 'characterTypes', 'events', 'worldStates', 'conversations']) { await fs.mkdir(`${out}/Data/Studio/${name}`, { recursive: true }); for (const [id, one] of Object.entries(all[name] ?? {})) await fs.writeFile(`${out}/Data/Studio/${name}/${id}.json`, JSON.stringify(one)); }
  await fs.writeFile(`${out}/texts.json`, JSON.stringify(Object.fromEntries(Object.entries(all.text).map(([id, rows]) => [id, rows.slice(1).map((r) => r[0])]))));
} catch (e) {
  failed++;
  console.log('FAIL stopped:', e.message.split('\n').slice(0, 6).join(' | '), e.stack?.split('\n').find((r) => r.includes('starts.mjs')));
  await shot('failed');
}
await close();
console.log(`${failed} failure(s)`);
process.exit(failed ? 1 : 0);
