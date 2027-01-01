// The player's own Pokémon in a scene and an evening at a fire (P2), and deleting scenes from the list, with mouse and keyboard in a real Chromium.
// Run: node custom/tests/scenes/own.mjs [screenshot folder]   (as run.mjs)
import path from 'path';
import { openStudio } from '../map/studio.mjs';
const here = path.dirname(new URL(import.meta.url).pathname);
const shots = process.argv[2];
const { browser, url, close } = await openStudio({ store: path.join(here, '../render/tracked_stub.tsx') });
let failed = 0;
const expect = (label, ok, got) => { if (!ok) failed++; console.log(ok ? 'PASS' : 'FAIL', label, ok || got === undefined ? '' : JSON.stringify(got)); };
const page = await browser.newPage({ viewport: { width: 1366, height: 768 } }); // the owner's window or smaller
page.on('pageerror', (e) => { failed++; console.log('FAIL page error:', e.message, e.stack?.split('\n').slice(1, 4).join(' | ')); });
page.on('console', (m) => { if (m.type() === 'error' && !/404/.test(m.text())) { failed++; console.log('FAIL console:', m.text().slice(0, 300)); } });
page.setDefaultTimeout(8000);
const settle = (ms = 250) => page.waitForTimeout(ms);
const data = () => page.evaluate(() => { const s = window.getTestState(); return { ...s.projectData, text: s.projectText }; });
const shot = async (name) => shots && page.screenshot({ path: path.join(shots, `own_${name}.png`) });
const go = async (to) => { await page.evaluate((where) => window.go(where), to); await settle(500); };
const press = async (...keys) => { for (const key of keys) await page.keyboard.press(key); await settle(120); };
const settings = () => page.getByRole('region', { name: 'Settings of the step' });
const step = async (words) => { await page.keyboard.type(`/${words}`); await settle(150); const first = await page.locator('.step-menu .entry.current').textContent().catch(() => 'nothing'); await press('Enter'); return first?.trim(); };
const chips = async () => (await page.locator('.chip').allInnerTexts()).map((text) => text.replace(/\s+/g, ' ').trim());
const placed = async (uid) => (await data()).eventPlacements.map012.placements.find((one) => one.uid === uid);
const clickTile = async (x, y) => {
  const p = await page.evaluate(([tx, ty]) => { const box = document.querySelector('.react-flow__node-picture[data-id="ground"]').getBoundingClientRect(); return { x: box.left + ((tx + 0.5) * box.width) / 40, y: box.top + ((ty + 0.5) * box.height) / 30 }; }, [x, y]);
  await page.mouse.click(p.x, p.y); await settle();
};
const card = () => page.locator('[data-card]');
const menu = () => page.getByRole('dialog', { name: 'What goes here?' });

try {
  await page.goto(`${url}?page=play`); await page.waitForSelector('.react-flow__node'); await settle(500);
  await page.evaluate(() => {
    const s = window.getTestState(); const d = s.projectData;
    const form = (character) => ({ form: 0, type1: 'normal', type2: '__undef__', baseLoyalty: 70, evolutions: [], moveSet: [], resources: { character } });
    const pokemon = { growlithe: { id: 58, dbSymbol: 'growlithe', forms: [form('58')] }, unown: { id: 201, dbSymbol: 'unown', forms: [form('')] } };
    const [name, group] = Object.entries(d.worldStates)[0];
    const named = { uid: 70, key: 'growlithe', label: 'Growlithe', type: 'named', scope: 'global', default: false, tags: [], description: '', named: { free: false } };
    window.setTestState({ ...s, projectData: { ...d, pokemon, worldStates: { ...d.worldStates, [name]: { ...group, entries: [...group.entries, named] } } } });
  });

  // ---- a campfire on the map --------------------------------------------------------------------------------------------------------------------------------------------
  await clickTile(20, 12); await menu().getByLabel('Search what to place').fill('campfire'); await settle();
  expect('found as "campfire"', /Place to rest/.test(await menu().innerText()));
  await press('Enter'); await settle();
  const uid = Number((await card().getAttribute('data-card')).split(':').pop());
  await card().getByRole('button', { name: 'As a campfire' }).click(); await settle();
  let fire = await placed(uid);
  expect('until morning, half of the HP, for an item that has to be picked; its picture moves', JSON.stringify([fire.behaviours[0].until, fire.behaviours[0].heals, fire.behaviours[0].price]) === '[["morning"],"half",{"item":"","count":1}]' && fire.movement?.stepAnime === true && /pick the item it costs/.test(await card().innerText()), fire);
  await shot('0_fire');
  await card().getByRole('button', { name: '＋ An evening at the fire' }).click(); await settle(400);
  fire = await placed(uid);
  let d = await data();
  const evening = d.conversations.evening_at_the_fire;
  const left = Object.values(d.worldStates).flatMap(({ entries }) => entries).find(({ key }) => key === 'left_to_do_tonight');
  expect('one click: a scene, its number in Memory, and the fire plays it', fire.behaviours[0].before === 'evening_at_the_fire' && evening?.blocks.length === 4 && left?.type === 'number' && evening.blocks[0].effects[0].uid === left.uid, [fire, evening, left]);
  expect('... the button is gone then; the card says what it plays', (await card().getByRole('button', { name: '＋ An evening at the fire' }).count()) === 0 && /before: evening_at_the_fire/.test(await card().innerText()));
  const box = card().getByText('moves on the spot').locator('input');
  await box.uncheck(); await settle();
  const still = (await placed(uid)).movement?.stepAnime;
  await box.check(); await settle();
  expect('"moves on the spot" off and on again', !still && (await placed(uid)).movement?.stepAnime === true, [still]);
  await shot('1_fire_done');
  // another fire shares the number, not the scene
  await press('Escape'); await clickTile(26, 12); await menu().getByLabel('Search what to place').fill('campfire'); await settle(); await press('Enter'); await settle();
  await card().getByRole('button', { name: 'As a campfire' }).click(); await settle(); await card().getByRole('button', { name: '＋ An evening at the fire' }).click(); await settle(400);
  d = await data();
  expect('a second fire: a scene of its own, the same number', !!d.conversations.evening_at_the_fire_2 && Object.values(d.worldStates).flatMap(({ entries }) => entries).filter(({ key }) => key.startsWith('left_to_do')).length === 1);

  // ---- the evening as a page ----------------------------------------------------------------------------------------------------------------------------------------------
  await go('/world/scenes');
  const row = (name) => page.getByRole('group', { name: 'Scenes' }).getByRole('button', { name: new RegExp(`^${name}`) }).first();
  await row('evening_at_the_fire').click(); await settle(400);
  let said = (await chips()).join(' | ');
  expect('it reads as a story, around "the place to rest"', /the party gathers around the place to rest/.test(said) && /the chosen Pokémon → player/.test(said), said);
  expect('nothing is wrong with it', (await page.locator('.chip.wrong').count()) === 0 && (await page.getByRole('button', { name: 'Problems', exact: true }).count()) === 1);
  await shot('2_evening');
  await page.locator('.chip', { hasText: 'the party gathers' }).click(); await settle();
  expect('its settings, and who cannot be seen', /also those that have fallen/.test(await settings().innerText()) && /not to be seen: unown/.test(await settings().innerText()), await settings().innerText());
  await shot('3_gather');

  // ---- steps with one's own -------------------------------------------------------------------------------------------------------------------------------------------------
  await page.getByLabel('Name of a new scene').fill('camp_talk'); await press('Enter'); await settle();
  const offered = [await step('gathers'), await step('chosen walks player'), await step('cry chosen'), await step('growlithe hops')];
  expect('found in the menu', /The party gathers/.test(offered[0]) && /chosen Pokémon walks/i.test(offered[1]) && /Cry of the chosen/.test(offered[2]) && /Growlithe hops/.test(offered[3]), offered);
  await page.locator('.chip', { hasText: 'hops' }).click(); await settle();
  await settings().getByLabel('Who hops').selectOption({ label: 'everybody in the party' }); await settle();
  let blocks = (await data()).conversations.camp_talk.blocks;
  expect('the whole party hops', blocks.find(({ kind }) => kind === 'hop').who === 'pokemon:party', blocks);
  await page.locator('.chip', { hasText: '→ player' }).click(); await settle();
  const walkers = await settings().getByRole('combobox').first().locator('option').allInnerTexts();
  expect('who walks: the chosen one, the first, the named one; not everybody at once', ['the chosen Pokémon', 'the first in the party', 'Growlithe'].every((name) => walkers.some((one) => one.includes(name))) && !walkers.some((one) => /everybody/.test(one)), walkers);
  await page.locator('[data-end="scene"]').click();
  await page.keyboard.type('Growlithe: Woof!'); await press('Enter'); await settle();
  blocks = (await data()).conversations.camp_talk.blocks;
  const line = blocks.find(({ kind }) => kind === 'line');
  expect('"Growlithe: Woof!" is said by the Pokémon with that name', JSON.stringify(line?.speaker) === '{"type":"pokemon","pokemon":"named:70"}', line);
  await page.locator('.speaker').first().click(); await settle(); await shot('4_speaker');
  expect('the list of who speaks has them', /The player’s own Pokémon/i.test(await page.locator('body').innerText()) && /the chosen Pokémon/i.test(await page.locator('body').innerText()));
  await press('Escape');
  await page.getByRole('button', { name: /^Problems \(|⚠ Problems/ }).click(); await settle();
  expect('told: nothing chooses one here', /chosen Pokémon, but nothing/.test(await page.locator('body').innerText()), (await page.locator('body').innerText()).slice(-800));
  await page.getByRole('button', { name: 'Write', exact: true }).click(); await settle();
  await shot('5_steps');
  expect('nothing is pushed out of the window', await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));

  // ---- on the stage ------------------------------------------------------------------------------------------------------------------------------------------------------------
  await row('evening_at_the_fire').click(); await settle(300);
  await page.locator('.chip', { hasText: 'the party gathers' }).click(); await settle();
  await page.getByRole('button', { name: '▦ Stage' }).click(); await settle(600);
  const bar = page.getByRole('toolbar', { name: 'Stage' });
  await bar.getByRole('button', { name: 'One step on' }).click(); await settle(500);
  const standing = await page.evaluate(() => [...document.querySelectorAll('[data-stage^="own:"]')].map((one) => { const [, x, y] = /translate\((-?[\d.]+)px, (-?[\d.]+)px\)/.exec(one.style.transform); return [one.innerText.trim(), x / 32, y / 32]; }));
  expect('six numbers sit round the fire', standing.length === 6 && standing.every(([, x, y]) => Math.abs(x - 20) + Math.abs(y - 12) <= 3) && new Set(standing.map(([, x, y]) => `${x},${y}`)).size === 6, standing);
  expect('before anybody is chosen, “the chosen Pokémon” is not offered to come in', (await page.getByRole('group', { name: 'Not in the picture' }).getByText('the chosen').count()) === 0);
  await shot('6_stage');
  await bar.getByRole('button', { name: 'Play on the map' }).click(); await settle(1500); await shot('7_played');
  await press('Escape'); await settle();
  await go('/world/scenes');

  // ---- deleting scenes -----------------------------------------------------------------------------------------------------------------------------------------------------------
  for (const name of ['old_a', 'old_b', 'old_c', 'old_d', 'old_e']) { await page.getByLabel('Name of a new scene').fill(name); await press('Enter'); await settle(150); }
  const names = async () => Object.keys((await data()).conversations);
  const dialog = () => page.locator('[role="alertdialog"], [role="dialog"]').last();
  await row('old_a').click({ button: 'right' }); await settle(); await shot('8_menu');
  await page.getByRole('menuitem', { name: /Delete/ }).click(); await settle();
  const question = await dialog().innerText();
  await shot('9_question');
  await press('Escape'); await settle();
  expect('right-click, "Delete…": asked once; Esc keeps it', /Delete old_a and its words/.test(question) && (await names()).includes('old_a'), question);
  await row('old_a').click({ button: 'right' }); await page.getByRole('menuitem', { name: /Delete/ }).click(); await settle(); await dialog().getByRole('button', { name: 'Delete' }).click(); await settle();
  expect('... and "Delete" deletes it', !(await names()).includes('old_a'));
  await row('old_b').click(); await row('old_d').click({ modifiers: ['Shift'] }); await settle();
  expect('Shift: from here to there', /3 chosen/.test(await page.locator('body').innerText()));
  await row('old_c').click({ modifiers: ['Control'] }); await settle(); await shot('10_several');
  expect('Ctrl takes one of them out again', /2 chosen/.test(await page.locator('body').innerText()));
  await press('Delete'); await settle();
  const two = await dialog().innerText();
  await dialog().getByRole('button', { name: 'Delete' }).click(); await settle();
  expect('the Delete key: both, one question', /Delete these 2 scenes/.test(two) && /old_b, old_d/.test(two) && !(await names()).includes('old_b') && !(await names()).includes('old_d') && (await names()).includes('old_c'), [two, await names()]);
  await page.getByRole('button', { name: /^\d+ unused$/ }).click(); await settle();
  const shown = await page.getByRole('group', { name: 'Scenes' }).innerText();
  expect('"N unused" shows only those nobody plays', /old_c/.test(shown) && /old_e/.test(shown) && !/evening_at_the_fire/.test(shown), shown);
  await shot('11_unused');
  await page.getByRole('button', { name: /^\d+ unused$/ }).click(); await settle();
  await row('evening_at_the_fire').click({ button: 'right' }); await page.getByRole('menuitem', { name: /Delete/ }).click(); await settle();
  const warned = await dialog().innerText(); await shot('12_played');
  expect('one that is still played: said where', /still played/.test(warned) && /•/.test(warned), warned);
  await dialog().getByRole('button', { name: 'Delete' }).click(); await settle();
  await page.getByLabel('Name of a new scene').fill('typed'); await press('Enter'); await settle();
  await page.keyboard.type('Words.'); await press('Home', 'Delete'); await settle();
  expect('Delete in the words of a scene deletes a letter, not the scene', (await names()).includes('typed') && (await page.locator('[role="alertdialog"]').count()) === 0);
} catch (e) {
  failed++;
  console.log('FAIL thrown:', e.message.slice(0, 900));
  await shot('error');
}
await close();
console.log(failed ? `${failed} FAILED` : 'ALL PASS');
process.exit(failed ? 1 : 0);
