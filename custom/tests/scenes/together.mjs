// “At the same time” (Habitat H5.4) with mouse and keyboard in a real Chromium: a step dropped on another, several chosen, the timeline (moving, hanging on another, longer),
// words in it, taken out and apart, on the stage, black bars, “the player can skip it”. Saved to <export>-together; custom/tests/world/together_studio.rb plays it in the
// game's code. Run: node custom/tests/scenes/together.mjs [screenshot folder]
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
const scene = async () => (await data()).conversations.the_arrest;
const blocks = async () => (await scene()).blocks;
const joined = async () => (await blocks()).find(({ kind }) => kind === 'together');
const type = async (words) => { await page.keyboard.type(words); await settle(40); };
const press = async (...keys) => { for (const key of keys) await page.keyboard.press(key); await settle(60); };
const step = async (words) => { await type(`/${words}`); await press('Enter'); };
const chip = (words) => page.locator('.chip', { hasText: words }).first();
const settings = () => page.getByRole('region', { name: 'Settings of the step' });
const part = (words) => page.locator('.part', { hasText: words }).first();
const middle = async (of) => { const box = await of.boundingBox(); return { x: box.x + box.width / 2, y: box.y + box.height / 2, box }; };
/** HTML drag and drop, as a hand does it */
const dropOn = async (from, to, where = 0.5) => { const a = await middle(from); const { box } = await middle(to); await page.mouse.move(a.x, a.y); await page.mouse.down(); await page.mouse.move(a.x + 6, a.y + 2, { steps: 3 }); await page.mouse.move(box.x + box.width * where, box.y + box.height / 2, { steps: 8 }); await settle(80); await shot(`${++drops}-dragging`); await page.mouse.up(); await settle(150); };
let drops = 100;
const pull = async (from, by, name) => { await page.mouse.move(from.x, from.y); await page.mouse.down(); await page.mouse.move(from.x + by, from.y, { steps: 6 }); if (name) await shot(name); await page.mouse.up(); await settle(120); };
const is = (got, wanted) => JSON.stringify(got) === JSON.stringify(wanted);
/** Pixels for a second */
const second = async () => { const marks = await page.locator('.together .axis span').evaluateAll((all) => all.map((one) => [Number(one.textContent), one.getBoundingClientRect().left])); const [a, b] = marks; return (b[1] - a[1]) / (b[0] - a[0]); };

try {
  await page.goto(`${url}?page=play`); await page.waitForSelector('.react-flow__node'); await settle(300);
  await page.evaluate(() => {
    const s = window.getTestState(); const d = s.projectData; const { places: _, ...plain } = d.characters.lyra;
    const person = (id, dbSymbol, sprite, places) => ({ ...plain, id, dbSymbol, csvFileId: 700000 + id, sprite, lines: [], places });
    const place = (x, y) => ({ ...d.characters.tomas.places[1], key: 'p1', map: 12, x, y, direction: 2, when: null });
    window.setTestState({ ...s, projectData: { ...d, characters: { ...d.characters, doran: person(5, 'doran', 'npc_a', [place(8, 10)]), vex: person(6, 'vex', 'npc_c', [place(20, 10)]) },
      eventPlacements: { ...d.eventPlacements, map012: { ...d.eventPlacements.map012, spots: [{ key: 's1', name: 'gate', x: 24, y: 16, direction: 4 }, { key: 's2', name: 'yard', x: 12, y: 10, direction: 4 }] } } },
      projectText: { ...s.projectText, 700005: [['en', 'fr'], ['Doran', '']], 700006: [['en', 'fr'], ['Vex', '']] } });
  });
  await page.evaluate((to) => window.go(to), '/world/scenes'); await settle(300);
  await page.getByLabel('Name of a new scene').fill('the_arrest'); await press('Enter');
  await step('black bars'); await type('Doran: You are late.'); await press('Enter');
  await step('vex walks yard'); await step('camera follows vex'); await step('doran looks vex'); await step('wait'); await type('Vex: Come with us.'); await press('Enter'); await press('Escape');

  // ---- making one ---------------------------------------------------------------------------------------------------------------------------------------------------------
  await dropOn(chip('follows Vex'), chip('Vex → yard')); await shot('110-dropped');
  let one = await joined();
  expect('dropped on the middle of another step: at the same time', one?.blocks.map(({ kind }) => kind).join() === 'walk,camera' && (await blocks()).length === 6, await blocks());
  expect('... its timeline opens: a row for Vex, one for the camera', (await page.locator('.together-row').count()) === 2 && (await part('→ yard').count()) === 1 && /2\.1 s/.test(await part('→ yard').getAttribute('title')), await page.locator('.part').evaluateAll((all) => all.map(({ title }) => title)));
  await dropOn(chip('Doran looks'), page.locator('.together'));
  one = await joined(); expect('dropped on the timeline: one more', one.blocks.length === 3, one);
  await dropOn(chip('wait 1 s'), chip('black bars'), 0.5);
  expect('what cannot be at the same time goes beside it, as before', (await blocks()).filter(({ kind }) => kind === 'together').length === 1 && (await blocks()).length === 5, await blocks());

  // ---- the timeline --------------------------------------------------------------------------------------------------------------------------------------------------------
  await chip('🚶').click().catch(() => {}); await page.locator('.chip', { hasText: '+' }).first().click(); await settle(100);
  const scale = await second();
  await pull(await middle(part('looks')), Math.round(scale * 0.6), '111-moved');
  one = await joined(); const looks = one.blocks.find(({ kind }) => kind === 'turn');
  expect('a bar that is dragged begins later', Math.abs(looks.start.at - 0.6) < 0.15 && !looks.start.after, looks);
  const end = await part('→ yard').boundingBox(); const at = await middle(part('looks'));
  await pull(at, Math.round(end.x + end.width - at.box.x + 2), '112-hang');
  one = await joined(); const walk = one.blocks.find(({ kind }) => kind === 'walk');
  const hung = one.blocks.find(({ kind }) => kind === 'turn');
  expect('let go at the end of another it begins when that is over', is(hung.start, { at: 0, after: walk.id }), hung); await shot('113-hangs');
  await part('follows').click(); await settle(100);
  const grip = await middle(page.locator('.part .grip').first()); await pull(grip, Math.round(scale * 0.5));
  one = await joined(); expect('the camera is made longer at its end', Math.abs(one.blocks.find(({ kind }) => kind === 'camera').seconds - 1.5) < 0.15, one.blocks);
  await part('→ yard').click(); await settle(100); await shot('114-part');
  expect('a click on a bar: its settings at the side, with when it begins', (await settings().getByLabel('How fast').count()) === 1 && (await settings().getByLabel('After what').count()) === 1 && (await settings().getByText('meanwhile').count()) === 0);
  await settings().getByLabel('How fast').selectOption('slow'); await settle(150);
  const longer = await part('→ yard').boundingBox(); const moved = await part('looks').boundingBox();
  expect('a slower walk: what hangs on it moves along', Math.abs(moved.x - (longer.x + longer.width)) < 3, [longer, moved]);
  await page.locator('.together').getByRole('button', { name: /＋/ }).click(); await settle(100);
  await page.getByLabel('Find a step').fill('battle'); await settle(60); const none = await page.getByText('Nothing is called that').count();
  await page.getByLabel('Find a step').fill('words'); await settle(60); await press('Enter'); await settle(150);
  expect('＋: only what can be a part is offered', none === 1);
  await page.locator('.together textarea').fill('Doran.'); await settle(100); await page.locator('.part', { hasText: 'Doran.' }).click(); await settle(80);
  one = await joined(); const line = one.blocks.find(({ kind }) => kind === 'line');
  expect('... words are written below the timeline; they begin behind the chosen one', line && line.start.after === walk.id && (await data()).text[(await scene()).csvFileId].flat().includes('Doran.'), line); await shot('115-words');
  await settings().getByLabel('Seconds', { exact: true }).fill('-0.5'); await press('Enter');
  one = await joined(); expect('half a second before that is over', is(one.blocks.find(({ kind }) => kind === 'line').start, { at: -0.5, after: walk.id }), one.blocks.at(-1));

  await page.evaluate(() => { const s = window.getTestState(); const d = s.projectData; window.setTestState({ ...s, projectData: { ...d, conversations: { ...d.conversations, the_arrest: { ...d.conversations.the_arrest, character: 'doran' } } } }); }); await settle(200);

  // ---- on the stage ----------------------------------------------------------------------------------------------------------------------------------------------------------
  const kept = JSON.stringify(await blocks());
  await page.getByRole('button', { name: '▦ Stage' }).click(); await settle(500); await shot('116-stage');
  const bar = page.getByRole('toolbar', { name: 'Stage' });
  expect('on the stage it is one step; the bars are there', /4 \/ 5/.test(await bar.getByLabel('Step', { exact: true }).textContent()) && (await page.locator('[data-screen="bars"]').count()) === 1, await bar.getByLabel('Step', { exact: true }).textContent());
  await bar.getByRole('button', { name: 'One step back' }).click(); await settle(150); await bar.getByRole('button', { name: 'Play on the map' }).click(); await settle(2600); await shot('117-played');
  await bar.getByRole('button', { name: 'Stop' }).click().catch(() => {}); await settle(100);
  await press('Escape'); await press('Escape'); await settle(200);
  if (await bar.count()) { await bar.getByRole('button', { name: '✕ Close' }).click(); await settle(300); }
  expect('looking changes nothing', JSON.stringify(await blocks()) === kept);

  // ---- out of it ------------------------------------------------------------------------------------------------------------------------------------------------------------
  await page.locator('.chip', { hasText: '+' }).first().click(); await settle(100); await part('looks').click(); await settle(80);
  await settings().getByRole('button', { name: 'Take out' }).click(); await settle(120);
  expect('taken out it is a step of its own behind it', (await joined()).blocks.length === 3 && (await blocks())[4].kind === 'turn' && !('start' in (await blocks())[4]), await blocks());
  await press('Control+z'); expect('one Ctrl+Z', JSON.stringify(await blocks()) === kept);
  const saved = await scene();
  if (process.env.VERDIA_EXPORT ?? '/tmp/verdia-studio-export') {
    const out = `${process.env.VERDIA_EXPORT ?? '/tmp/verdia-studio-export'}-together`;
    await fs.mkdir(out, { recursive: true });
    await fs.writeFile(path.join(out, 'scene.json'), JSON.stringify({ scene: saved, texts: (await data()).text[saved.csvFileId] }));
  }
  await page.locator('.chip', { hasText: '+' }).first().click(); await settle(100);
  await settings().getByRole('button', { name: 'Take apart' }).click(); await settle(120);
  expect('taken apart: one after the other', !(await joined()) && (await blocks()).length === 8, (await blocks()).map(({ kind }) => kind)); await shot('118-apart');
  await settings().getByRole('button', { name: /At the same time/ }).click().catch(() => {}); await settle(120);
  expect('several that are chosen: the button puts them together again', (await joined())?.blocks.length === 4, (await blocks()).map(({ kind }) => kind));

  await page.getByLabel(/the player can skip it/).click(); await settle(80);
  expect('“the player can skip it” is switched off for this scene', (await scene()).skip === false);
  await page.getByLabel(/the player can skip it/).click(); await settle(80);
  expect('... and on: nothing is left in the data', !('skip' in (await scene())));
  await page.setViewportSize({ width: 820, height: 768 }); await settle(250); await page.locator('.chip', { hasText: '+' }).first().click(); await settle(150); await shot('119-narrow');
  expect('without room at the side the settings open below the timeline', (await page.locator('.settings-below').count()) === 1);

  // ---- H5.4.1 -------------------------------------------------------------------------------------------------------------------------------------------------------------------
  // without room at the side; the first chosen one is a wait
  await settings().getByRole('button', { name: 'Take apart' }).click(); await settle(150);
  await chip('wait 1 s').click(); await settle(80); await chip('black bars').click({ modifiers: ['Shift'] }); await settle(120);
  const order = (await blocks()).map(({ kind }) => kind); await shot('120-several-narrow');
  const button = settings().getByRole('button', { name: /At the same time/ });
  expect('without room at the side: several that are chosen have the button too', (await page.locator('.settings-below').count()) === 1 && (await button.count()) === 1 && (await button.isEnabled()) === false, order);
  expect('... and it is said why they cannot be joined', /“wait 1 s” cannot be at the same time/.test(await settings().getByLabel('What stays').textContent()), await settings().textContent());
  await chip('follows Vex').click({ modifiers: ['Shift'] }); await settle(120); await shot('121-first-cannot');
  const under = await page.locator('.settings-below').boundingBox(); const last = await chip('follows Vex').boundingBox();
  expect('... one more: now two can be, the wait stays', (await button.isEnabled()) && /“wait 1 s” stays beside it/.test(await settings().getByLabel('What stays').textContent()) && under.y > last.y, [under, last]);
  await button.click(); await settle(150);
  one = await joined(); expect('... pressed: they are joined, the wait is where it was', one?.blocks.map(({ kind }) => kind).join() === 'screen,line,walk,camera' && (await blocks()).findIndex(({ kind }) => kind === 'wait') < (await blocks()).findIndex(({ kind }) => kind === 'together'), (await blocks()).map(({ kind }) => kind));
  await page.setViewportSize({ width: 1366, height: 768 }); await settle(250);

  // a bar that is copied
  const walks = one.blocks.find(({ kind }) => kind === 'walk').id;
  await part('follows').click(); await settle(80); await settings().getByLabel('After what').selectOption(walks); await settings().getByLabel('Seconds', { exact: true }).first().fill('0.5'); await press('Enter'); await page.locator('[data-scene]').focus(); await part('follows').click(); await settle(80);
  await press('Control+c'); await press('Control+v'); await settle(120);
  one = await joined(); expect('a copied bar keeps its time: it hangs where the first one did', one.blocks.length === 5 && is(one.blocks[4].start, { at: 0.5, after: walks }) && one.blocks[4].id !== one.blocks[3].id, one.blocks); await shot('122-copied');
  await press('Control+z'); one = await joined(); expect('... one Ctrl+Z', one.blocks.length === 4);
  const open = async () => { await page.locator('.chip', { hasText: '+' }).first().click(); await settle(100); };
  await open(); await part('follows').click(); await press('Control+c'); await chip('wait 1 s').click(); await settle(80); await press('Control+v'); await settle(120);
  expect('... pasted outside it is an ordinary step', (await blocks()).filter(({ kind }) => kind === 'camera').length === 1 && !('start' in (await blocks()).find(({ kind }) => kind === 'camera')), await blocks());
  await press('Control+z');

  // a jingle and what hangs on it; somebody who walks behind another; a change
  const add = async (words) => { await page.locator('.together').getByRole('button', { name: /＋/ }).click(); await settle(80); await page.getByLabel('Find a step').fill(words); await settle(60); await press('Enter'); await settle(150); };
  await page.locator('.chip', { hasText: '+' }).first().click(); await settle(100);
  await add('jingle fanfare'); one = await joined(); const jingle = one.blocks.find(({ kind }) => kind === 'sound');
  expect('a jingle on the timeline is as long as its file', /, 2 s\. The scene does not wait/.test(await part('fanfare').getAttribute('title')), await part('fanfare').getAttribute('title'));
  await add('give'); one = await joined(); const change = one.blocks.find(({ kind }) => kind === 'effects');
  expect('＋: a change can be a part; it begins when the jingle is over', change && is(change.start, { at: 0, after: jingle.id }), one.blocks); await settle(100);
  const rang = await part('fanfare').boundingBox(); const gave = await page.locator(`[data-part="${change.id}"]`).boundingBox();
  expect('... and is drawn there', Math.abs(gave.x - rang.x - rang.width) < 3, [rang, gave]); await shot('123-jingle');
  await page.locator('.chip', { hasText: '+' }).first().click(); await settle(100);
  await add('doran behind vex'); one = await joined(); const led = one.blocks.find(({ kind, who }) => kind === 'walk' && who === 'doran');
  expect('(Doran walks behind Vex)', led?.to?.kind === 'behind', one.blocks);
  await add('lyra looks doran'); await settle(100); await shot('124-behind');
  const vex = await part('→ yard').boundingBox(); const behind = await page.locator(`[data-part="${led.id}"]`).boundingBox(); const looking = await part('looks').boundingBox();
  expect('somebody who walks behind another takes as long as that one, and what hangs on them begins then', Math.abs(behind.x + behind.width - vex.x - vex.width) < 3 && Math.abs(looking.x - vex.x - vex.width) < 3, [vex, behind, looking]);
} catch (e) {
  failed++;
  console.log('FAIL stopped:', e.message.split('\n').slice(0, 6).join(' | '), e.stack?.split('\n').find((r) => r.includes('together.mjs')));
  await shot('failed');
}
await close();
console.log(`${failed} failure(s)`);
process.exit(failed ? 1 : 0);
