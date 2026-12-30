// The clock and resting (Habitat H3.2a) with mouse and keyboard in a real Chromium: the clock window, a bed and an innkeeper on the map view, the two changes
// in a scene. What Studio saved is written to <export>-clock for the game (custom/tests/world/clock_studio.rb plays it).
// Run: node custom/tests/map/clock.mjs [screenshot folder]   (as run.mjs)
import fs from 'fs/promises';
import path from 'path';
import { openStudio } from './studio.mjs';
const here = path.dirname(new URL(import.meta.url).pathname);
const shots = process.argv[2];
const { browser, url, close } = await openStudio({ store: path.join(here, '../render/tracked_stub.tsx') });

let failed = 0;
const expect = (label, ok, got) => { if (!ok) failed++; console.log(ok ? 'PASS' : 'FAIL', label, ok || got === undefined ? '' : JSON.stringify(got)); };
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
page.on('pageerror', (e) => { failed++; console.log('FAIL page error:', e.message, e.stack?.split('\n').slice(1, 4).join(' | ')); });
page.on('console', (m) => { if (m.type() === 'error' && !/404/.test(m.text())) { failed++; console.log('FAIL console:', m.text().slice(0, 300)); } });
const settle = (ms = 320) => page.waitForTimeout(ms);
const state = () => page.evaluate(() => { const s = window.getTestState(); return { ...s.projectData, text: s.projectText, ids: s.worldStateIds, saving: s.savingWorldStateIds }; });
const placed = async (uid) => (await state()).eventPlacements.map012.placements.find((one) => one.uid === uid);
const shot = async (name) => shots && page.screenshot({ path: path.join(shots, `${name}.png`) });
const clickTile = async (x, y) => {
  const p = await page.evaluate(([tx, ty]) => { const box = document.querySelector('.react-flow__node-picture[data-id="ground"]').getBoundingClientRect(); return { x: box.left + ((tx + 0.5) * box.width) / 40, y: box.top + ((ty + 0.5) * box.height) / 30 }; }, [x, y]);
  await page.mouse.click(p.x, p.y); await settle();
};
const card = () => page.locator('[data-card]');
const uidOf = async () => Number((await card().getAttribute('data-card')).split(':').pop());
const menu = () => page.getByRole('dialog', { name: 'What goes here?' });
const windowOf = () => page.getByRole('dialog', { name: 'The clock' });
const problems = async () => card().innerText();
const words = async (label, text) => { const field = card().getByLabel(label); await field.fill(text); await field.blur(); await settle(); };

try {
  await page.goto(`${url}?page=play`); await page.waitForSelector('.react-flow__node'); await settle();
  // a project that was just given its clock, and a meter that changes each day
  await page.evaluate(() => {
    const s = window.getTestState(); const [name, group] = Object.entries(s.projectData.worldStates)[0];
    const meter = { bands: [], daily: { by: 10, unit: 'number', way: 'up', to: 0, when: null }, show: { see: 'never', when: null, who: [], as: 'word', message: false, title: null } };
    const debt = { uid: 50, key: 'debt', label: 'Debt', type: 'number', scope: 'global', default: 0, variableId: 150, tags: [], description: '', meter };
    window.setTestState({ ...s, worldStateIds: { ...s.worldStateIds, clock: { dayMinutes: 120, computerClock: false, start: '08:00', weekday: 1, morning: 7, day: 11, evening: 19, night: 22, coloured: true, stillInScenes: true, inMenu: true, seen: false } }, projectData: { ...s.projectData, worldStates: { ...s.projectData.worldStates, [name]: { ...group, entries: [...group.entries, debt] } } } });
  });
  await settle();
  // ---- the clock window ----------------------------------------------------------------------------------------------------------------------------------------------
  const button = () => page.getByRole('button', { name: /^🕗/ });
  expect('a project that was just given a clock is told', /New: a day takes 2 h/.test(await button().innerText()));
  await button().click(); await settle(); await shot('50-clock');
  expect('once', /Clock/.test(await button().innerText()) && (await state()).ids.clock.seen === undefined && (await state()).saving === true);
  expect('an hour of the game, and what changes each day in play time', /an hour of the game is 5 min/.test(await windowOf().innerText()) && /Debt: \+10 a day, about 5 an hour of play/.test(await windowOf().innerText()), await windowOf().innerText());
  await windowOf().getByLabel('A day takes').selectOption('60'); await settle();
  expect('... both follow the length', /is 2\.5 min/.test(await windowOf().innerText()) && /about 10 an hour/.test(await windowOf().innerText()));
  await windowOf().getByLabel('A new game begins').fill('06:30'); await windowOf().getByLabel('On which day').selectOption('6');
  await windowOf().getByLabel('Night begins').fill('18'); await windowOf().getByLabel('Night begins').blur(); await settle();
  expect('parts of the day that do not follow each other are told', /have to begin one after the other/.test(await windowOf().innerText())); await shot('51-wrong');
  await windowOf().getByLabel('Night begins').fill('23'); await windowOf().getByLabel('Night begins').blur(); await settle();
  await windowOf().getByLabel('follow the computer').check(); await settle();
  expect('the computer’s clock: said what that means', /a real night/.test(await windowOf().innerText()) && (await windowOf().getByLabel('A day takes').isDisabled()));
  await windowOf().getByLabel('follow the computer').uncheck(); await page.keyboard.press('Escape'); await settle();
  const { clock } = (await state()).ids;
  expect('Esc closes it; everything is kept', (await windowOf().count()) === 0 && clock.dayMinutes === 60 && clock.start === '06:30' && clock.weekday === 6 && clock.night === 23 && clock.computerClock === false, clock);

  // ---- a bed -----------------------------------------------------------------------------------------------------------------------------------------------------------
  await clickTile(20, 12); await menu().getByLabel('Search what to place').fill('bed'); await settle();
  expect('found as "bed"', /Place to rest/.test(await menu().innerText()));
  await page.keyboard.press('Enter'); await settle(); await shot('52-bed');
  const bed = await uidOf();
  expect('a bed: until the next morning, heals, free', JSON.stringify([(await placed(bed)).behaviours[0].until, (await placed(bed)).behaviours[0].heals, (await placed(bed)).behaviours[0].price]) === '[["morning"],"full",null]' && (await card().getByRole('button', { name: 'As a bed' }).getAttribute('aria-pressed')) === 'true', await placed(bed));
  await card().getByLabel('Costs').selectOption('item'); await settle();
  expect('an item as the price has to be picked', /pick the item it costs/.test(await problems()));
  await card().getByLabel('Costs').selectOption('money'); await settle(); await card().getByLabel('How much money').fill('30'); await card().getByLabel('How much money').blur(); await settle();
  await card().getByRole('button', { name: /Words/ }).click(); await settle(); await words('Question; {price} is what it costs', 'A straw bed, {price}. Sleep?');
  await card().getByRole('button', { name: /Scenes/ }).click(); await settle();
  await card().getByRole('button', { name: '＋ New' }).nth(1).click(); await settle(); await card().getByLabel('Name of the new scene').press('Enter'); await settle(); await shot('53-bed-words');
  const job = (await placed(bed)).behaviours[0];
  expect('its words are in the map’s file, a new scene afterwards', (await state()).text[740012]?.[job.ask + 1]?.[0] === 'A straw bed, {price}. Sleep?' && /after_rest$/.test(job.after) && !!(await state()).conversations[job.after], job);
  await page.getByRole('button', { name: 'Undo', exact: true }).click(); await settle(); const undone = (await placed(bed)).behaviours[0].after;
  await page.getByRole('button', { name: 'Redo', exact: true }).click(); await settle();
  expect('undo and redo', undone === '' && (await placed(bed)).behaviours[0].after === job.after, [undone, (await placed(bed)).behaviours[0].after]);
  await card().getByLabel('morning', { exact: true }).uncheck(); await settle();
  expect('without any "until": told', /say until when/.test(await problems()));
  await card().getByLabel('morning', { exact: true }).check(); await settle();

  // ---- a bench ----------------------------------------------------------------------------------------------------------------------------------------------------------
  await page.keyboard.press('Escape'); await clickTile(24, 12); await menu().locator('button.row', { hasText: 'Place to rest' }).click(); await settle();
  const bench = await uidOf();
  await card().getByRole('button', { name: 'As a place to wait' }).click(); await settle();
  const waits = (await placed(bench)).behaviours[0];
  expect('a bench: only later the same day', waits.sameDay && waits.until.length === 4 && waits.heals === 'none' && /Place to wait/.test(await problems()), waits); await shot('54-bench');

  // ---- an innkeeper -----------------------------------------------------------------------------------------------------------------------------------------------------
  await page.keyboard.press('Escape'); await clickTile(28, 12); await menu().locator('button.row', { hasText: 'Person' }).first().click(); await settle(); await menu().locator('button.row', { hasText: 'Old villager' }).first().click(); await settle();
  const keeper = await uidOf();
  await card().getByLabel('Add a job').selectOption('rest'); await settle(); await card().getByLabel('Costs').selectOption('money'); await settle();
  expect('a job of a person', (await placed(keeper)).behaviours[0].kind === 'rest' && /offers to stay/.test(await problems())); await shot('55-innkeeper');
  await card().getByLabel('Add a job').selectOption('healer'); await settle();
  expect('with a healer it would never be offered: told', /resting is never offered/.test(await problems()));
  await card().getByRole('button', { name: 'Remove: Healer' }).click(); await settle();

  // ---- the changes in a scene -------------------------------------------------------------------------------------------------------------------------------------------
  await page.evaluate((to) => window.go(to), '/world/scenes'); await settle();
  await page.getByLabel('Name of a new scene').fill('late'); await page.keyboard.press('Enter'); await settle();
  const step = async (text) => { await page.keyboard.type(`/${text}`); await settle(60); const first = (await page.locator('.step-menu .entry.current').textContent())?.trim(); await page.keyboard.press('Enter'); await settle(60); return first; };
  const offered = [await step('it is now'), await step('stands still'), await step('goes on')]; await settle();
  expect('found in the menu of steps', offered.every((text) => text.startsWith('🕗')) && /It is … now/.test(offered[0]), offered);
  await page.locator('.chip', { hasText: 'it is night now' }).click(); await settle();
  const settings = page.getByRole('region', { name: 'Settings of the step' });
  await settings.getByLabel('What time it is').selectOption('hour'); await settle(); await settings.getByLabel('Hour').fill('21:15'); await settle(); await shot('56-scene');
  const chips = (await page.locator('.chip').allTextContents()).map((text) => text.trim());
  expect('the chips say it', /it is 21:15 now/.test(chips.join()) && /time stands still/.test(chips.join()) && /time goes on/.test(chips.join()), chips);
  const late = (await state()).conversations.late.blocks.flatMap((b) => b.effects ?? []);
  expect('what is kept', JSON.stringify(late.map(({ kind, to, do: does }) => [kind, to ?? does])) === '[["time","21:15"],["clock","stop"],["clock","go"]]', late);
  // who plays the scene of the bed
  await page.locator('[role="button"]', { hasText: /after_rest/ }).first().click(); await settle(); await shot('57-used');
  expect('the scene knows that the bed plays it', !/nobody|nothing plays/i.test(await page.locator('body').innerText()) || /On maps/.test(await page.locator('body').innerText()));

  // ---- for the game -----------------------------------------------------------------------------------------------------------------------------------------------------
  const d = await state();
  const folder = `${process.env.VERDIA_EXPORT ?? '/tmp/verdia-studio-export'}-clock`;
  await fs.rm(folder, { recursive: true, force: true });
  for (const name of ['eventPlacements', 'characters', 'characterTypes', 'conversations', 'worldStates']) { await fs.mkdir(`${folder}/Data/Studio/${name}`, { recursive: true }); for (const [key, entity] of Object.entries(d[name])) await fs.writeFile(`${folder}/Data/Studio/${name}/${key}.json`, JSON.stringify(entity, null, 2)); }
  await fs.writeFile(`${folder}/Data/Studio/worldStateIds.json`, JSON.stringify(d.ids, null, 2));
  await fs.writeFile(`${folder}/plan.json`, JSON.stringify({ bed, bench, keeper, after: job.after, texts: Object.fromEntries(Object.entries(d.text).map(([file, rows]) => [file, rows.slice(1).map((row) => row[0])])) }));
} catch (e) {
  failed++;
  console.log('FAIL stopped:', e.message.split('\n').slice(0, 6).join(' | '), e.stack?.split('\n').find((row) => row.includes('clock.mjs')));
  await shot('failed');
}
await close();
console.log(`${failed} failure(s)`);
process.exit(failed ? 1 : 0);
