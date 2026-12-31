// Crowds (Habitat H3.4) with mouse and keyboard in a real Chromium: "What goes here?" › Crowd, who and how many of each, numbers with a "when", the hours, the picture on
// the map, undo, copies. What Studio saved is written to <export>-crowds for the game (custom/tests/world/crowds_studio.rb plays it).
// Run: node custom/tests/map/crowds.mjs [screenshot folder]   (as run.mjs)
import fs from 'fs/promises';
import path from 'path';
import { openStudio } from './studio.mjs';
const here = path.dirname(new URL(import.meta.url).pathname);
const shots = process.argv[2];
const { browser, url, close } = await openStudio({ store: path.join(here, '../render/tracked_stub.tsx') });

let failed = 0;
const expect = (label, ok, got) => { if (!ok) failed++; console.log(ok ? 'PASS' : 'FAIL', label, ok || got === undefined ? '' : JSON.stringify(got)); };
const page = await browser.newPage({ viewport: { width: 1366, height: 768 } }); // the owner's kind of screen
page.on('pageerror', (e) => { failed++; console.log('FAIL page error:', e.message, e.stack?.split('\n').slice(1, 4).join(' | ')); });
page.on('console', (m) => { if (m.type() === 'error' && !/404/.test(m.text())) { failed++; console.log('FAIL console:', m.text().slice(0, 300)); } });
const settle = (ms = 320) => page.waitForTimeout(ms);
const state = () => page.evaluate(() => { const s = window.getTestState(); return { ...s.projectData, text: s.projectText, ids: s.worldStateIds }; });
const areas = async () => (await state()).eventPlacements.map012.areas;
const crowd = async (at = 0) => (await areas())[at]?.crowd;
const shot = async (name) => shots && page.screenshot({ path: path.join(shots, `${name}.png`) });
const tile = (x, y) => page.evaluate(([tx, ty]) => { const box = document.querySelector('.react-flow__node-picture[data-id="ground"]').getBoundingClientRect(); return { x: box.left + ((tx + 0.5) * box.width) / 40, y: box.top + ((ty + 0.5) * box.height) / 30 }; }, [x, y]);
const clickTile = async (x, y) => { const p = await tile(x, y); await page.mouse.click(p.x, p.y); await settle(); };
const drag = async (from, to) => { const a = await tile(...from), b = await tile(...to); await page.mouse.move(a.x, a.y); await page.mouse.down(); await page.mouse.move(b.x, b.y, { steps: 8 }); await page.mouse.up(); await settle(); };
const card = () => page.locator('[data-card]');
const part = () => card().getByRole('region', { name: 'Crowd' });
const shown = async (area = 'a1') => { const one = page.locator(`[data-crowd="${area}"]`); return (await one.count()) ? Number(await one.getAttribute('data-count')) : 0; };
const set = async (label, value) => { const field = part().getByLabel(label, { exact: true }); if ((await field.evaluate((e) => e.tagName)) === 'SELECT') await field.selectOption(value); else { await field.fill(String(value)); await field.blur(); } await settle(); };
const hour = async (to) => { const slider = page.getByRole('slider', { name: 'Time of the map' }); await slider.focus(); await page.keyboard.press('Home'); for (let i = 0; i < to; i++) await page.keyboard.press('PageUp'); await settle(); };

try {
  await page.goto(`${url}?page=play`); await page.waitForSelector('.react-flow__node'); await settle(500);
  await page.evaluate(() => { const s = window.getTestState(); window.setTestState({ ...s, worldStateIds: { ...s.worldStateIds, clock: { dayMinutes: 120, computerClock: false, start: '08:00', weekday: 1, morning: 7, day: 11, evening: 19, night: 22, coloured: true, stillInScenes: true, inMenu: true } } }); });
  // more kinds of people than the test project has
  await page.evaluate(() => {
    const s = window.getTestState();
    const { old_villager } = s.projectData.characterTypes;
    const type = (id, dbSymbol, sprite) => ({ ...old_villager, id, dbSymbol, csvFileId: 720000 + id - 1, sprites: [sprite] });
    window.setTestState({ ...s, projectText: { ...s.projectText, 720001: [['en', 'fr'], ['Sailor', ''], ['', ''], ['Ahoy.', ''], ['Hm.', '']], 720002: [['en', 'fr'], ['Kid', ''], ['', ''], ['Catch me!', ''], ['Hm.', '']] },
      projectData: { ...s.projectData, characterTypes: { old_villager, sailor: type(2, 'sailor', 'npc_a'), kid: type(3, 'kid', 'npc_c') } } });
  });
  await settle();
  // ---- made with the mouse --------------------------------------------------------------------------------------------------------------------------
  await clickTile(24, 17);
  await shot('80-menu');
  await page.getByRole('dialog', { name: 'What goes here?' }).locator('button.row', { hasText: 'Crowd' }).click(); await settle();
  await drag([4, 14], [27, 26]);
  await shot('81-new');
  expect('"What goes here?" › Crowd, a rectangle: an area with eight people, its card open', (await areas()).length === 1 && (await areas())[0].name === 'crowd' && (await crowd()).numbers[0].count === 8 && (await part().count()) === 1 && (await shown()) === 8, await areas());
  await set('Who', '@sailor');
  await part().getByLabel('Another kind').selectOption('@old_villager'); await settle();
  await part().getByLabel('Another kind').selectOption('@kid'); await settle();
  await part().getByLabel('Old villager: 2 of 5').click(); await settle();
  expect('three kinds, with dots for how many of each', (await crowd()).people.map(({ type, share }) => `${type} ${share}`).join() === '@sailor 3,@old_villager 2,@kid 1' && !(await part().getByLabel('Another kind').count()), await crowd());
  await set('How many', 12);
  expect('twelve of them on the map, in that mix', (await shown()) === 12 && (await page.locator('[data-crowd="a1"] [data-sprite]').evaluateAll((all) => all.filter((one) => one.getAttribute('data-sprite') === 'npc_a').length)) === 6);
  expect('... and in the name of the area', /👥 12/.test(await page.locator('[data-thing="a:map012:a1"]').first().innerText()));
  await set('What the crowd does', 'both');
  await part().getByRole('button', { name: 'Another number, when' }).click(); await settle();
  expect('another number: at night a third of them, before "otherwise"', JSON.stringify((await crowd()).numbers) === JSON.stringify([{ count: 4, when: { kind: 'period', periods: ['night'] } }, { count: 12, when: null }]), (await crowd()).numbers);
  await part().getByRole('button', { name: 'Another number, when' }).click(); await settle();
  await set('How many, 2', 7);
  await page.evaluate(() => {
    const s = window.getTestState();
    const file = s.projectData.eventPlacements.map012;
    const [area] = file.areas;
    window.setTestState({ ...s, projectData: { ...s.projectData, eventPlacements: { ...s.projectData.eventPlacements, map012: { ...file, areas: [{ ...area, crowd: { ...area.crowd, numbers: area.crowd.numbers.map((one, i) => (i === 1 ? { ...one, when: { kind: 'time', range: '18:00-23:30' } } : one)) } }] } } } });
  });
  await settle();
  await shot('82-numbers');
  const blocks = () => part().locator('[data-crowd-block]').evaluateAll((all) => all.map((one) => one.getAttribute('data-crowd-block')).join(' | '));
  const first = await blocks();
  await part().getByLabel('Number 2: earlier').click(); await settle();
  const second = await blocks();
  expect('the hours below show who wins; the order can be changed', first !== second && /18-23.5 7/.test(second), [first, second]);
  await hour(12); const noon = await shown();
  await hour(20); const evening = await shown();
  await hour(2); const night = await shown();
  await shot('83-night');
  expect('the time above the map changes how many are there', noon === 12 && evening === 7 && night === 4, [noon, evening, night]);
  expect('... also on the card', (await part().locator('[data-crowd-now]').getAttribute('data-crowd-now')) === '4');
  await hour(12);

  // ---- with everything else on the map ------------------------------------------------------------------------------------------------------------------
  const everything = async () => { await page.getByRole('button', { name: 'Everything on this map' }).click(); await settle(); };
  await everything();
  const row = page.locator('[data-row="a:map012:a1"]');
  expect('the list on the right says how many', /👥 12/.test(await row.innerText()));
  await row.click(); await settle();
  await page.locator('[data-thing="a:map012:a1"]').first().hover();
  await page.evaluate(() => document.activeElement?.blur());
  await page.keyboard.press('Control+c'); const to = await tile(29, 3); await page.mouse.move(to.x, to.y); await page.keyboard.press('Control+v'); await settle();
  expect('a copy of the area has the same crowd, of its own', (await areas()).length === 2 && JSON.stringify(await crowd(1)) === JSON.stringify(await crowd(0)), (await areas()).length);
  await shot('84-copy');
  await page.keyboard.press('Control+z'); await settle();
  if (!(await row.count())) await everything();
  await row.click(); await settle();
  await part().getByRole('button', { name: 'No crowd' }).click(); await settle();
  const none = await crowd();
  const empty = await shown();
  await page.keyboard.press('Control+z'); await settle();
  expect('"No crowd" takes it out, Ctrl+Z brings it back', none === undefined && empty === 0 && (await shown()) === 12, [none, empty, await shown()]);
  await page.evaluate(() => { const s = window.getTestState(); window.setTestState({ ...s, selectedDataIdentifier: { ...s.selectedDataIdentifier, character: '@kid' } }); window.go('/world/characters'); }); await settle(500);
  await page.getByRole('button', { name: /^Used by/ }).first().click(); await settle(); await shot('85-used');
  expect('a kind of people knows the maps on which it is in a crowd', /Verdale Harbour|map012/.test(await page.locator('body').innerText()));

  // ---- for the game -------------------------------------------------------------------------------------------------------------------------------------
  await page.evaluate(() => window.go('/world/view')); await settle(500);
  const hours = {};
  for (const at of [0, 5, 9, 12, 17, 18, 21, 23]) { await hour(at); hours[at] = await shown(); }
  await hour(12);
  const d = await state();
  const folder = `${process.env.VERDIA_EXPORT ?? '/tmp/verdia-studio-export'}-crowds`;
  await fs.rm(folder, { recursive: true, force: true });
  for (const name of ['eventPlacements', 'characters', 'characterTypes', 'worldStates']) { await fs.mkdir(`${folder}/Data/Studio/${name}`, { recursive: true }); for (const [key, entity] of Object.entries(d[name])) await fs.writeFile(`${folder}/Data/Studio/${name}/${key}.json`, JSON.stringify(entity, null, 2)); }
  await fs.writeFile(`${folder}/Data/Studio/worldStateIds.json`, JSON.stringify(d.ids, null, 2));
  const rect = d.eventPlacements.map012.areas[0].rects[0];
  const tiles = Array.from({ length: rect.w * rect.h }, (_, i) => [rect.x + (i % rect.w), rect.y + Math.floor(i / rect.w)]);
  await fs.writeFile(`${folder}/plan.json`, JSON.stringify({ hours, tiles, full: 12, most: 12, mix: { '@sailor': 6, '@old_villager': 4, '@kid': 2 } }));
} catch (e) {
  failed++;
  console.log('FAIL stopped:', e.message.split('\n').slice(0, 6).join(' | '), e.stack?.split('\n').find((row) => row.includes('crowds.mjs')));
  await shot('failed');
}
await close();
console.log(`${failed} failure(s)`);
process.exit(failed ? 1 : 0);
