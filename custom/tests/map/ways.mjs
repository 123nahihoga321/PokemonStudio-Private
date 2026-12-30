// Through doors and over borders (Habitat H3.3) with mouse and keyboard in a real Chromium: how somebody comes to a place on another map, "Goes and comes by" a spot, the
// question "Where somebody is", "Remove this place" in the strip. What Studio saved is written to <export>-ways for the game (custom/tests/world/world_ways_test.rb plays it).
// Run: node custom/tests/map/ways.mjs [screenshot folder]   (as run.mjs)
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
const strip = (scope) => scope.locator('[data-strip]');
const blocks = (scope) => scope.locator('[data-block]').evaluateAll((all) => all.map((one) => `${one.getAttribute('data-block')} ${one.textContent}`).join(' | '));
const day = () => card().getByLabel('Their day', { exact: true }).last();

const picker = () => page.getByRole('dialog', { name: 'Where does it lead?' });
const goTo = async (id, map) => { await page.evaluate(([to, on]) => { const now = window.getTestState(); window.setTestState({ ...now, selectedDataIdentifier: { ...now.selectedDataIdentifier, map: on } }); window.go('/world/view', { state: { open: { id: to } } }); }, [id, map]); await settle(500); };

try {
  await page.goto(`${url}?page=play`); await page.waitForSelector('.react-flow__node'); await settle();
  // a place in the inn for the evening: nothing leads there yet
  await page.evaluate(() => {
    const s = window.getTestState();
    const { tomas, ...others } = s.projectData.characters;
    const evening = { ...tomas.places[1], key: 'p3', map: 13, x: 3, y: 4, when: { all: [{ kind: 'time', range: '18:00-23:00' }] } };
    window.setTestState({ ...s, projectData: { ...s.projectData, characters: { ...others, tomas: { ...tomas, places: [evening, ...tomas.places], nextPlace: 4 } } } });
  });
  await settle();
  await goTo('c:tomas:p3', 'map013');
  const text = () => card().innerText();
  expect('his place in the inn: no way is known, as a note and in words', /No door and no border leads here from their place on Verdale Harbour/.test(await text()) && /from Verdale Harbour: no way is known/.test(await text()), await text()); await shot('70-no-way');
  // a door is all it takes
  await goTo('c:tomas:p2', 'map012');
  await page.keyboard.press('Escape'); await settle();
  await clickTile(8, 1);
  await page.getByRole('dialog').locator('button.row', { hasText: 'Door' }).first().click(); await settle();
  await picker().getByLabel('Search a map').fill('inn'); await page.keyboard.press('Enter'); await settle(500);
  const box = await page.locator('[data-target-map]').boundingBox();
  await page.mouse.click(box.x + (7.5 * box.width) / 15, box.y + (11.5 * box.width) / 15); await settle(500); await shot('71-door');
  const made = (await state()).eventPlacements;
  expect('a door on the map, and the one back', made.map012.placements.some((one) => one.behaviours[0]?.to?.map === 13) && made.map013?.placements[0]?.behaviours[0]?.to?.map === 12, made.map013);
  await goTo('c:tomas:p3', 'map013');
  expect('now the card says how he comes: by the door', (await card().locator('[data-way]').innerText()) === 'from Verdale Harbour: door' && !/No door and no border/.test(await text()), await text()); await shot('72-way');
  // by a spot
  await page.keyboard.press('Escape'); await settle();
  await page.evaluate(() => {
    const s = window.getTestState();
    const inn = s.projectData.eventPlacements.map013;
    window.setTestState({ ...s, projectData: { ...s.projectData, eventPlacements: { ...s.projectData.eventPlacements, map013: { ...inn, spots: [{ key: 's1', name: 'cellar', x: 12, y: 3, direction: 4 }] } } } });
  });
  await goTo('c:tomas:p3', 'map013');
  await card().getByLabel('Goes and comes by').selectOption('s1'); await settle(); await shot('73-spot');
  expect('"Goes and comes by" the cellar', (await places('tomas'))[0].by === 's1' && /appear on “cellar”/.test(await text()) && !(await card().locator('[data-way]').count()), (await places('tomas'))[0]);
  await card().getByLabel('Goes and comes by').selectOption(''); await settle();
  expect('... and by doors again: nothing of it is saved', !('by' in (await places('tomas'))[0]) || (await places('tomas'))[0].by === undefined);
  await card().getByLabel('Comes here').selectOption('unseen'); await settle();
  expect('"only when nobody looks" is there for places on other maps too, and then the way does not matter', (await places('tomas'))[0].comes === 'unseen' && !(await card().locator('[data-way]').count()));
  await card().getByLabel('Comes here').selectOption('walks'); await settle();

  // ---- where somebody is ------------------------------------------------------------------------------------------------------------------------------------------------
  await page.evaluate(() => {
    const s = window.getTestState();
    const harbour = s.projectData.eventPlacements.map012;
    window.setTestState({ ...s, projectData: { ...s.projectData, eventPlacements: { ...s.projectData.eventPlacements, map012: { ...harbour, placements: harbour.placements.map((one) => (one.uid === 2 ? { ...one, here: { all: [] } } : one)) } } } });
  });
  await goTo('p:map012:2', 'map012');
  if (!(await card().getByLabel('Add condition').count())) { await card().getByRole('button', { name: /Here when/ }).first().click(); await settle(); }
  await card().getByLabel('Add condition').first().selectOption('whereabouts'); await settle();
  expect('it asks what is missing', /pick a spot or area/.test(await text()), await text());
  await card().locator('select:has(option[value="tomas"])').last().selectOption('tomas'); await settle();
  await card().getByLabel('Where', { exact: true }).selectOption('map'); await settle();
  await card().getByLabel('Map', { exact: true }).selectOption('13'); await settle(); await shot('74-where');
  const here = (await state()).eventPlacements.map012.placements.find(({ uid }) => uid === 2).here;
  expect('"Tomas is on the map Anchor Inn", saved', JSON.stringify(here).includes('"kind":"whereabouts","at":"map"') && JSON.stringify(here).includes('"map":13') && JSON.stringify(here).includes('"who":"tomas"'), here);
  const shown = () => page.locator('[data-thing="p:map012:2"]').first().getAttribute('data-here');
  await page.keyboard.press('Escape');
  const slider = page.getByRole('slider', { name: 'Time of the map' });
  await slider.focus(); await page.keyboard.press('Home'); for (let i = 0; i < 12; i++) await page.keyboard.press('PageUp'); await settle();
  const noon = await shown();
  for (let i = 0; i < 7; i++) await page.keyboard.press('PageUp'); await settle(); await shot('75-evening');
  expect('the villager is there when Tomas is in the inn: at 19:00, not at noon', noon === 'false' && (await shown()) === 'true', [noon, await shown()]);

  // ---- remove a place in the strip ------------------------------------------------------------------------------------------------------------------------------------------
  await goTo('c:tomas:p2', 'map012');
  await day().locator('[data-block="18:00-23:00"]').click(); await settle(); await shot('76-chosen');
  await day().getByRole('button', { name: 'Remove this place' }).click(); await settle();
  expect('the chosen part of the day is taken out of the list, also from another map; his card stays open', (await said('tomas')) === 'p1 night | p2 always' && (await cardId()) === 'c:tomas:p2' && !/18:00-23:00/.test(await blocks(day())), [await said('tomas'), await cardId()]);
  await page.keyboard.press('Control+z'); await settle();
  expect('Ctrl+Z brings it back', (await places('tomas')).map(({ key }) => key).join() === 'p3,p1,p2', await said('tomas'));
  await page.evaluate((to) => { const s = window.getTestState(); window.setTestState({ ...s, selectedDataIdentifier: { ...s.selectedDataIdentifier, character: 'tomas' } }); window.go(to); }, '/world/characters'); await settle(500);
  await page.getByRole('button', { name: 'Day', exact: true }).click(); await settle();
  const own = page.getByLabel('Their day', { exact: true }).last();
  await own.locator('[data-block="18:00-23:00"]').click(); await settle();
  await own.getByRole('button', { name: 'Remove this place' }).click(); await settle(); await shot('77-ask');
  expect('on the character\'s page, where nothing can be undone, it asks first', (await page.getByText('Take “Anchor Inn” out of the places of Tomas').count()) === 1 && (await places('tomas')).length === 3);
  await page.getByRole('button', { name: 'Cancel', exact: true }).click(); await settle();
  expect('"no": it stays', (await places('tomas')).length === 3);

  // ---- for the game -------------------------------------------------------------------------------------------------------------------------------------------------------
  const d = await state();
  const folder = `${process.env.VERDIA_EXPORT ?? '/tmp/verdia-studio-export'}-ways`;
  await fs.rm(folder, { recursive: true, force: true });
  for (const name of ['eventPlacements', 'characters', 'characterTypes', 'worldStates']) { await fs.mkdir(`${folder}/Data/Studio/${name}`, { recursive: true }); for (const [key, entity] of Object.entries(d[name])) await fs.writeFile(`${folder}/Data/Studio/${name}/${key}.json`, JSON.stringify(entity, null, 2)); }
} catch (e) {
  failed++;
  console.log('FAIL stopped:', e.message.split('\n').slice(0, 6).join(' | '), e.stack?.split('\n').find((row) => row.includes('ways.mjs')));
  await shot('failed');
}
await close();
console.log(`${failed} failure(s)`);
process.exit(failed ? 1 : 0);
