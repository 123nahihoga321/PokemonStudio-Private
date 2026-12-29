// "Try every start" (Habitat H5.3c) with the mouse in a real Chromium: a talk that works from two sides only, seen on the map, repaired with one click; an area, one of
// whose tiles does not work; the start of ▶ Play. Run: node custom/tests/scenes/every.mjs [screenshot folder]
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

const every = page.getByRole('region', { name: 'Every start' });
const ready = async () => { for (let i = 0; i < 80; i++) { await settle(100); if ((await every.getAttribute('aria-busy')) === 'false') return; } };
const states = () => page.evaluate(() => Object.fromEntries([...document.querySelectorAll('[data-start]')].map((one) => [one.getAttribute('data-tile'), ['bad', 'fine', 'open'].find((name) => one.classList.contains(name)) + (one.classList.contains('current') ? '*' : '')])));
const status = async () => (await every.getByRole('status').textContent()).trim();

try {
  await page.goto(`${url}?page=play`); await page.waitForSelector('.react-flow__node'); await settle(300);
  await page.evaluate(() => {
    const s = window.getTestState(); const d = s.projectData; const { places: _, ...plain } = d.characters.lyra;
    const person = (id, dbSymbol, sprite, places, lines = []) => ({ ...plain, id, dbSymbol, csvFileId: 700000 + id, sprite, lines, places });
    const place = (x, y) => ({ ...d.characters.tomas.places[1], key: 'p1', x, y, direction: 2, when: null });
    const map = d.maps.map012; const layerData = map.tileMetadata.layerData.map((layers, i) => { const x = i % 40, y = Math.floor(i / 40); return (y === 12 && x >= 4 && x <= 14) || (x === 27 && y === 16) ? [1] : layers; });
    const at = (x, y) => ({ kind: 'place', at: { map: 12, x, y, direction: 0, door: 0, spot: '' } });
    const line = (id, character, text) => ({ id, kind: 'line', speaker: { type: 'character', character }, emotion: '', text, side: '', effects: [] });
    const walk = (id, who, to) => ({ id, kind: 'walk', who, to, pace: 'walk', look: null, wait: true });
    const scene = (id, dbSymbol, blocks) => ({ klass: 'Conversation', id, dbSymbol, csvFileId: 600000 + id, path: '', tags: [], character: 'doran', notes: '', nextTextId: 8, nextBlockId: 20, blocks });
    const talk = { ...d.characters.tomas.lines[0], key: 1, when: null, then: [], scene: { conversation: 'the_talk' } };
    const start = { uid: 900, key: 'yard_scene', label: 'Yard', type: 'situation', scope: 'global', default: false, description: '', tags: [], when: { all: [{ kind: 'inside', place: 'map012.a7' }] }, then: [], repeat: 'once', scene: 'the_yard' };
    window.setTestState({ ...s, projectData: { ...d,
      maps: { ...d.maps, map012: { ...map, tileMetadata: { ...map.tileMetadata, layerData } } },
      worldStates: { ...d.worldStates, scene_starts: { klass: 'StateGroup', id: 90, dbSymbol: 'scene_starts', path: '', description: '', entries: [start] } },
      characters: { ...d.characters, doran: person(5, 'doran', 'npc_a', [place(8, 10)], [talk]), vex: person(6, 'vex', 'npc_c', [place(15, 10)]) },
      conversations: { the_talk: scene(1, 'the_talk', [line('b1', 'doran', 1), { id: 'b2', kind: 'choice', options: [{ text: 3, effects: [], blocks: [] }, { text: 4, effects: [], blocks: [walk('b3', 'vex', at(7, 10))] }] }, line('b4', 'doran', 2)]), the_yard: scene(2, 'the_yard', [walk('b1', 'player', { kind: 'steps', direction: 2, count: 3 }), line('b2', 'doran', 1)]) },
      eventPlacements: { ...d.eventPlacements, map012: { ...d.eventPlacements.map012, spots: [], areas: [{ key: 'a7', name: 'Yard', rects: [{ x: 26, y: 14, w: 3, h: 2 }] }] } } },
      selectedDataIdentifier: { ...s.selectedDataIdentifier, conversation: 'the_talk', map: 'map013' },
      projectText: { ...s.projectText, 600001: [['en', 'fr'], ['', ''], ['You are late.', ''], ['Come.', ''], ['Run', ''], ['I will come', ''], ['', ''], ['', ''], ['', '']], 600002: [['en', 'fr'], ['', ''], ['Who is there?', ''], ['', ''], ['', ''], ['', ''], ['', ''], ['', ''], ['', '']], 700005: [['en', 'fr'], ['Doran', '']], 700006: [['en', 'fr'], ['Vex', '']] } });
  });

  // ---- a talk ----------------------------------------------------------------------------------------------------------------------------------------------------
  await page.evaluate((to) => window.go(to), '/world/scenes'); await settle(300);
  await page.getByRole('button', { name: '▦ Stage' }).click(); await settle(500);
  await bar.getByRole('button', { name: 'Try every start' }).click(); await ready(); await shot('80-every');
  expect('tried from all four sides, with both answers: from one Vex has no room', /Does not work from 1 of 4 tiles/.test(await status()) && is(await states(), { '8,11': 'fine*', '7,10': 'bad', '9,10': 'fine', '8,9': 'fine' }), [await status(), await states()]);
  expect('... the step is named, with the reason', /Vex → 7, 10/.test(await every.locator('[data-trouble="b3"]').textContent()) && /stands on/.test(await every.locator('[data-trouble="b3"]').textContent()), await every.textContent());
  await every.getByRole('button', { name: 'Show', exact: true }).click(); await settle(400); await shot('81-show');
  expect('"Show": from that side, with that answer, at that step', is(await on('player'), [7, 10]) && (await page.getByLabel('The answer').inputValue()) === '1' && (await page.locator('.chip.picked', { hasText: 'Vex → 7, 10' }).count()) === 1 && /^3 /.test((await stepNumber()).trim()) && (await states())['7,10'] === 'bad*', [await on('player'), await stepNumber(), await states()]);
  expect('... ▶ Play begins there as well', /next to Doran, on the left/.test(await page.getByRole('button', { name: 'Where and when it is played' }).textContent()), await page.getByRole('button', { name: 'Where and when it is played' }).textContent());
  await page.getByRole('button', { name: '▶ Play', exact: true }).click(); await settle(500);
  const started = await page.evaluate(() => window.started?.at(-1)?.scene); expect('... and says so to the game', started?.nextTo === 'doran' && started?.side === 4 && !('turn' in started), started);
  await every.getByRole('button', { name: /^Put first/ }).click(); await settle(100); await ready(); await shot('82-cured'); let all = await blocks('the_talk');
  expect('one click: the player walks to another side first, Doran turns to them; tried again, all is well', all[0].kind === 'walk' && all[0].who === 'player' && all[1].kind === 'turn' && all[2].id === 'b1' && /Works from everywhere: 4 tiles/.test(await status()) && Object.values(await states()).every((one) => one.startsWith('fine')), [await status(), all.slice(0, 2)]);
  await page.keyboard.press('Control+z'); await settle(100); await ready(); all = await blocks('the_talk');
  expect('... Ctrl+Z takes both steps back', all[0].id === 'b1' && /Does not work from 1/.test(await status()), [await status(), all[0]]);
  const tileOf = await tile(9, 10); await page.mouse.click(tileOf.x, tileOf.y); await settle(300);
  expect('a click on a dot begins there', is(await on('player'), [9, 10]) && (await stepNumber()) === 'start', [await on('player'), await stepNumber()]);
  await every.getByRole('button', { name: 'Close every start' }).click(); await settle(); expect('closed: no dots any more', (await page.locator('[data-start]').count()) === 0 && (await every.count()) === 0);
  await bar.getByRole('button', { name: '✕ Close' }).click(); await settle(300);
  expect('back on the page of the scene the usual start counts again', !/on the/.test(await page.getByRole('button', { name: 'Where and when it is played' }).textContent()), await page.getByRole('button', { name: 'Where and when it is played' }).textContent());

  // ---- an area ----------------------------------------------------------------------------------------------------------------------------------------------------------
  await page.evaluate(() => { const s = window.getTestState(); window.setTestState({ ...s, selectedDataIdentifier: { ...s.selectedDataIdentifier, conversation: 'the_yard' } }); }); await settle(300);
  await page.getByRole('button', { name: '▦ Stage' }).click(); await settle(500); await bar.getByRole('button', { name: 'Try every start' }).click(); await ready(); await shot('83-area');
  const dots = await states();
  expect('an area: every tile one walks in by (not the one behind the rock); from above the rock it does not work', /from 1 of 5 tiles/.test(await status()) && Object.keys(dots).length === 5 && dots['27,14']?.startsWith('bad') && dots['26,14']?.startsWith('fine') && dots['28,15']?.startsWith('fine'), dots);
  expect('... nobody is talked to: Doran is not one of the starts', (await every.locator('[data-start-group]').count()) === 1 && /in Yard/.test(await every.locator('[data-start-group]').textContent()), await every.textContent());
  await page.locator('[data-tile="26,14"]').click(); await settle(200); await page.locator('[data-tile="27,14"]').click(); await settle(300); await shot('84-area-bad');
  expect('a click on an orange dot shows the step that does not work', is(await on('player'), [27, 14]) && /^1 /.test((await stepNumber()).trim()) && /in the way/.test(await page.locator('[data-stage-map] .warn').textContent()), [await on('player'), await stepNumber()]);
  await page.getByRole('button', { name: '▶ Play', exact: true }).click(); await settle(500);
  const walked = await page.evaluate(() => window.started?.at(-1)); expect('▶ Play from a tile of the area: nobody looks up', walked?.scene.turn === false && walked?.scene.nextTo === '' && walked?.place.x === 27, walked);
  await every.getByRole('button', { name: /^Put first/ }).click(); await settle(100); await ready(); await shot('85-area-cured');
  expect('... repaired with one step', /Works from everywhere/.test(await status()) && (await blocks('the_yard')).length === 3, await status());

  // ---- the next map (H5.3c.1) ------------------------------------------------------------------------------------------------------------------------------------------
  await bar.getByRole('button', { name: '✕ Close' }).click(); await settle(200);
  await page.evaluate(() => {
    const s = window.getTestState(); const d = s.projectData; const { tileMetadata } = d.maps.map012;
    const road = { ...d.maps.map013, id: 77, dbSymbol: 'map077', tileMetadata: { ...tileMetadata } };
    const lyra = { ...d.characters.vex, id: 9, dbSymbol: 'runner', csvFileId: 700006, places: [{ ...d.characters.vex.places[0], map: 77, x: 4, y: 14 }] };
    const scene = { ...d.conversations.the_yard, blocks: [{ id: 'b1', kind: 'camera', do: 'follow', to: { kind: 'person', who: 'runner', side: 'any' }, seconds: 1, soft: true, wait: true }, { id: 'b2', kind: 'walk', who: 'runner', to: { kind: 'person', who: 'player', side: 'any' }, pace: 'walk', look: null, wait: true }] };
    window.setTestState({ ...s, projectData: { ...d, maps: { ...d.maps, map077: road }, mapLinks: { one: { klass: 'MapLink', id: 50, dbSymbol: 'maplink_50', mapId: 12, northMaps: [], southMaps: [], westMaps: [], eastMaps: [{ mapId: 77, offset: 0 }] } }, characters: { ...d.characters, runner: lyra }, conversations: { ...d.conversations, the_yard: scene } } });
  }); await settle(300);
  await page.getByRole('button', { name: '▦ Stage' }).click(); await settle(500); await bar.getByRole('button', { name: 'Try every start' }).click(); await ready(); await shot('86-next-map');
  expect('somebody who stands on the next map, near the border, is there: the scene works from everywhere', /Works from everywhere: 5 tiles/.test(await status()) && is(await on('runner'), [44, 14]), [await status(), await on('runner')]);
  await every.getByRole('button', { name: 'Close every start' }).click(); await page.locator('.chip', { hasText: '→ player' }).click(); await settle(500); await shot('87-over-the-border');
  expect('... the way leads over the border to the player', (await page.locator('[data-stage-map] .warn').count()) === 0 && (await page.locator('[data-way-end]').count()) === 1);
  const from = await tile(44, 14); const onto = await tile(43, 17);
  await page.mouse.move(from.x, from.y); await page.mouse.down(); await page.mouse.move(onto.x, onto.y, { steps: 5 }); await page.mouse.up(); await settle(200);
  await page.getByRole('menuitem', { name: /^Walks here/ }).click(); await settle(300); await shot('88-dropped');
  const written = (await blocks('the_yard')).at(-1); expect('dropped on the next map: a walk to that tile of that map', written.kind === 'walk' && written.who === 'runner' && is([written.to.at.map, written.to.at.x, written.to.at.y], [77, 3, 17]), written);
} catch (e) {
  failed++;
  console.log('FAIL stopped:', e.message.split('\n').slice(0, 6).join(' | '), e.stack?.split('\n').find((r) => r.includes('every.mjs')));
  await shot('failed');
}
await close();
console.log(`${failed} failure(s)`);
process.exit(failed ? 1 : 0);
