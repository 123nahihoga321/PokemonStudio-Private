// "Morning at home" (Habitat H5.2) written in a real Chromium: Doran walks over, two lines, a pose out of a picture, he comes along; then his line for
// "Doran is with the player". What was written is saved to <export>-along for the game (custom/tests/world/world_companions_test.rb plays it).
// One-time: npm i --no-save esbuild playwright    Run: node custom/tests/scenes/along.mjs [screenshot folder]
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
      eventPlacements: { ...d.eventPlacements, map012: { ...d.eventPlacements.map012, spots: [{ key: 's1', name: 'gate', x: 24, y: 16, direction: 4 }] } } },
      projectText: { ...s.projectText, 700005: [['en', 'fr'], ['Doran', '']], 700006: [['en', 'fr'], ['Vex', '']] } });
  });
  await page.evaluate((to) => window.go(to), '/world/scenes'); await settle(300);
  await page.getByLabel('Name of a new scene').fill('morning'); await press('Enter');

  // ---- with the keyboard --------------------------------------------------------------------------------------------------------------------------------------------
  const offered = [await step('doran player')]; await type('Doran: Money is short again.'); await press('Enter'); offered.push(await step('doran pose'));
  await type('Doran: Come on.'); await press('Enter'); offered.push(await step('doran ends the pose'), await step('doran comes along')); await type('Doran: To the market.'); await press('Enter');
  expect('who does what in one go', JSON.stringify(offered.map((text) => text?.replace(/^\P{L}+/u, ''))) === JSON.stringify(['Doran walks to player', 'Doran takes a pose', 'Doran ends the pose', 'Doran comes along']), offered);
  expect('a pose without a picture is marked', (await page.locator('.chip.wrong').count()) === 1); await shot('40-morning');

  // ---- the pose, picked by looking at it ------------------------------------------------------------------------------------------------------------------------------
  await chip('Doran poses').click(); await settle(200);
  // the window of Windows cannot be opened here: the file is chosen for it
  await page.evaluate(() => { const s = window.getTestState(); const one = s.projectData.conversations.morning; window.setTestState({ ...s, projectData: { ...s.projectData, conversations: { ...s.projectData.conversations, morning: { ...one, blocks: one.blocks.map((b) => (b.kind === 'pose' && b.do === 'take' ? { ...b, picture: 'npc_b' } : b)) } } } }); });
  await settle(400);
  const part = (row, column) => settings().getByRole('button', { name: `Row ${row}, part ${column}` });
  expect('the picture shows its 16 parts; the first of every row is taken', (await settings().locator('.poses button').count()) === 16 && (await settings().locator('.poses button[aria-pressed="true"]').count()) === 4);
  await part(2, 3).click(); await settings().getByLabel('Which row').selectOption('one'); await settle(); await part(4, 2).click(); await settle(200); await shot('41-pose');
  const pose = (await scene('morning')).blocks.find((b) => b.kind === 'pose' && b.do === 'take');
  expect('one part is clicked', pose.picture.startsWith('npc_b') && pose.direction === 8 && pose.column === 2 && (await settings().locator('.poses button[aria-pressed="true"]').count()) === 1 && (await page.locator('.chip.wrong').count()) === 0, pose);
  await settings().getByLabel('How it moves').selectOption('once'); await settle(); expect('a movement takes the whole row', (await settings().locator('.poses button[aria-pressed="true"]').count()) === 4); await settings().getByLabel('How it moves').selectOption('still');

  // ---- the change, everyone, the camera --------------------------------------------------------------------------------------------------------------------------------
  await page.locator('[data-end="scene"]').click(); await step('everyone looks'); await step('vex appears gate'); await step('camera looks at a place'); await chip('?').click(); await settle();
  await settings().getByRole('button', { name: 'Choose where…' }).click(); await settle(300); await shot('42-where');
  const where = page.getByRole('dialog'); const maps = await where.locator('[data-map]').evaluateAll((nodes) => nodes.map((node) => node.getAttribute('data-map')));
  await where.locator('[data-map]:not([data-map="map012"])').first().click(); await settle(300); const box = await where.locator('[data-target-map]').boundingBox(); await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2); await settle(300);
  expect('the camera on another map: marked, and Studio says why', (await page.locator('.chip.wrong').count()) === 1 && /cannot look at another map/.test(await page.locator('.chip.wrong').getAttribute('title')), [maps, await chips()]); await shot('43-camera');
  await page.locator('[data-scene]').press('Escape'); await chip('Doran comes along').click(); await settle(); await shot('44-along');
  expect('"comes along" is a change like others', (await settings().getByLabel('Comes along or stays').inputValue()) === 'join' && (await settings().getByLabel('Who', { exact: true }).inputValue()) === 'doran');
  await page.locator('.chip.wrong').click(); await settle(); await page.locator('[data-scene]').press('Escape');
  await page.evaluate(() => { const s = window.getTestState(); const one = s.projectData.conversations.morning; window.setTestState({ ...s, projectData: { ...s.projectData, conversations: { ...s.projectData.conversations, morning: { ...one, blocks: one.blocks.filter((b) => b.kind !== 'camera' && b.who !== 'vex') } } } }); }); await settle(200);
  await chip('everyone looks').click(); await settle(); await settings().getByRole('button', { name: '▶ Play from here' }).click(); await settle(300);
  const ask = page.getByRole('dialog', { name: 'Where is the scene played?' }); if (await ask.count()) { await ask.locator('[data-map="map012"]').click(); await settle(300); const at = await ask.locator('[data-target-map]').boundingBox(); await page.mouse.click(at.x + at.width * (18.5 / 40), at.y + at.height * (20.5 / 30)); await settle(300); }
  const start = await page.evaluate(() => window.started?.at(-1));
  expect('▶ from a step: the game is told who came along before it', start?.scene.before.stage.map((b) => b.kind).join() === 'walk,pose,pose,effects', start?.scene.before);

  // ---- a line for "Doran is with the player" ----------------------------------------------------------------------------------------------------------------------------
  await page.evaluate((to) => window.go(to), '/world/characters'); await settle(200); await page.locator('[role="button"]', { hasText: 'Doran' }).first().click(); await page.locator('button.tab', { hasText: 'Lines' }).click(); await settle();
  await page.evaluate(() => { const s = window.getTestState(); const d = s.projectData.characters.doran; const line = { ...s.projectData.characters.tomas.lines[0], scene: null, effects: [] };
    window.setTestState({ ...s, projectData: { ...s.projectData, characters: { ...s.projectData.characters, doran: { ...d, lines: [{ ...line, key: 1, text: 1, when: null }, { ...line, key: 2, text: 2, when: { all: [] } }] } } }, projectText: { ...s.projectText, 700005: [['en', 'fr'], ['Doran', ''], ['Not now.', ''], ['Stay close.', '']] } }); }); await settle(200);
  await page.locator('[data-line="2"] [role="button"]').first().click(); await settle(200); await shot('45-line');
  const add = page.locator('[data-line="2"]').getByLabel('Add condition'); if (!(await add.count())) { await page.locator('[data-line="2"]').getByRole('button', { name: /When|Always|only when/i }).first().click().catch(() => undefined); await settle(); }
  await page.getByLabel('Add condition').first().selectOption('with_player'); await settle(); await shot('46-when');
  const when = (await data()).characters.doran.lines.find((line) => line.key === 2).when;
  expect('the When of a line: "this person is with the player"', JSON.stringify(when) === '{"all":[{"kind":"with_player"}]}', when);

  const all = await data(); const out = `${process.env.VERDIA_EXPORT ?? '/tmp/verdia-studio-export'}-along`; await fs.rm(out, { recursive: true, force: true });
  for (const name of ['eventPlacements', 'characters', 'characterTypes', 'events', 'worldStates', 'conversations']) { await fs.mkdir(`${out}/Data/Studio/${name}`, { recursive: true }); for (const [id, one] of Object.entries(all[name] ?? {})) await fs.writeFile(`${out}/Data/Studio/${name}/${id}.json`, JSON.stringify(one)); }
  await fs.writeFile(`${out}/start.json`, JSON.stringify(start)); await fs.writeFile(`${out}/texts.json`, JSON.stringify(Object.fromEntries(Object.entries(all.text).map(([id, rows]) => [id, rows.slice(1).map((r) => r[0])]))));
} catch (e) {
  failed++;
  console.log('FAIL stopped:', e.message.split('\n').slice(0, 6).join(' | '), e.stack?.split('\n').find((r) => r.includes('along.mjs')));
  await shot('failed');
}
await close();
console.log(`${failed} failure(s)`);
process.exit(failed ? 1 : 0);
