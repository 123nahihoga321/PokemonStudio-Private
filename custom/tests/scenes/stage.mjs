// People who walk and a camera that moves (Habitat H5.1), written on the scene page with keyboard and mouse in a real Chromium. What was
// written is saved to <export>-stage for the game (custom/tests/world/stage_studio.rb plays it).
// One-time: npm i --no-save esbuild playwright    Run: node custom/tests/scenes/stage.mjs [screenshot folder]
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
  await page.getByLabel('Name of a new scene').fill('the_arrest'); await press('Enter');

  // ---- with the keyboard --------------------------------------------------------------------------------------------------------------------------------------------
  const offered = [await step('camera gate'), await step('vex appears gate')];
  expect('"/camera gate", "/vex appears gate": who and where in one go', /Camera looks at gate/.test(offered[0]) && /Vex appears at gate/.test(offered[1]) && (await kinds('the_arrest')) === 'camera,person', offered);
  await type("Vex: Doran."); await press('Enter'); await step('player looks vex'); await step('doran walks'); await shot('30-stage-steps');
  expect('a walk without a place is marked', (await page.locator('.chip.wrong').count()) === 1 && /Choose where they walk to/.test(await settings().textContent().catch(() => '') + (await page.locator('.chip.wrong').getAttribute('title'))));

  // ---- a place with the mouse: behind the wall -----------------------------------------------------------------------------------------------------------------------
  await chip('Doran →').click(); await settle(); await settings().getByRole('button', { name: 'Choose where…' }).click(); await settle(300);
  const where = page.getByRole('dialog', { name: 'Where do they walk to?' });
  expect('the window begins with the map the scene is on', (await where.locator('[data-target-map="map012"]').count()) === 1); await shot('31-where');
  const click = async (x, y) => { const box = await where.locator('[data-target-map]').boundingBox(); const tile = box.width / 40; await page.mouse.click(box.x + (x + 0.5) * tile, box.y + (y + 0.5) * tile); await settle(150); };
  await click(8, 14);
  const walk = (await scene('the_arrest')).blocks.find((b) => b.kind === 'walk');
  expect('he walks to the clicked tile; Studio says how far it is round the wall', walk.to.at.x === 8 && walk.to.at.y === 14 && /1[0-9] tiles, about \d/.test(await settings().getByLabel('How far').textContent()), [walk.to, await settings().textContent()]); await shot('32-how-far');
  await settings().getByRole('button', { name: 'Somewhere else…' }).click(); await settle(200); await click(8, 12);
  expect('onto the wall: the chip turns orange and says why', /\(8, 12\) is a wall/.test(await chip('Doran →').getAttribute('title')) && (await page.locator('.chip.wrong').count()) === 1); await shot('33-wall');
  await settings().getByRole('button', { name: 'Somewhere else…' }).click(); await settle(200); await click(8, 14);
  await settings().getByLabel('How fast').selectOption('run'); await settings().getByLabel('When they are there').selectOption('at'); await settle(); await settings().getByLabel('At whom').selectOption('vex'); await settle();
  expect('he runs, and looks at Vex when he is there', JSON.stringify((({ pace, look }) => ({ pace, look }))((await scene('the_arrest')).blocks.find((b) => b.kind === 'walk'))) === '{"pace":"run","look":{"who":"vex","away":false}}');

  // ---- somebody only this scene has -----------------------------------------------------------------------------------------------------------------------------------
  await page.locator('[data-end="scene"]').click(); await step('somebody appears'); await chip('appears ?').click(); await settle();
  await settings().getByLabel('Who', { exact: true }).selectOption({ label: '＋ somebody only this scene has…' }); await settle(); await shot('34-extra');
  await page.getByLabel('Name', { exact: true }).fill('Guard'); await press('Enter');
  await settings().getByLabel('Where', { exact: true }).selectOption('person'); await settle(); await settings().getByLabel('Whom').selectOption('vex'); await settle();
  const extra = (await scene('the_arrest')).cast;
  expect('a guard who exists only here, beside Vex', JSON.stringify(extra) === '[{"key":"guard","name":"Guard","look":{"type":"old_villager"}}]' && /Guard appears/.test((await chips()).join()) && /old_villager · 1 ×/.test(await page.getByRole('group', { name: 'Only in this scene' }).textContent()), extra);
  await page.locator('[data-end="scene"]').click();
  const led = [await step('guard behind doran'), await step('doran vex'), await step('vex leaves')]; await type('Lyra: Where is he?'); await press('Enter'); await step('camera back'); await settle(700); await shot('35-the-arrest');
  expect('… and is known to the menu from then on', /Guard walks behind Doran/.test(led[0]) && /Doran walks to Vex/.test(led[1]) && /Vex leaves the picture/.test(led[2]), led);
  expect('the whole scene in short', (await chips()).map((text) => text.trim()).join(' | ') === '🎥 gate | 👤 Vex appears | 👀 player looks at Vex | 🚶 Doran runs → 8, 14 | 👤 Guard appears | 🚶 Guard behind Doran … | 🚶 Doran → Vex | 🚶 Vex leaves the picture | 🎥 back', await chips());
  expect('nothing is wrong with it', (await page.locator('.chip.wrong').count()) === 0 && (await page.getByRole('button', { name: 'Problems', exact: true }).count()) === 1);

  // ---- a hint, undo, from here ------------------------------------------------------------------------------------------------------------------------------------------
  await page.locator('textarea[data-words]').last().click(); await step('doran leaves'); await chip('Doran leaves').click(); await settle(); await shot('36-hint');
  expect('he leaves, but his place still holds: Studio says so, and does not call it a problem', /place still holds/.test(await settings().getByRole('note').textContent()) && (await page.locator('.chip.wrong').count()) === 0 && (await settings().getByRole('button', { name: 'Open Doran' }).count()) === 1);
  const before = JSON.stringify(await scene('the_arrest')); for (let i = 0; i < 6; i++) await page.locator('[data-scene]').press('Control+z'); await settle(); const less = JSON.stringify(await scene('the_arrest')); for (let i = 0; i < 6; i++) await page.locator('[data-scene]').press('Control+y'); await settle();
  expect('undo and redo', less.length < before.length && JSON.stringify(await scene('the_arrest')) === before);
  await page.locator('[data-scene]').press('Escape'); await chip('Doran → Vex').click(); await settle(); await settings().getByRole('button', { name: '▶ Play from here' }).click(); await settle(300);
  const ask = page.getByRole('dialog', { name: 'Where is the scene played?' }); if (await ask.count()) { await ask.locator('[data-map="map012"]').click(); await settle(300); const box = await ask.locator('[data-target-map]').boundingBox(); await page.mouse.click(box.x + box.width * (18.5 / 40), box.y + box.height * (20.5 / 30)); await settle(300); }
  const start = await page.evaluate(() => window.started?.at(-1));
  expect('▶ from a step: the game is told who moved before it', start?.scene.before.stage.map((b) => b.kind).join() === 'camera,person,turn,walk,person,walk' && !!start.scene.from, start);

  // ---- small, in a line -----------------------------------------------------------------------------------------------------------------------------------------------------
  await page.evaluate((to) => window.go(to), '/world/characters'); await settle(200); await page.locator('[role="button"]', { hasText: 'Tomas' }).first().click(); await page.locator('button.tab', { hasText: 'Lines' }).click(); await settle();
  await page.locator('[data-line="1"] [role="button"]').first().click(); await settle(); await page.getByLabel('Then play').selectOption('inline'); await settle(); await step('this person walks'); await chip('this person').click(); await settle();
  await settings().getByLabel('Where to').selectOption('steps'); await settle(); await settings().getByLabel('Who walks').selectOption({ label: '＋ somebody only this scene has…' }); await settle(); await page.getByLabel('Name', { exact: true }).fill('Cat'); await page.getByLabel('Looks like').selectOption('creature'); await settle(); await page.getByLabel('Pokémon', { exact: true }).selectOption('eevee'); await page.getByRole('button', { name: 'Make them' }).click(); await settle(); await shot('37-in-a-line');
  const line = (await data()).characters.tomas.lines[0].scene;
  expect('also in a scene inside a line, with somebody of its own', line.cast?.[0].look.creature === 'eevee' && line.blocks.find((b) => b.kind === 'walk')?.who === '+cat' && line.blocks.find((b) => b.kind === 'walk').to.count === 3, line);

  const all = await data(); const out = `${process.env.VERDIA_EXPORT ?? '/tmp/verdia-studio-export'}-stage`; await fs.rm(out, { recursive: true, force: true });
  for (const name of ['eventPlacements', 'characters', 'characterTypes', 'events', 'worldStates', 'conversations']) { await fs.mkdir(`${out}/Data/Studio/${name}`, { recursive: true }); for (const [id, one] of Object.entries(all[name] ?? {})) await fs.writeFile(`${out}/Data/Studio/${name}/${id}.json`, JSON.stringify(one)); }
  await fs.writeFile(`${out}/start.json`, JSON.stringify(start)); await fs.writeFile(`${out}/texts.json`, JSON.stringify(Object.fromEntries(Object.entries(all.text).map(([id, rows]) => [id, rows.slice(1).map((r) => r[0])]))));
} catch (e) {
  failed++;
  console.log('FAIL stopped:', e.message.split('\n').slice(0, 6).join(' | '), e.stack?.split('\n').find((r) => r.includes('stage.mjs')));
  await shot('failed');
}
await close();
console.log(`${failed} failure(s)`);
process.exit(failed ? 1 : 0);
