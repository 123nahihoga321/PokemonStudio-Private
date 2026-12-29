// "Meanwhile, somewhere else" (Habitat H5.3d), written with the keyboard and seen on the stage in a real Chromium: another map without the player, another part of
// their own, and back. The game plays 250 such scenes in custom/tests/world/world_elsewhere_test.rb. Run: node custom/tests/scenes/elsewhere.mjs [screenshot folder]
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

const bar = page.getByRole('toolbar', { name: 'Stage' });
const next = async () => { await bar.getByRole('button', { name: 'One step on' }).click(); await settle(500); };
/** Middle of a tile of the stage, in the window */
const tile = (x, y) => page.evaluate(([tx, ty]) => {
  const box = document.querySelector('.react-flow__node-picture[data-id="ground"]').getBoundingClientRect();
  const size = window.getTestState().projectData.maps[document.querySelector('[data-stage-map]').getAttribute('data-stage-map')].tileMetadata;
  return { x: box.left + ((tx + 0.5) * box.width) / size.width, y: box.top + ((ty + 0.5) * box.height) / size.height };
}, [x, y]);
/** Which tile somebody is drawn on */
const on = (key) => page.evaluate((one) => { const node = document.querySelector(`[data-stage="${one}"]`); const [, x, y] = /translate\((-?[\d.]+)px, (-?[\d.]+)px\)/.exec(node?.style.transform ?? '') ?? []; return x === undefined ? null : [x / 32, y / 32]; }, key);
const is = (got, wanted) => JSON.stringify(got) === JSON.stringify(wanted);
const shownMap = () => page.locator('[data-stage-map]').first().getAttribute('data-stage-map');

try {
  await page.goto(`${url}?page=play`); await page.waitForSelector('.react-flow__node'); await settle(300);
  await page.evaluate(() => {
    const s = window.getTestState(); const d = s.projectData; const { places: _, ...plain } = d.characters.lyra;
    const person = (id, dbSymbol, places) => ({ ...plain, id, dbSymbol, csvFileId: 700000 + id, sprite: 'npc_a', lines: [], places });
    const place = (map, x, y) => ({ ...d.characters.tomas.places[1], key: 'p1', map, x, y, direction: 2, when: null });
    window.setTestState({ ...s, projectData: { ...d,
      characters: { ...d.characters, doran: person(5, 'doran', [place(12, 8, 10)]), vex: person(6, 'vex', []), baron: person(7, 'baron', [place(13, 5, 5)]) },
      eventPlacements: { ...d.eventPlacements, map013: { ...d.eventPlacements.map012, id: 13, dbSymbol: 'map013', mapId: 13, csvFileId: 740013, placements: [], areas: [], spots: [{ key: 's1', name: 'table', x: 6, y: 6, direction: 4 }] } } },
      projectText: { ...s.projectText, 700005: [['en', 'fr'], ['Doran', '']], 700006: [['en', 'fr'], ['Vex', '']], 700007: [['en', 'fr'], ['Baron', '']] } });
  });
  await page.evaluate((to) => window.go(to), '/world/scenes'); await settle(300);
  await page.getByLabel('Name of a new scene').fill('the_plan'); await press('Enter');

  // ---- written --------------------------------------------------------------------------------------------------------------------------------------------------------
  await step('doran looks player'); await type('Doran: Sleep well.'); await press('Enter');
  const offered = [await step('meanwhile table'), await step('vex appears table')]; await type('Baron: They suspect nothing.'); await press('Enter'); offered.push(await step('meanwhile')); await step('back to the player from'); await type('Doran: Good morning.'); await settle(700); await shot('90-written');
  expect('"/meanwhile table" and "/meanwhile": what one would type finds it', /Meanwhile, at table/.test(offered[0]) && /Meanwhile, somewhere else/.test(offered[2]), offered);
  let all = (await scene('the_plan')).blocks;
  expect('... the steps', all.map((one) => (one.kind === 'elsewhere' ? one.do : one.kind)).join() === 'turn,line,show,person,line,show,back,line' && is([all[2].to.map, all[2].to.spot, all[2].seconds], [13, 's1', 0.5]), all);
  expect('... one without a place is marked', (await page.locator('.chip.wrong').count()) === 1 && /Choose which place is shown/.test(await page.locator('.chip.wrong').getAttribute('title')), await chips());
  await page.locator('.chip.wrong').click(); await settle(); await settings().getByRole('button', { name: 'Choose where…' }).click(); await settle(300); await shot('91-where');
  const where = page.getByRole('dialog', { name: 'Which place is shown?' });
  expect('the window begins with the map that is shown at this step', (await where.locator('[data-target-map="map013"]').count()) === 1);
  await where.locator('[data-map="map012"]').click(); await settle(300);
  const box = await where.locator('[data-target-map]').boundingBox(); await page.mouse.click(box.x + (30.5 * box.width) / 40, box.y + (20.5 * box.width) / 40); await settle(200);
  await settings().getByLabel('Through black').fill('0'); await press('Tab'); await settings().getByLabel('with the name of the place').check(); await settle(); await shot('92-settings');
  all = (await scene('the_plan')).blocks;
  expect('a tile of another map, a cut, the name of the place', is([all[5].to.map, all[5].to.x, all[5].to.y, all[5].seconds, all[5].name], [12, 30, 20, 0, true]) && (await page.locator('.chip.wrong').count()) === 0, all[5]);
  expect('the settings say what it is not', /no visit/.test(await settings().textContent()));

  // ---- on the stage -------------------------------------------------------------------------------------------------------------------------------------------------------
  await chip('Doran looks at').click(); await settle(); await page.getByRole('button', { name: '▦ Stage' }).click(); await settle(600);
  const ask = page.getByRole('dialog', { name: 'Where is the scene played?' }); if (await ask.count()) await press('Escape');
  if ((await on('player')) === null) { const at = await tile(8, 12); await page.mouse.click(at.x, at.y); await settle(300); }
  const player = await on('player'); expect('it opens on the map of the player', (await shownMap()) === 'map012' && player !== null && (await bar.getByLabel('Meanwhile').count()) === 0, [await shownMap(), player]);
  await next(); await next(); await shot('93-meanwhile');
  expect('"meanwhile": the other map, its people, not the player', (await shownMap()) === 'map013' && is(await on('baron'), [5, 5]) && (await on('player')) === null && (await page.locator('[data-camera="6,6"]').count()) === 1, [await shownMap(), await on('baron')]);
  expect('... the bar says where the player is', /meanwhile; the player is on/.test(await bar.getByLabel('Meanwhile').textContent()), await bar.textContent());
  expect('... the player is not one of those who could come in', !/player/i.test(await page.getByRole('group', { name: 'Not in the picture' }).textContent().catch(() => '')));
  await next(); expect('somebody comes in there', is(await on('vex'), [6, 6]), await on('vex'));
  const [from, to] = [await tile(6, 6), await tile(8, 8)]; await page.mouse.move(from.x, from.y); await page.mouse.down(); await page.mouse.move(from.x + 7, from.y + 2, { steps: 2 }); await page.mouse.move(to.x, to.y, { steps: 6 }); await page.mouse.up(); await settle(200);
  await page.getByRole('menuitem', { name: 'Walks here', exact: true }).click(); await settle(300); all = (await scene('the_plan')).blocks;
  expect('dragged there: a step on that map', all[4].kind === 'walk' && is([all[4].to.at.map, all[4].to.at.x, all[4].to.at.y], [13, 8, 8]), all[4]);
  await next(); expect('words there', /They suspect nothing/.test(await page.locator('.spoken').textContent())); await shot('94-words');
  await next(); expect('another part of the player\'s own map, still without them', (await shownMap()) === 'map012' && (await on('player')) === null && (await on('doran')) !== null && /in another part of it/.test(await bar.getByLabel('Meanwhile').textContent()), [await shownMap(), await on('doran')]); await shot('95-another-part');
  await next(); expect('back: the player on their tile', (await shownMap()) === 'map012' && is(await on('player'), player) && (await bar.getByLabel('Meanwhile').count()) === 0, await on('player')); await shot('96-back');

  // ---- played on the map ------------------------------------------------------------------------------------------------------------------------------------------------------
  await bar.getByRole('button', { name: 'To the start' }).click(); await settle(200); await bar.getByRole('button', { name: 'Play on the map' }).click();
  const seen = []; const began = Date.now();
  while (Date.now() - began < 40000 && (await bar.getByRole('button', { name: 'Stop' }).count())) { seen.push([await shownMap(), (await on('player')) !== null, (await on('vex')) !== null]); await settle(80); }
  const order = seen.map(([map, there]) => `${map}${there ? '+' : ''}`).filter((one, i, list) => one !== list[i - 1]);
  expect('▶ On the map: there and back', is(order, ['map012+', 'map013', 'map012', 'map012+']), order);
  await bar.getByRole('button', { name: '✕ Close' }).click(); await settle(300);

  // ---- from there in the game ----------------------------------------------------------------------------------------------------------------------------------------------------
  await page.locator('.chip', { hasText: 'back to the player' }).click(); await settle(); await settings().getByRole('button', { name: '▶ Play from here' }).click(); await settle(300);
  if (await ask.count()) { await ask.locator('[data-map="map012"]').click(); await settle(300); const map = await ask.locator('[data-target-map]').boundingBox(); await page.mouse.click(map.x + map.width * (18.5 / 40), map.y + map.height * (20.5 / 30)); await settle(300); }
  const start = await page.evaluate(() => window.started?.at(-1));
  expect('▶ Play from here: the game is told what was shown', start?.scene.before.stage.map((one) => one.kind).join() === 'turn,elsewhere,person,walk,elsewhere', start);
} catch (e) {
  failed++;
  console.log('FAIL stopped:', e.message.split('\n').slice(0, 6).join(' | '), e.stack?.split('\n').find((r) => r.includes('elsewhere.mjs')));
  await shot('failed');
}
await close();
console.log(`${failed} failure(s)`);
process.exit(failed ? 1 : 0);
