// The stage (Habitat H5.3) with the mouse in a real Chromium: a scene is opened on the map, looked at step by step, arranged by dragging, played there, closed again;
// nobody's place on the map has changed. Saved to <export>-arrange; custom/tests/world/arrange_studio.rb plays it in the game's code.
// One-time: npm i --no-save esbuild playwright    Run: node custom/tests/scenes/arrange.mjs [screenshot folder]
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
const settle = (ms = 80) => page.waitForTimeout(ms);
const shot = async (name) => shots && page.screenshot({ path: path.join(shots, `${name}.png`) });
const data = () => page.evaluate(() => { const s = window.getTestState(); return { ...s.projectData, text: s.projectText, map: s.selectedDataIdentifier.map }; });
const blocks = async (name = 'the_arrest') => (await data()).conversations[name].blocks;
const press = async (...keys) => { for (const key of keys) await page.keyboard.press(key); await settle(60); };
const bar = page.getByRole('toolbar', { name: 'Stage' });
const stepNumber = () => bar.getByLabel('Step', { exact: true }).textContent();
const next = async () => { await bar.getByRole('button', { name: 'One step on' }).click(); await settle(320); };
const back = async () => { await bar.getByRole('button', { name: 'One step back' }).click(); await settle(120); };
/** Middle of a tile of the stage, in the window */
const tile = (x, y) => page.evaluate(([tx, ty]) => {
  const box = document.querySelector('.react-flow__node-picture[data-id="ground"]').getBoundingClientRect();
  const map = document.querySelector('[data-stage-map]').getAttribute('data-stage-map');
  const size = window.getTestState().projectData.maps[map].tileMetadata;
  return { x: box.left + ((tx + 0.5) * box.width) / size.width, y: box.top + ((ty + 0.5) * box.height) / size.height };
}, [x, y]);
const drag = async (from, to, steps = 8) => { await page.mouse.move(from.x, from.y); await page.mouse.down(); await page.mouse.move(from.x + 7, from.y + 2, { steps: 2 }); await page.mouse.move(to.x, to.y, { steps }); await page.mouse.up(); await settle(150); };
const dragTile = async (from, to) => drag(await tile(...from), await tile(...to));
const middle = async (selector) => { const box = await page.locator(selector).first().boundingBox(); return { x: box.x + box.width / 2, y: box.y + box.height / 2 }; };
const click = async (x, y) => { const at = await tile(x, y); await page.mouse.click(at.x, at.y); await settle(120); };
const item = async (name) => { await page.getByRole('menuitem', { name, exact: true }).click(); await settle(200); };
/** Which tile somebody is drawn on */
const on = (key) => page.evaluate((one) => { const node = document.querySelector(`[data-stage="${one}"]`); const [, x, y] = /translate\((-?[\d.]+)px, (-?[\d.]+)px\)/.exec(node?.style.transform ?? '') ?? []; return x === undefined ? null : [x / 32, y / 32]; }, key);
const is = (got, wanted) => JSON.stringify(got) === JSON.stringify(wanted);

try {
  await page.goto(`${url}?page=play`); await page.waitForSelector('.react-flow__node'); await settle(300);
  // the yard of the other tests, and the arrest as somebody wrote it who did not look at a map yet
  await page.evaluate(() => {
    const s = window.getTestState(); const d = s.projectData; const { places: _, ...plain } = d.characters.lyra;
    const person = (id, dbSymbol, sprite, places) => ({ ...plain, id, dbSymbol, csvFileId: 700000 + id, sprite, lines: [], places });
    const place = { ...d.characters.tomas.places[1], key: 'p1', x: 8, y: 10, direction: 2, when: null };
    const map = d.maps.map012; const layerData = map.tileMetadata.layerData.map((layers, i) => { const x = i % 40, y = Math.floor(i / 40); return y === 12 && x >= 4 && x <= 14 ? [1] : layers; });
    const at = (x, y, spot = '') => ({ kind: 'place', at: { map: 12, x, y, direction: 0, door: 0, spot } });
    const line = (id, character, text) => ({ id, kind: 'line', speaker: { type: 'character', character }, emotion: '', text, side: '', effects: [] });
    const walk = (id, who, to) => ({ id, kind: 'walk', who, to, pace: 'walk', look: null, wait: true });
    const scene = { klass: 'Conversation', id: 1, dbSymbol: 'the_arrest', csvFileId: 600001, path: '', tags: [], character: 'doran', notes: '', nextTextId: 8, nextBlockId: 20, cast: [{ key: 'guard', name: 'Guard', look: { type: 'old_villager' } }], blocks: [
      line('b1', 'doran', 1), { id: 'b2', kind: 'person', do: 'appear', who: 'vex', to: at(24, 16, 's1'), direction: 0, seconds: 0 }, walk('b3', 'vex', { kind: 'person', who: 'doran', side: 'any' }), line('b4', 'vex', 2),
      { id: 'b5', kind: 'choice', options: [{ text: 3, effects: [], blocks: [walk('b6', 'doran', at(8, 14)), { id: 'b7', kind: 'screen', do: 'tone', seconds: 0.5, wait: true, color: [-85, -85, -20, 0] }] }, { text: 4, effects: [], blocks: [walk('b8', 'doran', { kind: 'behind', who: 'vex' }), walk('b9', 'vex', { kind: 'out' }), { id: 'b10', kind: 'effects', effects: [{ kind: 'give_item', item: 'potion', count: 1 }] }] }] },
      line('b11', 'doran', 5),
    ] };
    window.setTestState({ ...s, projectData: { ...d,
      maps: { ...d.maps, map012: { ...map, tileMetadata: { ...map.tileMetadata, layerData } } },
      characters: { ...d.characters, doran: person(5, 'doran', 'npc_a', [place]), vex: person(6, 'vex', 'npc_c', []) }, conversations: { ...d.conversations, the_arrest: scene },
      eventPlacements: { ...d.eventPlacements, map012: { ...d.eventPlacements.map012, spots: [{ key: 's1', name: 'gate', x: 24, y: 16, direction: 4 }] } } },
      selectedDataIdentifier: { ...s.selectedDataIdentifier, conversation: 'the_arrest', map: 'map013' },
      projectText: { ...s.projectText, 600001: [['en', 'fr'], ['', ''], ['You are late.', ''], ['Doran. Come with us, please.', ''], ['Run', ''], ['I will come', ''], ['Nobody saw anything.', ''], ['', ''], ['', '']], 700005: [['en', 'fr'], ['Doran', '']], 700006: [['en', 'fr'], ['Vex', '']] } });
  });
  const before = JSON.stringify([(await data()).characters, (await data()).eventPlacements]);

  // ---- from the page of the scene -------------------------------------------------------------------------------------------------------------------------------
  await page.evaluate((to) => window.go(to), '/world/scenes'); await settle(300);
  await page.locator('.chip', { hasText: 'Vex → Doran' }).first().click(); await settle();
  await page.getByRole('button', { name: '▦ Stage' }).click(); await settle(500); await shot('60-stage');
  expect('it opens on the map the scene is on, at the step that was chosen', (await page.locator('[data-stage-map="map012"]').count()) === 1 && (await stepNumber()).trim() === '3 / 9' || (await stepNumber()).trim() === '3 / 8', await stepNumber());
  expect('the picture of the map, everybody on it, the page of the scene at the side', (await page.locator('[data-stage]').count()) >= 4 && (await page.locator('[data-scene="the_arrest"] textarea').count()) >= 3);
  expect('whoever walks stands where the way begins; the way, its end and how long it takes', is(await on('vex'), [24, 16]) && (await page.locator('.way').count()) === 1 && (await page.locator('[data-way-end]').count()) === 1 && /^\d+(\.\d)? s$/.test(await page.locator('.seconds').textContent()), [await on('vex'), await page.locator('.seconds').textContent().catch(() => '')]);

  // ---- step by step ------------------------------------------------------------------------------------------------------------------------------------------------
  await next();
  const beside = await on('vex');
  expect('the next step: he is there, and says it', Math.abs(beside[0] - 8) + Math.abs(beside[1] - 10) === 1 && /Come with us/.test(await page.locator('.spoken').textContent()) && /Vex/.test(await page.locator('.spoken').textContent()), beside); await shot('61-words');
  await next(); expect('the question, with its answers', /Run/.test(await page.locator('.spoken').textContent()) && /I will come/.test(await page.locator('.spoken').first().textContent()));
  await bar.getByRole('button', { name: 'To the start' }).click(); await settle(120);
  expect('the start: only who is there by himself; Vex is "not here"', is(await on('doran'), [8, 10]) && (await on('vex')) === null && (await page.getByRole('group', { name: 'Not in the picture' }).getByRole('button', { name: 'Vex' }).count()) === 1 && (await stepNumber()) === 'start');
  await page.getByLabel('The answer').selectOption({ label: 'I will come' }); await settle(120);
  for (let i = 0; i < 9; i++) if (await bar.getByRole("button", { name: "One step on" }).isEnabled()) await next(); await shot('62-other-answer');
  expect('"assuming" another answer plays its steps: at the end both are gone', (await on('vex')) === null && (await on('doran')) === null, [await stepNumber(), await on('doran'), await on('vex')]);
  await back(); expect('what a step gives is only told', /potion/i.test(await page.locator('.told').textContent()), await page.locator('.told').textContent().catch(() => ''));
  await page.locator('.chip', { hasText: 'Doran → 8, 14' }).first().click().catch(() => {}); await settle(100);
  if (!(await page.locator('.chip.picked', { hasText: 'Doran → 8, 14' }).count())) { await page.locator('.tabs button', { hasText: 'Run' }).click(); await settle(100); await page.locator('.chip', { hasText: 'Doran → 8, 14' }).first().click(); await settle(120); }
  expect('a step of the first answer is chosen on the page: the map takes that answer', (await page.getByLabel('The answer').inputValue()) === '0' && is(await on('doran'), [8, 10]) && (await page.locator('[data-way-end]').count()) === 1); await shot('63-way');

  // ---- arranged with the mouse: another way for him -------------------------------------------------------------------------------------------------------------------
  const walk = async () => (await blocks())[4].options[0].blocks[0];
  await drag(await middle('[data-way-end]'), await tile(12, 15));
  expect('the end of the way is dragged: the step ends there now', is([(await walk()).to.at.x, (await walk()).to.at.y], [12, 15]), (await walk()).to);
  const tiles = await page.locator('.way').first().getAttribute('points'); const points = tiles.split(' ').map((p) => p.split(',').map((v) => Number(v) / 32 - 0.5));
  const some = points[Math.floor(points.length / 2)]; await drag(await tile(...some), await tile(18, 11));
  expect('its middle is pulled over a tile: it goes through there', is((await walk()).via, [{ map: 12, x: 18, y: 11 }]) && (await page.locator('.way').first().getAttribute('points')).split(' ').includes(`${18.5 * 32},${11.5 * 32}`) && (await page.locator('[data-bend]').count()) === 1, (await walk()).via); await shot('64-bent');
  await drag(await middle('[data-bend]'), await tile(17, 10)); expect('... the bend can be moved', is((await walk()).via, [{ map: 12, x: 17, y: 10 }]), (await walk()).via);
  await page.keyboard.press('Control+z'); await settle(150); expect('... Ctrl+Z takes it back', is((await walk()).via, [{ map: 12, x: 18, y: 11 }]), (await walk()).via);
  const dot = await middle('[data-bend]'); await page.mouse.click(dot.x, dot.y); await settle(150); expect('... a click takes it away, and nothing of it stays in the file', !('via' in (await walk())) || (await walk()).via === undefined, await walk());
  await page.keyboard.press('Control+z'); await settle(150);

  const settings = page.getByRole('region', { name: 'Settings of the step' }); await page.locator('.chip', { hasText: 'Doran → 12, 15' }).first().click(); await settle(100);
  const told = await settings.textContent(); const shown = await page.locator('.seconds').textContent();
  expect('the settings of the walk know the bend, and say the same time as the map', /through 18, 11/.test(told) && told.includes(`about ${shown}`), [told, shown]);

  // ---- somebody is dragged, somebody appears -----------------------------------------------------------------------------------------------------------------------------
  await bar.getByRole('button', { name: 'To the start' }).click(); await settle(100); await next(); await next();
  await dragTile([24, 16], [20, 18]); await shot('65-menu');
  await item('Runs here'); let all = await blocks();
  expect('Vex is dragged: "runs here" is a new step behind the chosen one', all[2].kind === 'walk' && all[2].who === 'vex' && all[2].pace === 'run' && is([all[2].to.at.x, all[2].to.at.y], [20, 18]) && all[3].id === 'b3' && /^3 /.test(await stepNumber()), all.map(({ id, kind }) => [id, kind]));
  await page.getByRole('group', { name: 'Not in the picture' }).getByRole('button', { name: 'Guard' }).click(); await settle(); await click(22, 14); await shot('66-guard');
  await item('Guard: appears here'); all = await blocks();
  expect('somebody who is not here is clicked, then a tile: they appear', all[3].kind === 'person' && all[3].who === '+guard' && is([all[3].to.at.x, all[3].to.at.y], [22, 14]) && is(await on("+guard"), [22, 14]), all[3]);
  await page.keyboard.press('Escape'); await settle(60);
  await drag(await tile(22, 14), await tile(20, 18)); await item('Walks behind Vex, while they walk'); all = await blocks();
  expect('dragged onto somebody: to them, behind them, at them', all[4].kind === 'walk' && is(all[4].to, { kind: 'behind', who: 'vex' }) && all[4].wait === false, all[4]);
  await click(22, 12); await item('The camera looks here').catch(() => {}); all = await blocks();
  expect('the camera looks at a tile', all[5].kind === 'camera' && all[5].do === 'go' && is([all[5].to.at.x, all[5].to.at.y], [22, 12]) && (await page.locator('[data-camera="22,12"]').count()) === 1, all[5]); await shot('67-camera');
  const handle = await middle('.frame-handle'); const [a, b] = [await tile(22, 12), await tile(19, 13)]; await drag(handle, { x: handle.x + b.x - a.x, y: handle.y + b.y - a.y }); all = await blocks();
  expect('... its frame is dragged: the same step looks there', all[5].kind === 'camera' && is([all[5].to.at.x, all[5].to.at.y], [19, 13]) && all[6].id === 'b3', all[5].to);
  expect('nobody has another place on the map', JSON.stringify([(await data()).characters, (await data()).eventPlacements]) === before);

  // ---- played on the map ----------------------------------------------------------------------------------------------------------------------------------------------------
  await bar.getByRole('button', { name: 'To the start' }).click(); await settle(100);
  await bar.getByRole('button', { name: 'Play on the map' }).click(); const seen = []; const began = Date.now();
  while (Date.now() - began < 40000 && (await bar.getByRole('button', { name: 'Stop' }).count())) { seen.push([await on('vex'), await page.evaluate(() => document.querySelector('.spoken')?.textContent ?? '')]); if (seen.length === 40) await shot('68-playing'); await settle(60); }
  const between = seen.filter(([vex]) => vex && (vex[0] % 1 || vex[1] % 1)).length;
  expect('▶ On the map: he walks between the tiles, the words are said, it ends', between > 10 && seen.some(([, words]) => /Come with us/.test(words ?? '')) && seen.some(([, words]) => /You are late/.test(words ?? '')) && !(await bar.getByRole('button', { name: 'Stop' }).count()), [seen.length, between]);
  const done = await stepNumber(); expect('... at the last step', /^(\d+) \/ \1$/.test(done.trim()), done); await shot('69-end');
  await bar.getByRole('button', { name: 'To the start' }).click(); await bar.getByRole('button', { name: 'Play on the map' }).click(); await settle(400); await press('Escape');
  expect('Esc stops it, and does not close the stage', (await bar.count()) === 1 && !(await bar.getByRole('button', { name: 'Stop' }).count()));

  // ---- words are written there too, and back ----------------------------------------------------------------------------------------------------------------------------------
  await page.locator('[data-scene] textarea[data-words="b1"]').click(); await press('Control+a'); await page.keyboard.type('You are very late.'); await settle(900);
  expect('words are written at the side and show on the map', /You are very late\./.test(await page.locator('.spoken').textContent()), await page.locator('.spoken').textContent().catch(() => ''));
  await page.locator('.chip', { hasText: 'Vex → Doran' }).first().click(); await settle(100);
  await bar.getByRole('button', { name: '✕ Close' }).click(); await settle(400);
  expect('closed: back on the page of the scene, at the same step; the map view is where it was', (await page.evaluate(() => window.path())) === '/world/scenes' && (await page.locator('.chip.picked', { hasText: 'Vex → Doran' }).count()) === 1 && (await data()).map === 'map013', [await page.evaluate(() => window.path()), (await data()).map]);

  // ---- a scene inside a line, opened from the card on the map; another map in the middle of it --------------------------------------------------------------------------------------
  await page.evaluate(() => {
    const s = window.getTestState(); const d = s.projectData; const at = (map, x, y) => ({ map, x, y, direction: 0, door: 0, spot: '' });
    const blocks = [{ id: 'b1', kind: 'walk', who: 'this', to: { kind: 'steps', direction: 2, count: 1 }, pace: 'walk', look: null, wait: true }, { id: 'b2', kind: 'go_to', to: at(13, 5, 5) }, { id: 'b3', kind: 'walk', who: 'player', to: { kind: 'place', at: at(13, 9, 8) }, pace: 'walk', look: null, wait: true }];
    const long = Array.from({ length: 200 }, (_, i) => ({ id: `b${i + 1}`, kind: 'walk', who: i % 2 ? 'doran' : 'player', to: { kind: 'place', at: at(12, 3 + (i % 30), 14 + (i % 7)) }, pace: 'walk', look: null, wait: true }));
    window.setTestState({ ...s, selectedDataIdentifier: { ...s.selectedDataIdentifier, map: 'map012', conversation: 'long' }, projectData: { ...d,
      conversations: { ...d.conversations, long: { ...d.conversations.the_arrest, id: 2, dbSymbol: 'long', csvFileId: 600002, cast: undefined, blocks: long, nextBlockId: 300 } },
      characters: { ...d.characters, tomas: { ...d.characters.tomas, lines: d.characters.tomas.lines.map((line) => ({ ...line, scene: { blocks, nextBlockId: 4 } })) } } } });
  });
  await page.evaluate((to) => window.go(to), '/world/view'); await settle(600);
  await page.locator('[data-row]', { hasText: 'Tomas' }).last().click(); await settle(200);
  await page.locator('[data-lines="tomas"] [data-line], [data-lines="tomas"] [role="button"]').first().click(); await settle(300); await shot('70-card');
  await page.getByRole('button', { name: '▦ Stage' }).first().click(); await settle(600); await shot('71-line');
  expect('a line: the scene of its card, with whoever says it', /a line of Tomas/.test(await bar.textContent()) && (await on('tomas')) !== null && (await page.locator('[data-scene]').count()) === 1, await bar.textContent());
  await next(); await next(); await settle(400);
  expect('"Go to": the stage is on the other map', (await page.locator('[data-stage-map="map013"]').count()) === 1 && is(await on('player'), [5, 5]) && (await on('tomas')) === null, [await stepNumber(), await on('player')]); await shot('72-other-map');
  await next(); await press('Escape'); await settle(300); await shot('73-back');
  expect('Esc closes it: the map view, on its map, with the card one came from', (await bar.count()) === 0 && (await data()).map === 'map012' && (await page.locator('[data-lines="tomas"]').count()) === 1, (await data()).map);

  // ---- a long scene stays quick --------------------------------------------------------------------------------------------------------------------------------------------------------
  await page.evaluate((to) => window.go(to), '/world/scenes'); await settle(300);
  await page.getByRole('button', { name: '▦ Stage' }).click(); await settle(1000);
  const times = [];
  for (let i = 0; i < 12; i++) times.push(await page.evaluate(() => new Promise((done) => { const from = performance.now(); document.querySelector('[aria-label="One step on"]').click(); requestAnimationFrame(() => setTimeout(() => done(performance.now() - from))); })));
  await page.locator('.chip').nth(12).click(); await settle(200);
  const typical = times.sort((a, b) => a - b)[6]; console.log(`     200 steps: the next one is shown in ${typical.toFixed(0)} ms (slowest ${times[11].toFixed(0)})`);
  expect('a step of a scene of 200 is shown in under 100 ms here', typical < 100, times);
  const change = [];
  for (let i = 0; i < 5; i++) change.push(await page.evaluate((pace) => new Promise((done) => { const field = document.querySelector('[aria-label="How fast"]'); const from = performance.now(); Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(field, pace); field.dispatchEvent(new Event('change', { bubbles: true })); requestAnimationFrame(() => setTimeout(() => done(performance.now() - from))); }), i % 2 ? 'walk' : 'run'));
  console.log(`     ... a changed step in ${change.sort((a, b) => a - b)[2].toFixed(0)} ms`); expect('... and a change under 200 ms', change[2] < 200, change);
  await bar.getByRole('button', { name: 'Play on the map' }).click(); await settle(300);
  const frames = await page.evaluate(() => new Promise((done) => { let n = 0; const from = performance.now(); const tick = () => (performance.now() - from > 1500 ? done(n / 1.5) : (n++, requestAnimationFrame(tick))); requestAnimationFrame(tick); }));
  console.log(`     played: ${frames.toFixed(0)} pictures a second`); expect('... and played smoothly', frames > 30, frames);
  await press('Escape'); await bar.getByRole('button', { name: '✕ Close' }).click(); await settle(200);

  const saved = await data(); const out = `${process.env.VERDIA_EXPORT ?? '/tmp/verdia-studio-export'}-arrange`; await fs.rm(out, { recursive: true, force: true });
  for (const name of ['eventPlacements', 'characters', 'characterTypes', 'events', 'worldStates', 'conversations']) { await fs.mkdir(`${out}/Data/Studio/${name}`, { recursive: true }); for (const [id, one] of Object.entries(saved[name] ?? {})) await fs.writeFile(`${out}/Data/Studio/${name}/${id}.json`, JSON.stringify(one)); }
  await fs.writeFile(`${out}/texts.json`, JSON.stringify(Object.fromEntries(Object.entries(saved.text).map(([id, rows]) => [id, rows.slice(1).map((r) => r[0])]))));
} catch (e) {
  failed++;
  console.log('FAIL stopped:', e.message.split('\n').slice(0, 6).join(' | '), e.stack?.split('\n').find((r) => r.includes('arrange.mjs')));
  await shot('failed');
}
await close();
console.log(`${failed} failure(s)`);
process.exit(failed ? 1 : 0);
