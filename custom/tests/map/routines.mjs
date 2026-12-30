// What people do where they are (Habitat H3.1) on the map view, with mouse and keyboard in a real Chromium: a round drawn on the map, a stroll in an area,
// poses, how a character comes to a place. What Studio saved is written to <export>-routines for the game (custom/tests/world/routines_studio.rb plays it).
// Run: node custom/tests/map/routines.mjs [screenshot folder]   (as run.mjs)
import fs from 'fs/promises';
import path from 'path';
import { openStudio } from './studio.mjs';
const shots = process.argv[2];
const { browser, url, close } = await openStudio();

let failed = 0;
const expect = (label, ok) => { if (!ok) failed++; console.log(ok ? 'PASS' : 'FAIL', label); };
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
page.on('pageerror', (e) => { failed++; console.log('FAIL page error:', e.message, e.stack?.split('\n').slice(1, 4).join(' | ')); });
page.on('console', (m) => { if (m.type() === 'error' && !/404/.test(m.text())) { failed++; console.log('FAIL console:', m.text().slice(0, 300)); } });
const settle = (ms = 320) => page.waitForTimeout(ms);
const data = () => page.evaluate(() => { const s = window.getTestState(); return { ...s.projectData, text: s.projectText }; });
const placed = async (uid) => (await data()).eventPlacements.map012.placements.find((one) => one.uid === uid);
const tomas = async () => (await data()).characters.tomas.places;
const shot = async (name) => shots && page.screenshot({ path: path.join(shots, `${name}.png`) });
const tile = (x, y) => page.evaluate(([tx, ty]) => {
  const box = document.querySelector('.react-flow__node-picture[data-id="ground"]').getBoundingClientRect();
  return { x: box.left + ((tx + 0.5) * box.width) / 40, y: box.top + ((ty + 0.5) * box.height) / 30 };
}, [x, y]);
const clickTile = async (x, y, options) => { const p = await tile(x, y); await page.mouse.click(p.x, p.y, options); await settle(); };
const dragTile = async (from, to) => { const a = await tile(...from), b = await tile(...to); await page.mouse.move(a.x, a.y); await page.mouse.down(); await page.mouse.move(a.x + 5, a.y + 5, { steps: 3 }); await page.mouse.move(b.x, b.y, { steps: 10 }); await page.mouse.up(); await settle(); };
const press = async (key) => { await page.keyboard.press(key); await settle(); };
const pick = async (label) => { await page.getByRole('dialog', { name: 'What goes here?' }).locator('button.row', { hasText: label }).first().click(); await settle(); };
const card = () => page.locator('[data-card]');
const cardId = async () => ((await card().count()) ? card().getAttribute('data-card') : '');
const does = (what) => card().getByRole('combobox', { name: 'What they do here' }).selectOption(what).then(() => settle());
const stops = async (uid) => (await placed(uid)).activity.stops;
const set = async (label, value) => { const field = card().getByLabel(label, { exact: true }); if (await field.evaluate((e) => e.tagName) === 'SELECT') await field.selectOption(value); else { await field.fill(value); await field.blur(); } await settle(); };
const legs = () => page.evaluate(() => [...document.querySelectorAll('[data-leg]')].map((leg) => ({ closed: leg.getAttribute('data-closed') === 'true', tiles: leg.getAttribute('points').split(' ').map((point) => point.split(',').map((v) => Math.floor(Number(v) / 32))) })));
const problems = async () => (await card().locator('.warn, .muted').allTextContents()).join('\n');

try {
  await page.goto(url);
  await page.waitForSelector('.react-flow__node');
  await settle(700);
  const untouched = JSON.stringify((await placed(1)));
  // ---- a spot to walk to, then a round ----------------------------------------------------------------------------------------------------------------
  await clickTile(20, 16); await pick('Spot'); await set('Name', 'the bench');
  await clickTile(10, 12); await pick('Person'); await pick('Old villager');
  const uid = 3;
  const id = `p:map012:${uid}`;
  expect('who does nothing special has nothing of it in the file', !('activity' in (await placed(uid))) && untouched === JSON.stringify(await placed(1)));
  await does('round'); await shot('r1-round');
  expect('"goes round": their own place is the first stop, and the next clicks are stops', (await stops(uid)).length === 1 && (await stops(uid))[0].home && (await page.getByLabel('Add stops', { exact: true }).count()) === 1);
  await clickTile(15, 12); await clickTile(15, 18); await clickTile(20, 16);
  let s = await stops(uid);
  expect('three clicks, three stops; the one on the spot stays with the spot', s.length === 4 && s[1].x === 15 && s[1].y === 12 && s[2].y === 18 && s[3].spot === 's1' && s[3].x === 20 && (await page.locator('[data-stop]').count()) === 4);
  await shot('r2-stops');
  await press('Escape');
  expect('Esc ends it; the villager is still picked', (await page.getByLabel('Add stops', { exact: true }).count()) === 0 && (await cardId()) === id);
  let ways = await legs();
  expect('the stops are joined by the way they will walk, also from the last to the first', ways.length === 4 && ways.every((way) => !way.closed) && ways[0].tiles.length === 6 && ways[1].tiles.length === 7 && ways[3].tiles.at(-1).join() === '10,12');
  await dragTile([15, 18], [16, 19]);
  s = await stops(uid);
  expect('a stop is dragged: it moves, and whose round it is stays picked', s[2].x === 16 && s[2].y === 19 && (await cardId()) === id && (await legs())[1].tiles.at(-1).join() === '16,19');
  await dragTile([20, 16], [21, 16]);
  s = await stops(uid);
  expect('... dragged off the spot it is on a tile', !s[3].spot && s[3].x === 21);
  await dragTile([21, 16], [20, 16]);
  expect('... and dropped on it it is on the spot again', (await stops(uid))[3].spot === 's1');
  // ---- what they do at a stop -----------------------------------------------------------------------------------------------------------------------------
  await set('Looks, stop 2', '8'); await set('Stays, stop 2', '1 to 2'); await set('Stays, stop 3', '0'); await set('Stays, stop 1', '1'); await set('Stays, stop 4', '2,5');
  await set('How fast', 'walk');
  s = await stops(uid);
  expect('where they look, how long they stay ("1 to 2", "2,5")', s[1].direction === 8 && s[1].stay.join() === '1,2' && s[2].stay.join() === '0,0' && s[3].stay.join() === '2.5,2.5' && (await placed(uid)).activity.pace === 'walk');
  await card().getByLabel('Pose, stop 4').click(); await settle(100);
  await page.evaluate(() => { window.api.chooseFile = window.api.chooseFile; });
  expect('a pose at a stop asks for a picture', (await card().getByText('Picture of the pose').count()) + (await card().getByLabel('Picture of the pose').count()) > 0); await shot('r3-pose');
  await page.evaluate((n) => { const st = window.getTestState(); const file = st.projectData.eventPlacements.map012; window.setTestState({ ...st, projectData: { ...st.projectData, eventPlacements: { ...st.projectData.eventPlacements, map012: { ...file, placements: file.placements.map((p) => p.uid !== n ? p : { ...p, activity: { ...p.activity, stops: p.activity.stops.map((stop, i) => i === 3 ? { ...stop, pose: { picture: 'npc_c', direction: 0, column: 1, motion: 'still', seconds: 1 } } : stop) } }) } } } }); }, uid);
  await settle();
  expect('its 16 parts are shown', (await card().locator('.poses button').count()) === 16);
  await card().getByLabel('Row 3, part 4').click(); await settle(); await set('Which row', 'one'); await card().getByLabel('Row 3, part 4').click(); await settle(); await shot('r4-pose');
  s = await stops(uid);
  expect('a click takes a part of it', s[3].pose.column === 4 && s[3].pose.direction === 6 && s[3].pose.motion === 'still');
  // ---- order, removing, no way ------------------------------------------------------------------------------------------------------------------------------
  await card().getByLabel('Stop 4: earlier').click(); await settle();
  expect('earlier', (await stops(uid)).map((stop) => stop.key).join() === 'home,t1,t3,t2');
  await press('Control+z');
  expect('undone', (await stops(uid)).map((stop) => stop.key).join() === 'home,t1,t2,t3');
  await clickTile(16, 19, { button: 'right' }); await page.getByText('Remove stop 3').click(); await settle();
  expect('right-click a stop removes it', (await stops(uid)).map((stop) => stop.key).join() === 'home,t1,t3'); await press('Control+z');
  await card().getByRole('button', { name: '＋ Add stops on the map' }).click(); await settle(100); await clickTile(25, 1); await press('Escape');
  ways = await legs(); await shot('r5-no-way');
  expect('a stop in a wall: orange, and the card says so', ways[3].closed && (await page.locator('[data-stop="5"]').getAttribute('data-closed')) === 'true' && /No way to stop 5/.test(await problems()) && (await card().locator('[data-stop-row="5"]').textContent()).includes('no way'));
  await card().getByLabel('Remove stop 5').click(); await settle();
  expect('... removed', (await stops(uid)).length === 4 && !/No way/.test(await problems()));
  await set('After the last stop', 'back');
  expect('back the same way: no line from the last to the first', (await legs()).length === 3 && (await placed(uid)).activity.order === 'back');
  await dragTile([10, 12], [10, 14]);
  expect('the villager is moved: his first stop goes with him, the others stay', (await placed(uid)).y === 14 && (await legs())[0].tiles[0].join() === '10,14' && (await stops(uid))[1].y === 12);
  const drawn = (await legs()).map((way) => way.tiles);
  // ---- copy -----------------------------------------------------------------------------------------------------------------------------------------------------
  await press('Control+c'); const to = await tile(25, 20); await page.mouse.move(to.x, to.y); await press('Control+v');
  const copy = await placed(uid + 1);
  expect('a copy has a round of the same shape at its own place', copy.x === 25 && copy.y === 20 && copy.activity.stops[1].x === 30 && copy.activity.stops[1].y === 18 && copy.activity.stops[3].x === 35 && !copy.activity.stops[3].spot && copy.activity.stops[3].pose.column === 4);
  await press('Delete');
  // ---- a stroll -------------------------------------------------------------------------------------------------------------------------------------------------
  await clickTile(4, 24); await pick('Person'); await pick('Old villager');
  const stroller = uid + 2;
  await does('stroll'); await shot('r6-stroll');
  expect('strolls near their place; how far is shown on the map', (await placed(stroller)).activity.within === 4 && (await page.locator('[data-stroll]').count()) === 1);
  await set('Tiles from their place', '2');
  expect('... two tiles', (await placed(stroller)).activity.within === 2);
  await page.getByRole('button', { name: '▦ Area' }).click(); await dragTile([2, 21], [8, 26]); await set('Name', 'the yard');
  await clickTile(4, 24); await set('Where they stroll', 'a2');
  expect('in an area of the map', (await placed(stroller)).activity.area === 'a2' && (await page.locator('[data-stroll]').count()) === 0 && (await cardId()) === `p:map012:${stroller}`);
  await page.getByRole('button', { name: '‹ Everything on this map' }).click(); await page.locator('[data-row="a:map012:a2"]').click(); await settle();
  expect('the area says who strolls in it', /strolls here/.test(await card().textContent()));
  await page.getByRole('button', { name: '‹ Everything on this map' }).click(); await page.locator('[data-row="s:map012:s1"]').click(); await settle();
  expect('the spot says who stops at it', /stops here on a round/.test(await card().textContent()));
  // ---- a named character: a pose, and how he comes ----------------------------------------------------------------------------------------------------------------
  await clickTile(30, 10); await pick('Person'); await pick('Tomas');
  expect('one place: nothing about how he comes', (await card().getByLabel('Comes here').count()) === 0);
  await does('pose');
  expect('a pose without a picture is told', /pose without a picture/.test(await problems()));
  await page.evaluate(() => { const st = window.getTestState(); const one = st.projectData.characters.tomas; window.setTestState({ ...st, projectData: { ...st.projectData, characters: { ...st.projectData.characters, tomas: { ...one, places: one.places.map((p) => ({ ...p, activity: { kind: 'pose', pose: { ...p.activity.pose, picture: 'npc_b', direction: 8, column: 2 } } })) } } } }); });
  await settle();
  expect('on the map he is seen in it', (await page.locator('[data-thing="c:tomas:p1"] .sprite').getAttribute('data-sprite')) === 'npc_b');
  await card().getByRole('button', { name: '＋ Another place, when…' }).click(); await settle();
  expect('a second place on this map: he walks there', (await card().getByLabel('Comes here').inputValue()) === 'walks' && !('comes' in (await tomas())[0]));
  await set('Comes here', 'unseen');
  expect('... or only when nobody looks', (await tomas())[0].comes === 'unseen'); await shot('r7-comes');
  await set('Comes here', 'walks');
  expect('... and back: nothing is left in the file', (await tomas())[0].comes === undefined);
  // when the bridge is repaired
  await page.evaluate(() => { const st = window.getTestState(); const one = st.projectData.characters.tomas; window.setTestState({ ...st, projectData: { ...st.projectData, characters: { ...st.projectData.characters, tomas: { ...one, places: one.places.map((p, i) => i ? p : { ...p, x: 34, y: 14, when: { kind: 'state', uid: 1, op: 'is', value: true }, activity: { kind: 'stroll', area: '', within: 1, pace: 'walk' } }) } } } }); });
  await settle();
  // ---- older ways, and an event graph ---------------------------------------------------------------------------------------------------------------------------------
  await clickTile(24, 22); await pick('Person'); await pick('Old villager');
  const older = uid + 3;
  await does('wander'); await does('round');
  expect('what they do now replaces an older way of moving', (await placed(older)).movement.moveType === 0 && (await placed(older)).activity.kind === 'round'); await press('Escape');
  expect('one stop only: told', /only one stop/.test(await problems()));
  await does('look');
  expect('... and back to an older way', (await placed(older)).activity === undefined && (await placed(older)).movement.moveType === 3);
  await does('stroll');
  await card().getByRole('button', { name: 'Open full editor' }).click(); await settle();
  expect('"Open full editor": he goes on strolling', !!(await placed(older)).event && (await placed(older)).activity.kind === 'stroll');

  const d = await data();
  const folder = `${process.env.VERDIA_EXPORT ?? '/tmp/verdia-studio-export'}-routines`;
  await fs.rm(folder, { recursive: true, force: true });
  for (const name of ['eventPlacements', 'characters', 'characterTypes', 'events', 'worldStates']) { await fs.mkdir(`${folder}/Data/Studio/${name}`, { recursive: true }); for (const [key, entity] of Object.entries(d[name])) await fs.writeFile(`${folder}/Data/Studio/${name}/${key}.json`, JSON.stringify(entity, null, 2)); }
  await fs.writeFile(`${folder}/plan.json`, JSON.stringify({ round: uid, stroller, older, legs: drawn }));
} catch (e) {
  failed++;
  console.log('FAIL stopped:', e.message.split('\n').slice(0, 6).join(' | '), e.stack?.split('\n').find((row) => row.includes('routines.mjs')));
  await shot('failed');
}
await close();
console.log(`${failed} failure(s)`);
process.exit(failed ? 1 : 0);
