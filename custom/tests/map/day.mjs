// Somebody's day (Habitat H3.2b) with mouse and keyboard in a real Chromium: the time above the map, the strip on a card and on the character's page, edges, somewhere
// else for some hours, everybody's day. What Studio saved is written to <export>-day for the game (custom/tests/world/day_studio.rb asks it who is where).
// Run: node custom/tests/map/day.mjs [screenshot folder]   (as run.mjs)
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
const state = () => page.evaluate(() => { const s = window.getTestState(); return { ...s.projectData, text: s.projectText, ids: s.worldStateIds, map: s.selectedDataIdentifier.map, saving: s.savingData.map.size }; });
const places = async (who) => (await state()).characters[who].places;
const said = async (who) => (await places(who)).map(({ key, when }) => `${key} ${when?.range ?? when?.periods?.join() ?? (when ? 'when' : 'always')}`).join(' | ');
const shot = async (name) => shots && page.screenshot({ path: path.join(shots, `${name}.png`) });
const tileAt = (x, y) => page.evaluate(([tx, ty]) => { const box = document.querySelector('.react-flow__node-picture[data-id="ground"]').getBoundingClientRect(); return { x: box.left + ((tx + 0.5) * box.width) / 40, y: box.top + ((ty + 0.5) * box.height) / 30 }; }, [x, y]);
const clickTile = async (x, y) => { const p = await tileAt(x, y); await page.mouse.click(p.x, p.y); await settle(); };
const card = () => page.locator('[data-card]');
const cardId = () => card().getAttribute('data-card');
const isHere = (id) => page.locator(`[data-thing="${id}"]`).first().getAttribute('data-here').then((value) => value === 'true');
const bar = () => page.getByRole('slider', { name: 'Time of the map' });
const now = () => page.getByLabel('Time on the map').innerText().then((text) => text.replace(/^🕗\s*/, '').replace(/\s+/g, ' ').trim());
const dragOn = async (track, from, to, { drop = true, grab } = {}) => {
  const box = await track.boundingBox();
  const at = (minutes) => box.x + (minutes / 1440) * box.width;
  await page.mouse.move(at(from) + (grab ?? 0), box.y + box.height / 2); await page.mouse.down();
  await page.mouse.move((at(from) + at(to)) / 2, box.y + box.height / 2, { steps: 4 }); await page.mouse.move(at(to), box.y + box.height / 2, { steps: 4 });
  if (drop) { await page.mouse.up(); await settle(); }
};
const strip = (scope) => scope.locator('[data-strip]');
const blocks = (scope) => scope.locator('[data-block]').evaluateAll((all) => all.map((one) => `${one.getAttribute('data-block')} ${one.textContent}`).join(' | '));
const day = () => card().getByLabel('Their day', { exact: true }).last();

try {
  await page.goto(`${url}?page=play`); await page.waitForSelector('.react-flow__node'); await settle();
  await page.evaluate(() => { const s = window.getTestState(); window.setTestState({ ...s, worldStateIds: { ...s.worldStateIds, clock: { dayMinutes: 120, computerClock: false, start: '08:00', weekday: 1, morning: 7, day: 11, evening: 19, night: 22, coloured: true, stillInScenes: true, inMenu: true } } }); });
  await settle();
  // ---- the time above the map ------------------------------------------------------------------------------------------------------------------------------------------
  const saving = (await state()).saving;
  expect('it is noon, and Tomas is on the pier', (await now()) === '12:00 day' && (await isHere('c:tomas:p2')) && !(await isHere('c:tomas:p1')), await now());
  await dragOn(bar(), 720, 1380); await shot('60-night');
  expect('dragged to the evening: "23:00 night", and he is somewhere else on the map', (await now()) === '23:00 night' && (await isHere('c:tomas:p1')) && !(await isHere('c:tomas:p2')), await now());
  expect('"As if" says so too', /time: 23:00/.test(await page.getByRole('button', { name: /^As if/ }).innerText()), await page.getByRole('button', { name: /^As if/ }).innerText());
  await bar().focus(); for (const key of ['PageUp', 'ArrowRight', 'Home', 'ArrowRight', 'PageUp']) await page.keyboard.press(key); await settle();
  expect('with the keyboard', (await now()) === '01:15 night', await now());
  await page.getByRole('button', { name: /^As if/ }).click(); await settle();
  await page.getByLabel('time of day', { exact: true }).selectOption('evening'); await settle();
  expect('in "As if" hour and time of day are one: the evening is 20:00', (await now()) === '20:00 evening' && (await page.getByLabel('time', { exact: true }).inputValue()) === '20:00', await now());
  await page.getByLabel('Day on the map').selectOption('0'); await settle();
  expect('the day of the week is one of its facts too', /day: |Sunday/.test(await page.getByRole('button', { name: /^As if/ }).innerText()) || (await page.getByRole('button', { name: /^Back to/ }).isEnabled()));
  if (!(await page.getByRole('button', { name: /^Back to/ }).count())) await page.getByRole('button', { name: /^As if/ }).click();
  await page.getByRole('button', { name: /^Back to/ }).click(); await page.keyboard.press('Escape'); await settle();
  expect('back to a new game; the project was not touched', (await now()) === '12:00 day' && (await page.getByLabel('Day on the map').inputValue()) === '1' && (await state()).saving === saving, [await now(), (await state()).saving, saving]);

  // ---- the strip on the card -------------------------------------------------------------------------------------------------------------------------------------------
  await page.locator('[data-row="c:tomas:p2"]').click(); await settle(500); await shot('61-card');
  expect('his day: the night and what is left of it', /^00:00-07:00 x 6 y 10 \| 07:00-22:00 x 20 y 10 \| 22:00-00:00 x 6 y 10$/.test(await blocks(day())), await blocks(day()));
  expect('a time of day has no edge to drag', (await day().locator('[data-edge]').count()) === 0);
  await day().locator('[data-block="22:00-00:00"]').click(); await settle();
  expect('... and says where it is changed', /changed in its “when”, not by dragging/.test(await day().innerText()), await day().innerText());
  await day().locator('[data-block="07:00-22:00"]').click(); await settle(); await shot('62-chosen');
  expect('two hours from the time on the map are offered', (await day().getByLabel('Somewhere else from').inputValue()) === '12:00' && (await day().getByLabel('Somewhere else to').inputValue()) === '14:00');
  await day().getByLabel('Where', { exact: true }).selectOption('tile'); await day().getByRole('button', { name: 'Pick the tile' }).click(); await settle();
  expect('the map asks for the tile', /Click where Tomas is from 12:00 to 14:00/.test(await page.getByLabel('Pick a tile').innerText())); await shot('63-pick');
  await clickTile(24, 12);
  const added = (await places('tomas'))[1];
  expect('he is there from 12:00 to 14:00: before the place it takes the hours from, behind the night', (await said('tomas')) === 'p1 night | p3 12:00-14:00 | p2 always' && added.x === 24 && added.y === 12 && (await cardId()) === 'c:tomas:p3' && (await isHere('c:tomas:p3')), [await said('tomas'), added, await cardId()]);
  await dragOn(strip(day()), 840, 1020, { drop: false }); await shot('64-drag');
  expect('while one drags the hour is shown, and nothing is changed yet', /17:00/.test(await day().innerText()) && (await said('tomas')).includes('12:00-14:00'), await day().innerText());
  await page.mouse.up(); await settle();
  expect('dropped: until 17:00', (await said('tomas')) === 'p1 night | p3 12:00-17:00 | p2 always', await said('tomas'));
  await dragOn(strip(day()), 1020, 1200, { drop: false }); await page.keyboard.press('Escape'); await page.mouse.up(); await settle();
  expect('Esc leaves it as it was, and the card open', (await said('tomas')).includes('12:00-17:00') && (await cardId()) === 'c:tomas:p3', await said('tomas'));
  await day().locator('[data-edge="720"]').focus(); await page.keyboard.press('PageDown'); await settle(); await page.keyboard.press('ArrowLeft'); await settle();
  expect('edges with the keyboard', (await said('tomas')).includes('10:45-17:00') && (await places('tomas'))[1].x === 24, await said('tomas'));
  await page.getByRole('button', { name: 'Undo', exact: true }).click(); await settle(); const undone = await said('tomas');
  await page.getByRole('button', { name: 'Redo', exact: true }).click(); await settle();
  expect('undo and redo', undone.includes('11:00-17:00') && (await said('tomas')).includes('10:45-17:00'), [undone, await said('tomas')]);
  await day().locator('[data-block]', { hasText: 'x 24 y 12' }).click(); await settle();
  await day().getByLabel('Here from').fill('09:00'); await settle(); await day().getByLabel('Here to').fill('13:20'); await settle();
  expect('exact hours in the fields', (await said('tomas')).includes('09:00-13:20') && (await blocks(day())).includes('09:00-13:20'), await said('tomas'));

  // ---- on a tile -------------------------------------------------------------------------------------------------------------------------------------------------------
  await page.keyboard.press('Escape'); await page.getByRole('button', { name: '‹ Everything on this map' }).click(); await settle();
  await dragOn(bar(), 720, 1080); await clickTile(28, 14);
  const menu = page.getByRole('dialog', { name: 'What goes here?' });
  await menu.locator('button.row', { hasText: 'Person' }).first().click(); await settle(); await menu.locator('button.row', { hasText: 'Lyra' }).first().click(); await settle(); await shot('65-also-here');
  expect('"Also here" begins at the hour on the map', (await menu.getByLabel('Also here from').inputValue()) === '18:00' && (await menu.getByLabel('Also here to').inputValue()) === '22:00');
  await menu.getByLabel('Also here to').fill('02:00'); await menu.getByRole('button', { name: 'Add', exact: true }).click(); await settle();
  expect('Lyra is there from 18:00 to 02:00; the rest of her day is a gap', (await said('lyra')) === 'p1 when | p2 18:00-02:00' && (await blocks(day())).includes('02:00-18:00 nowhere'), [await said('lyra'), await blocks(day())]);
  await day().locator('[data-block="02:00-18:00"]').click(); await settle();
  await day().getByLabel('Where', { exact: true }).selectOption({ label: await day().getByLabel('Where', { exact: true }).locator('option', { hasText: 'x 10 y 6' }).innerText() }); await day().getByRole('button', { name: 'Put them there' }).click(); await settle();
  expect('the gap is filled with one of her places', !(await blocks(day())).includes('nowhere') && (await said('lyra')).endsWith('p3 02:00-18:00'), [await said('lyra'), await blocks(day())]);

  // ---- everybody's day -------------------------------------------------------------------------------------------------------------------------------------------------
  await page.evaluate(() => { // someone in the inn, and Tomas where Lyra is in the evening
    const s = window.getTestState(); const { tomas, lyra } = s.projectData.characters;
    const vex = { ...lyra, id: 3, dbSymbol: 'vex', csvFileId: 700002, places: [{ ...lyra.places[1], key: 'p1', map: 13, x: 3, y: 4, when: null }], nextPlace: 2 };
    const evening = { ...tomas.places[1], key: 'p4', x: 28, y: 14, when: { kind: 'time', range: '20:00-21:00' } };
    window.setTestState({ ...s, projectText: { ...s.projectText, 700002: [['en', 'fr'], ['Vex', ''], ['', '']] }, projectData: { ...s.projectData, characters: { ...s.projectData.characters, vex, tomas: { ...tomas, places: [tomas.places[0], evening, ...tomas.places.slice(1)], nextPlace: 5 } } } });
  }); await settle();
  await page.getByRole('button', { name: /^Everybody’s day/ }).click(); await settle(); await shot('66-everybody');
  const panel = page.getByLabel("Everybody's day", { exact: true });
  const rows = () => panel.locator('[data-day]').evaluateAll((all) => all.map((one) => one.getAttribute('data-day')).join());
  expect('everybody of this map, by name', (await rows()) === 'lyra,tomas', await rows());
  const [timeBox, rowBox] = [await bar().boundingBox(), await strip(panel).first().boundingBox()];
  expect('the hours are below each other', Math.abs(timeBox.x - rowBox.x) < 1 && Math.abs(timeBox.width - rowBox.width) < 1, [timeBox, rowBox]);
  expect('two on one tile are marked, with the hours', /⚠ Tomas 20:00 to 21:00/.test(await panel.locator('[data-day="lyra"]').innerText()) && (await panel.locator('[data-meeting]').count()) === 2, await panel.innerText());
  await panel.getByRole('button', { name: 'Whole game' }).click(); await settle();
  expect('the whole game', (await rows()) === 'lyra,tomas,vex', await rows());
  await dragOn(strip(panel.locator('[data-day="tomas"]')), 540, 480);
  expect('an edge can be dragged here too', (await said('tomas')).includes('08:00-13:20'), await said('tomas'));
  await panel.locator('[data-day="tomas"] [data-block="20:00-21:00"]').click(); await settle(500);
  expect('a click goes there, at that hour', (await cardId()) === 'c:tomas:p4' && (await now()) === '20:00 evening' && (await isHere('c:tomas:p4')), [await cardId(), await now()]);
  await panel.locator('[data-day="vex"] [data-block]').click(); await settle(500); await shot('67-inn');
  expect('... also on another map, and the hour stays', (await state()).map === 'map013' && (await cardId()) === 'c:vex:p1' && (await now()) === '20:00 evening', [(await state()).map, await cardId(), await now()]);
  await page.getByRole('button', { name: /^Everybody’s day/ }).click(); await settle();

  // ---- the character's page ------------------------------------------------------------------------------------------------------------------------------------------
  await page.evaluate((to) => { const s = window.getTestState(); window.setTestState({ ...s, selectedDataIdentifier: { ...s.selectedDataIdentifier, character: 'tomas' } }); window.go(to); }, '/world/characters'); await settle(500);
  await page.getByRole('button', { name: 'Day', exact: true }).click(); await settle();
  const own = page.getByLabel('Their day', { exact: true }).last();
  await own.scrollIntoViewIfNeeded(); await shot('68-page');
  expect('the same strip on his page', (await blocks(own)).includes('20:00-21:00') && (await blocks(own)).includes('08:00-13:20'), await blocks(own));
  await dragOn(strip(own), 800, 900);
  expect('its edges can be dragged', (await said('tomas')).includes('08:00-15:00'), await said('tomas'));
  await own.locator('[data-block="08:00-15:00"]').click(); await settle(); await own.getByRole('button', { name: 'Open this place' }).click(); await settle(600);
  expect('"Open this place": the map with his card', (await page.evaluate(() => window.path())) === '/world/view' && (await state()).map === 'map012' && (await cardId()) === 'c:tomas:p3', [await cardId(), (await state()).map]); await shot('69-back');

  // ---- for the game ----------------------------------------------------------------------------------------------------------------------------------------------------
  const d = await state();
  const folder = `${process.env.VERDIA_EXPORT ?? '/tmp/verdia-studio-export'}-day`;
  await fs.rm(folder, { recursive: true, force: true });
  for (const name of ['eventPlacements', 'characters', 'characterTypes', 'worldStates']) { await fs.mkdir(`${folder}/Data/Studio/${name}`, { recursive: true }); for (const [key, entity] of Object.entries(d[name])) await fs.writeFile(`${folder}/Data/Studio/${name}/${key}.json`, JSON.stringify(entity, null, 2)); }
  await fs.writeFile(`${folder}/Data/Studio/worldStateIds.json`, JSON.stringify(d.ids, null, 2));
  await page.locator('[data-card]').getByRole('button', { name: '‹ Everything on this map' }).click().catch(() => page.getByRole('button', { name: '‹ Everything on this map' }).click()); await settle();
  // who Studio shows on the map at each hour
  const seen = {};
  await bar().focus(); await page.keyboard.press('Home');
  for (let hour = 0; hour < 24; hour++) {
    await settle(60);
    seen[hour] = await page.locator('[data-thing^="c:"][data-here="true"]').evaluateAll((all) => all.map((one) => one.getAttribute('data-thing').slice(2)).sort());
    await page.keyboard.press('PageUp');
  }
  expect('the map at each hour of the day', new Set(Object.values(seen).map((list) => list.join())).size >= 4, seen);
  await fs.writeFile(`${folder}/plan.json`, JSON.stringify({ seen }));
} catch (e) {
  failed++;
  console.log('FAIL stopped:', e.message.split('\n').slice(0, 6).join(' | '), e.stack?.split('\n').find((row) => row.includes('day.mjs')));
  await shot('failed');
}
await close();
console.log(`${failed} failure(s)`);
process.exit(failed ? 1 : 0);
