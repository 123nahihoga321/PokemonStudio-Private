// The scene page (Habitat H4.5a) with keyboard and mouse in a real Chromium, with Studio's own kind of global state. What was written is
// saved to <export>-stranger for the game (custom/tests/world/scenes_studio.rb plays it).
// One-time: npm i --no-save esbuild playwright    Run: node custom/tests/scenes/run.mjs [screenshot folder]
import fs from 'fs/promises';
import path from 'path';
import { openStudio } from '../map/studio.mjs';
const here = path.dirname(new URL(import.meta.url).pathname);
const shots = process.argv[2];
const { browser, url, close } = await openStudio({ store: path.join(here, '../render/tracked_stub.tsx') });

let failed = 0;
const expect = (label, ok, got) => { if (!ok) failed++; console.log(ok ? 'PASS' : 'FAIL', label, ok || got === undefined ? '' : JSON.stringify(got)); };
let page;
const settle = (ms = 60) => page.waitForTimeout(ms);
const open = async (width = 1366, height = 768) => {
  await page?.close();
  page = await browser.newPage({ viewport: { width, height } });
  page.on('pageerror', (e) => { failed++; console.log('FAIL page error:', e.message, e.stack?.split('\n').slice(1, 4).join(' | ')); });
  page.on('console', (m) => { if (m.type() === 'error' && !/404/.test(m.text())) { failed++; console.log('FAIL console:', m.text().slice(0, 300)); } });
  await page.goto(`${url}?page=play`); await page.waitForSelector('.react-flow__node'); await settle(300);
};
const go = async (to) => { await page.evaluate((where) => window.go(where), to); await settle(200); };
const shot = async (name) => shots && page.screenshot({ path: path.join(shots, `${name}.png`) });
const data = () => page.evaluate(() => { const s = window.getTestState(); return { ...s.projectData, text: s.projectText, saving: [...s.savingData.map.keys()] }; });
const scene = async (name) => (await data()).conversations[name];
/** A scene in short: "lyra: words", ["> answer", […]], "sound knock" */
const brief = (blocks, rows) => blocks.map((b) => {
  const words = (id) => rows[id + 1]?.[0] ?? '';
  const label = b.label ? `#${b.label} ` : '';
  if (b.kind === 'line') return `${label}${b.speaker.character ?? (b.speaker.type === 'name' ? words(b.speaker.nameText) : b.speaker.type)}${b.emotion ? ` (${b.emotion})` : ''}: ${words(b.text)}`;
  if (b.kind === 'choice') return b.options.map((o) => [`> ${words(o.text)}`, ...brief(o.blocks, rows)]);
  if (b.kind === 'battle') return [`battle ${b.trainer || b.creature}`, ['won', ...brief(b.win, rows)], ['lost', ...brief(b.lose, rows)]];
  if (b.kind === 'branch') return [`${label}if`, brief(b.then, rows), brief(b.else, rows)];
  return label + [b.kind, b.do, b.file, b.who, b.emotion, b.target].filter(Boolean).join(' ');
});
const written = async (name) => { const d = await data(); const c = d.conversations[name]; return JSON.stringify(brief(c.blocks, d.text[c.csvFileId])); };
const k = { type: (words) => page.keyboard.type(words), press: async (...keys) => { for (const key of keys) await page.keyboard.press(key); } };
const cursor = () => page.evaluate(() => { const a = document.activeElement; return [a?.dataset?.words ?? (a?.hasAttribute('data-scene') ? 'page' : a?.tagName), a?.value, a?.selectionStart]; });
const create = async (name) => { await page.getByLabel('Name of a new scene').fill(name); await k.press('Enter'); await settle(); };
const openScene = async (name) => { await page.locator('[role="button"]', { hasText: new RegExp(`^${name}`) }).first().click(); await settle(); };
/** Fields by the words in them now */
const idOf = (words) => page.evaluate((w) => [...document.querySelectorAll('textarea[data-words]')].find((a) => a.value.startsWith(w))?.dataset.words ?? 'none', words);
const line = async (words) => page.locator(`textarea[data-words="${await idOf(words)}"]`);
const row = async (words) => page.locator(`.line[data-step="${await idOf(words)}"]`);
const chip = (words) => page.locator('.chip', { hasText: words }).first();
const settings = () => page.getByRole('region', { name: 'Settings of the step' });

try {
  // ---- with the keyboard only --------------------------------------------------------------------------------------------------------------------------
  await open(); await go('/world/scenes');
  await create('stranger');
  expect('a new scene is ready to be written: the cursor is in its first line, which is empty', JSON.stringify(await cursor()) === '["b1","",0]');
  await k.type('Lyra: You came.'); expect('"Lyra:" at the start: Lyra speaks', (await page.locator('.speaker').first().textContent()) === 'Lyra' && (await cursor())[1] === 'You came.');
  await k.press('Enter'); await k.type("Someone followed you, didn't they?"); await k.press('Enter');
  await k.type('>Yes'); await k.press('Enter'); await k.type('Then we go now.'); await k.press('Enter');
  await k.press('Backspace'); await settle(30); expect('Backspace on the empty line: back to the line before', (await cursor())[1] === 'Then we go now.');
  await k.press('Enter', 'Enter', 'ArrowUp'); await settle(40); await k.press('ArrowUp'); await settle(40); expect('the arrows go from field to field', (await cursor())[1] === 'Then we go now.');
  await k.press('ArrowDown'); await settle(30); await k.press('Enter'); await settle(30); // the empty line of the answer has the cursor; Enter there leads out of it
  await k.type('>'); await settle(30); await k.type("No, I'm sure"); await k.press('Enter'); await k.type('Look behind you.'); await k.press('Enter', 'Enter');
  await k.type('/knock'); await settle(50); await shot('1-menu'); await k.press('Enter');
  await k.type('/bubble player sho'); await settle(30); await k.press('Enter');
  await k.type('Vex: End of the road.'); await settle(30);
  expect('a name nobody has: asks who that is', (await page.locator('.ask').count()) === 1 && /Nobody is called “Vex” yet/.test(await page.locator('.ask').textContent())); await shot('2-who');
  await k.press('Enter'); await settle(30); expect('Enter: only a name', (await cursor())[1] === 'End of the road.'); await k.press('End', 'Enter');
  await k.type('/battle joe'); await settle(30); await k.press('Enter'); await settle(30);
  expect('written with the keyboard only', (await written('stranger')) === JSON.stringify(['lyra: You came.', "lyra: Someone followed you, didn't they?", [['> Yes', 'lyra: Then we go now.'], ["> No, I'm sure", 'lyra: Look behind you.']], 'sound play knock', 'bubble player exclamation2', 'Vex: End of the road.', ['battle trainer_1', ['won'], ['lost']]]));
  await settings().getByText('losing is allowed').click(); await settle();
  expect('knock, bubble share a row; the battle says who and how; the answers stand side by side', (await page.locator('.chips').first().locator('.chip').count()) === 2 && /Joey, may lose/.test(await chip('Joey').textContent()) && (await page.locator('[aria-label="Answer 1"], [aria-label="Answer 2"]').count()) === 2);
  await page.getByRole('group', { name: 'If the player loses' }).locator('[data-end]').click(); await k.type('Player: Not today…'); await k.press('Enter', 'Enter');
  await k.type('Tomas: Come, quickly.'); await settle(650); await shot('3-stranger');
  expect('after a battle that may be lost: words under "Lost"; two Enters lead out behind the battle', (await written('stranger')).endsWith('["battle trainer_1",["won"],["lost","player: Not today…"]],"tomas: Come, quickly."]'));
  expect('it is marked for saving, and it passes: no problem but the fainted party', (await data()).saving.includes('conversations/stranger') && (await page.getByRole('button', { name: 'Problems', exact: true }).count()) === 1 && /Heal the party/.test(await page.textContent('.hint')));
  const all = await written('stranger');

  // ---- undo, redo --------------------------------------------------------------------------------------------------------------------------------------
  let presses = 0;
  while (!(await page.getByTitle('Undo (Ctrl+Z)').isDisabled()) && presses < 60) { await k.press('Control+z'); presses++; }
  expect(`Ctrl+Z ${presses} times: back to nothing`, (await written('stranger')) === '["narrator: "]' && presses < 60);
  for (let i = 0; i < presses; i++) await k.press('Control+y');
  expect('Ctrl+Y as often: everything is back, words included', (await written('stranger')) === all);
  await (await line('You came.')).click(); await k.press('End'); await k.type(' Good'); await k.press('Control+z'); await settle();
  expect('undo while typing takes back what was typed last', (await (await line('You came.')).inputValue()) === 'You came.' && (await cursor())[0] === 'b1');
  await create('ten'); for (let i = 1; i <= 10; i++) { await k.type(`Line number ${i}`); await k.press('Enter'); }
  expect('ten lines, quickly', (await scene('ten')).blocks.length === 10); for (let i = 0; i < 12; i++) await k.press('Control+z');
  expect('... and all undone', (await written('ten')) === '["narrator: "]');

  // ---- the cursor stays where it is while words are stored ------------------------------------------------------------------------------------------------
  await openScene('stranger'); await (await line('Someone followed')).click(); await k.press('Home'); for (let i = 0; i < 7; i++) await k.press('ArrowRight');
  await k.type(' has'); await settle(700); await k.type(' surely'); await settle(700);
  expect('a pause in the middle of a line does not move the cursor', (await cursor())[1] === "Someone has surely followed you, didn't they?" && (await cursor())[2] === 18);
  await k.press('Enter'); await settle();
  expect('Enter in the middle splits the line there', /"lyra: Someone has surely","lyra: followed you/.test(await written('stranger')) && (await cursor())[2] === 0);
  await k.press('Backspace'); await settle(); expect('Backspace at its start puts them together again', /"lyra: Someone has surely followed you/.test(await written('stranger')));
  await k.press('Home', 'Tab'); await settle(); const turned = await written('stranger'); await k.press('Shift+Tab'); await settle();
  expect('Tab at the start: the next one of the scene speaks, Shift+Tab: the one before', /"Vex: Someone has/.test(turned) && /"lyra: Someone has/.test(await written('stranger')));
  await k.press('End', 'Shift+Enter', 'Shift+Enter'); await k.type('Well?'); await k.press('Enter', 'Escape'); await settle();
  expect('an empty row starts the next message box: a line of its own', /didn't they\?","lyra: Well\?"/.test(await written('stranger')) && (await (await line('Someone')).inputValue()).endsWith('they?'));
  await (await row('Well?')).hover(); await (await row('Well?')).locator('.handle').click(); await k.press('Delete'); await settle(); expect('a chosen line is deleted with Delete', !/Well/.test(await written('stranger')), [await cursor(), await written('stranger'), await settings().textContent()]);

  // ---- moving, into paths and out of them -------------------------------------------------------------------------------------------------------------------
  await chip('knock').click(); await settle(); expect('a chip shows its settings at the side', (await settings().getByLabel('Volume').inputValue()) === '100'); expect('the name of the file can be read', (await settings().locator('code').boundingBox()).width > 30); await shot('4-sound');
  await page.locator('[data-scene]').press('Alt+ArrowUp'); await settle(); expect('Alt+↑: into the last answer', /Look behind you.","sound play knock"\]/.test(await written('stranger')));
  await k.press('Alt+ArrowUp', 'Alt+ArrowUp'); await settle(); expect('… up in it, and into the one before', /Then we go now.","sound play knock"\],\["> No/.test(await written('stranger')));
  await k.press('Alt+ArrowUp', 'Alt+ArrowUp'); await settle(); expect('… and out in front of the question', /"sound play knock",\[\["> Yes"/.test(await written('stranger')));
  await k.press('Control+z', 'Control+z', 'Control+z', 'Control+z', 'Control+z'); await settle();
  await chip('knock').dragTo((await line('Then we go now.')), { targetPosition: { x: 20, y: 24 } }); await settle(); expect('dragged into an answer', /Then we go now.","sound play knock"\]/.test(await written('stranger')));
  await chip('knock').dragTo(chip('player'), { targetPosition: { x: 4, y: 8 } }); await settle(); expect('... and back in front of another chip', /\],"sound play knock","bubble player/.test(await written('stranger')));

  // ---- several at once, copy, cut, paste --------------------------------------------------------------------------------------------------------------------
  await chip('knock').click(); await (await row('End of the road.')).click({ modifiers: ['Shift'], position: { x: 200, y: 10 } }); await settle();
  expect('Shift and click: three steps', /3 steps/.test(await settings().textContent())); await shot('5-several');
  await k.press('Control+c'); await create('copy_here'); await k.press('Control+v'); await settle();
  expect('... copied into another scene, with words of their own', (globalThis.got = await written('copy_here')) === '["sound play knock","bubble player exclamation2","Vex: End of the road."]' && (await scene('copy_here')).nextTextId > 1, globalThis.got);
  await k.press('Control+x'); await settle(); expect('cut', (await written('copy_here')) === '[]');
  const clip = (text) => page.evaluate((words) => { const e = new DataTransfer(); e.setData('text/plain', words); document.activeElement.dispatchEvent(new ClipboardEvent('paste', { clipboardData: e, bubbles: true, cancelable: true })); }, text);
  await page.locator('[data-end="scene"]').click(); await clip('Lyra (happy): The bridge is fixed!\nGuard: Halt!\nGuard: You there.\n> Me?\n  Guard: Yes, you.\n[effects: nope.x + 1]\n[wait 2]\n'); await settle();
  expect('a written dialogue is pasted at the cursor; what cannot be read stays as words and is reported', (globalThis.got = await written('copy_here')) === JSON.stringify(['lyra (happy): The bridge is fixed!', 'Guard: Halt!', 'Guard: You there.', [['> Me?', 'Guard: Yes, you.']], 'narrator: [effects: nope.x + 1]', 'wait']) && /One row could not be read.*nothing in Memory is called “?"?nope.x/s.test(await page.textContent('.unread')), globalThis.got); await shot('6-pasted');
  expect('... and stays marked', (await page.locator('.line.wrong').count()) === 1);
  await (await line('Halt!')).click(); await clip('Freeze!'); await settle(); expect('one row is pasted into the words by the browser: the page leaves it alone', (await scene('copy_here')).blocks.length === 6);
  await clip('Lyra: One.\nLyra: Two.'); await settle(); expect('several rows go behind the line with the cursor', /"Guard: Halt!","lyra: One.","lyra: Two.","Guard: You there."/.test(await written('copy_here')));

  // ---- headings, back to, folding ----------------------------------------------------------------------------------------------------------------------------
  await create('parts'); await k.type('Lyra: Ready?'); await k.press('Enter'); await k.type('# At the quay'); await k.press('Enter'); await k.type('Here we are.'); await k.press('Enter'); await k.type('And now?'); await k.press('Enter'); await k.type('/back quay'); await settle(30); await k.press('Enter'); await settle(650);
  expect('"# At the quay" names what follows; "back to" finds it', (globalThis.got = await written('parts')) === JSON.stringify(['lyra: Ready?', '#at_the_quay lyra: Here we are.', 'lyra: And now?', 'jump at_the_quay']) && /back to At the quay/.test(await chip('back to').textContent()), globalThis.got);
  const heading = page.getByLabel('Heading', { exact: true }).first(); await heading.fill('On the pier'); await heading.press('Enter'); await settle();
  expect('another name for it: "back to" follows', /#on_the_pier.*jump on_the_pier/.test(await written('parts'))); await shot('7-heading');
  await page.getByTitle('Fold this part').click(); await settle(); expect('folded', (await page.locator('textarea[data-words]').count()) === 1 && /… 3 steps/.test(await page.textContent('.steps .heading')), [await page.locator('textarea[data-words]').count(), await page.locator('.steps .heading').allTextContents(), await cursor()]);
  await page.getByTitle('Show this part').click(); await (await row('Here we are.')).hover(); await (await row('Here we are.')).locator('.handle').click(); await k.press('Delete'); await settle();
  expect('deleting the first line of a part keeps its heading', /"#on_the_pier lyra: And now\?"/.test(await written('parts')));
  await page.locator('[data-end="scene"]').click(); await k.type('# The end'); await page.locator('h3').first().click(); await settle(650);
  expect('a heading at the end is not lost when one clicks elsewhere', /"#the_end lyra: "\]$/.test(await written('parts')));

  // ---- with the mouse only ------------------------------------------------------------------------------------------------------------------------------------
  const pickStep = async (name) => { await page.getByRole('option', { name }).first().click(); await settle(); };
  await page.getByLabel('Name of a new scene').fill('mouse'); await page.getByRole('button', { name: '＋ New' }).click(); await settle();
  await page.locator('.speaker').first().click(); await settle(); await shot('8-speaker'); await page.getByRole('option', { name: 'Tomas', exact: true }).click(); await settle(); await k.type('Look.');
  await (await row('Look.')).hover(); await page.getByTitle('Add a step here').first().click(); await settle(); await shot('9-all-steps'); await pickStep('Go to a place, through black');
  expect('"Go to, through black" is three blocks and one chip', (await scene('mouse')).blocks.map((b) => b.kind).join() === 'line,screen,go_to,screen' && (await page.locator('.chip').count()) === 1 && (await page.locator('.chip.wrong').count()) === 1);
  await settings().getByRole('button', { name: 'Choose where…' }).click(); await settle(100); const where = page.getByRole('dialog', { name: 'Where does the player go?' }); await where.locator('[data-map="map014"]').click(); await settle(300);
  const area = await where.locator('[data-target-map]').boundingBox(); await page.mouse.click(area.x + area.width / 2, area.y + area.height / 2); await settle(100);
  const seconds = settings().getByLabel('Seconds of black'); await seconds.fill('1,5'); await seconds.press('Enter'); await settle(); let blocks = (await scene('mouse')).blocks;
  expect('a place, and one time for both halves', blocks[2].to?.map === 14 && blocks[1].seconds === 1.5 && blocks[3].seconds === 1.5 && (await page.locator('.chip.wrong').count()) === 0 && /through black/.test(await page.textContent('.chip')));
  await shot('10-through-black'); await settings().getByRole('button', { name: '＋ While it is dark' }).click(); await settle(); expect('an empty line in between shows them as three', (await page.locator('.chip').count()) === 3); await k.type('The footsteps fade away.'); await settle(650);
  expect('... and it stays there', (await scene('mouse')).blocks.map((b) => b.kind).join() === 'line,screen,line,go_to,screen'); await page.locator('[data-end="scene"]').click(); await page.locator('h3').first().click(); await settle();
  expect('an empty line that is left is gone', (await scene('mouse')).blocks.length === 5 && (await page.locator('textarea[data-words]').count()) === 2);
  await page.locator('.row').last().hover(); await page.getByTitle('Add a step here').last().click(); await settle(); await pickStep('Question with answers');
  await page.getByRole('button', { name: '＋ Answer', exact: true }).click(); await settle(); await k.type('Maybe'); await settle(); expect('three answers side by side', (await page.locator('.tabs').count()) === 0 && (await page.locator('.path').count()) === 3, [await page.locator('.tabs').count(), await page.locator('.path').count(), await page.locator('.paths').evaluate((x) => x.clientWidth)]); expect('nothing is cut off at 1366 x 768', await page.evaluate(() => document.querySelector('.side').getBoundingClientRect().right <= innerWidth)); await shot('11-three');
  await page.getByRole('button', { name: '＋ Answer', exact: true }).click(); await settle(); await k.type('Never'); await settle(650); expect('four: as tabs', (await page.locator('.tabs button').count()) === 4 && (await page.locator('.path').count()) === 1);
  await settings().getByText('the cancel key picks it').click(); await settle(); await page.getByRole('tab', { name: 'No', exact: true }).click(); await page.locator('.path input').click(); await settle(); await settings().getByTitle('Remove this answer and what follows it').click(); await settle();
  blocks = (await scene('mouse')).blocks; expect('an answer removed; the cancel key still picks the same one', blocks.at(-1).options.length === 3 && blocks.at(-1).cancel === 2 && (await data()).text[(await scene('mouse')).csvFileId][blocks.at(-1).options[2].text + 1][0] === 'Never');
  await (await line('Look.')).click(); await settings().getByLabel('Emotion').selectOption('happy'); await settings().getByRole('button', { name: '▸ Then' }).click(); await settings().getByLabel('Add effect').selectOption('heal_party'); await settle();
  expect('emotion and effects are small chips behind the words', (await (await row('Look.')).locator('.note').allTextContents()).join('|') === 'happy|then heal the party');
  await settings().getByTitle('Bold').click(); await settle(650); expect('markers go into the words, where the cursor is', /Look.*\\s\[b\]\\s\[r\]/.test(await (await line('Look')).inputValue())); await shot('12-mouse');
  await page.getByTitle('More', { exact: true }).click(); await page.getByRole('menuitem', { name: 'Copy as text' }).click(); await settle(); expect('the whole scene as text', (await page.getByRole('status').count()) === 1);

  // ---- nothing changes by looking; Used by and Problems lead to the step ----------------------------------------------------------------------------------------
  const before = JSON.stringify(await scene('stranger')); await openScene('stranger'); for (const area2 of await page.locator('[data-words]').all()) await area2.click(); await chip('Joey').click(); await openScene('parts');
  expect('going through a scene changes nothing in it', JSON.stringify(await scene('stranger')) === before);
  await page.getByRole('button', { name: /Problems/ }).click(); await page.getByRole('button', { name: 'Show it' }).first().click(); await settle(); expect('a problem leads to its step', (await page.locator('.line.picked').count()) === 1);
  await page.evaluate(() => { const s = window.getTestState(); const c = s.projectData.conversations; const add = (b) => (b.id === 'b2' ? { ...b, effects: [{ kind: 'set_state', uid: 1, value: true }] } : b); window.setTestState({ ...s, projectData: { ...s.projectData, conversations: { ...c, stranger: { ...c.stranger, blocks: c.stranger.blocks.map(add) } } } }); });
  await go('/world/memory'); await page.locator('[role="button"]', { hasText: /bridge.repaired/i }).first().click(); await settle(); await page.getByLabel('Changed by').getByRole('button', { name: 'stranger' }).click(); await settle(200);
  expect('Used by opens the right step of a scene', (await page.locator('.line.picked textarea').inputValue()).startsWith('Someone'));

  // ---- what was written, for the game ------------------------------------------------------------------------------------------------------------------------------
  const d = await data(); const folder = `${process.env.VERDIA_EXPORT ?? '/tmp/verdia-studio-export'}-stranger`;
  await fs.rm(folder, { recursive: true, force: true }); await fs.mkdir(folder, { recursive: true });
  await fs.writeFile(`${folder}/scenes.json`, JSON.stringify(Object.values(d.conversations)));
  await fs.writeFile(`${folder}/texts.json`, JSON.stringify(Object.fromEntries(Object.values(d.conversations).map((c) => [c.csvFileId, d.text[c.csvFileId].slice(1).map((r) => r[0])]))));

  // ---- in a line card, where it is narrow --------------------------------------------------------------------------------------------------------------------------
  await go('/world/characters'); await page.locator('[role="button"]', { hasText: 'Tomas' }).first().click(); await page.locator('button.tab', { hasText: 'Lines' }).click(); await settle(); await page.locator('[data-line="1"] [role="button"]').first().click(); await settle();
  const card = page.locator('[data-line="1"]'); await card.getByLabel('Then play').selectOption('inline'); await settle(); await k.type('Did you see it?'); await k.press('Enter'); await k.type('>Yes'); await k.press('Enter'); await k.type('Player: I did.'); await settle(650);
  const inline = async () => { const s = await data(); const t = s.characters.tomas; return JSON.stringify(brief(t.lines[0].scene.blocks, s.text[t.csvFileId])); };
  expect('a scene inside a line is written the same way', (await inline()) === '["tomas: Did you see it?",[["> Yes","player: I did."]]]'); await shot('13-inline');
  await card.locator('.line').first().hover(); await card.locator('.gear').first().click(); await settle(); expect('its settings open below the step', (await card.getByRole('region', { name: 'Settings of the step' }).getByLabel('Emotion').count()) === 1); await shot('14-inline-settings');
  await (await line('I did.')).click(); await k.press('Control+z'); await settle(); expect('undo works there too', (await inline()) !== '["tomas: Did you see it?",[["> Yes","player: I did."]]]');
  await go('/world/view'); await settle(500); await page.locator('[data-row^="p:map012"]').first().click(); await settle(300);
  await page.getByLabel(/^Add a line/).last().click(); await settle(200); const mapCard = page.locator('[data-line]').filter({ has: page.getByLabel('Then play') }).last(); await mapCard.getByLabel('Then play').selectOption('inline'); await settle();
  await k.type('Off with you.'); await k.press('Enter'); await k.type('/dark'); await settle(30); await k.press('Enter'); await k.type('Player: Hm.'); await k.press('Enter'); await settle(650);
  const box = await mapCard.locator('[data-scene]').boundingBox(); expect(`on the map (${Math.round(box.width)} px): fits, name above the words`, (await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)) && (await mapCard.locator('.narrow').count()) > 0); await shot('15-map-card');
  await k.press('Control+z'); await settle(); expect('the map has one undo: the same one', (await page.locator('textarea[data-words]').count()) < 3 || !/Hm\./.test(await mapCard.textContent()));

  // ---- ▶ Play this scene (H4.5b) --------------------------------------------------------------------------------------------------------------------------------------
  await open();
  const night = { kind: 'period', periods: ['night'] };
  await page.evaluate((when) => {
    const s = window.getTestState(); const p = s.projectData; const t = p.characters.tomas; const place = (key, map, x, y, direction, w = null) => ({ key, map, x, y, direction, spot: '', event: '', when: w, activity: undefined });
    const say = (id, text) => ({ id, kind: 'line', speaker: { type: 'narrator' }, emotion: '', text, side: '', effects: [] });
    const c = (id, dbSymbol, blocks, texts, character = '') => { rows[600500 + id] = [['en', 'fr'], ...texts.map((x) => [x, ''])]; return { klass: 'Conversation', id: 90 + id, dbSymbol, csvFileId: 600500 + id, path: '', tags: [], character, notes: '', blocks, nextTextId: texts.length, nextBlockId: 50 }; };
    const rows = {};
    const scenes = [
      c(1, 'pp_quay', [say('b1', 0), { id: 'b2', kind: 'screen', do: 'dark', seconds: 0.5, wait: true }, { id: 'b3', kind: 'go_to', to: { map: 13, x: 4, y: 6, direction: 8, door: 0, spot: '' } }, say('b4', 1), { id: 'b5', kind: 'screen', do: 'normal', seconds: 0.5, wait: true }, say('b6', 2)], ['Look at the quay.', 'It is dark.', 'Light again.']),
      c(2, 'pp_alone', [say('b1', 0)], ['Nobody plays me.']),
      c(3, 'pp_fight', [say('b1', 0), { id: 'b2', kind: 'battle', with: 'trainer', trainer: 'trainer_1', creature: '', level: 5, canLose: true, canFlee: true, win: [], lose: [], flee: [] }], ['Fight!'], 'tomas'),
    ];
    const lines = [{ ...t.lines[0], key: 1, scene: { conversation: 'pp_quay' } }];
    window.setTestState({ ...s, projectText: { ...s.projectText, ...rows }, projectData: { ...p, conversations: { ...p.conversations, ...Object.fromEntries(scenes.map((x) => [x.dbSymbol, x])) }, characters: { ...p.characters, tomas: { ...t, lines, places: [place('p1', 13, 5, 5, 2, when), place('p2', 12, 10, 12, 2)] } } } });
  }, night);
  const started = async () => { await settle(250); return page.evaluate(() => window.started?.at(-1)); };
  const count = () => page.evaluate(() => window.started?.length ?? 0);
  const toPlay = page.getByRole('button', { name: '▶ Play', exact: true }); const about = page.getByRole('button', { name: 'Where and when it is played' });
  const starts = [];
  await go('/world/scenes'); await openScene('pp_quay');
  expect('the button says where and when: next to who plays it, a new game', (await about.textContent()).trim() === 'next to Tomas · a new game ▾', await about.textContent()); await shot('17-play');
  await (await line('Look at')).click(); await k.press('End'); await k.type(' Now!'); await toPlay.click();
  let start = await started();
  expect('▶ Play: the game is told the scene and who it is about', JSON.stringify(start.scene) === JSON.stringify({ name: 'pp_quay', who: 'tomas', nextTo: 'tomas' }) && start.facts.time === '12:00', start);
  expect('... after the words typed just before are saved', await page.evaluate(() => { const at = window.api.order; return at.lastIndexOf('saveProjectTexts') >= 0 && at.lastIndexOf('saveProjectTexts') < at.lastIndexOf('start'); }) && (await data()).text[600501][1][0] === 'Look at the quay. Now!' && (await data()).saving.length === 0, await data().then((x) => x.saving));
  starts.push({ start, at: [12, 10, 13], said: ['Look at the quay. Now!', 'It is dark.', 'Light again.'] });
  await (await row('It is dark')).hover(); await (await row('It is dark')).locator('.handle').click(); await settle(); await settings().getByRole('button', { name: '▶ Play from here' }).click(); start = await started(); await shot('18-from-here');
  expect('▶ from a step: the place and the dark screen before it, nobody to stand next to', start.scene.from === 'b4' && start.scene.nextTo === '' && start.scene.who === 'tomas' && start.scene.before.goTo.map === 13 && start.scene.before.screen.do === 'dark' && Object.keys(start.scene.before).length === 2, start.scene);
  starts.push({ start, at: [13, 4, 6], said: ['It is dark.', 'Light again.'], dark: true });
  await openScene('pp_alone'); let n = await count(); await toPlay.click(); await settle(300);
  const ask = page.getByRole('dialog', { name: 'Where is the scene played?' }); expect('nobody plays it: asks where, once', (await ask.count()) === 1 && (await count()) === n); await shot('19-where');
  await ask.locator('[data-map="map013"]').click(); await settle(300); const ground = await ask.locator('[data-target-map]').boundingBox(); await page.mouse.click(ground.x + ground.width / 2, ground.y + ground.height / 2); start = await started();
  expect('... then starts on that tile', start.place?.map === 13 && start.scene.nextTo === '' && (await ask.count()) === 0, start); starts.push({ start, at: [13, start.place?.x, start.place?.y], said: ['Nobody plays me.'] });
  await openScene('pp_quay'); await openScene('pp_alone'); n = await count(); await toPlay.click(); await started(); expect('... and remembers it', (await count()) === n + 1 && /^on /.test(await about.textContent()));
  await openScene('pp_fight'); n = await count(); await toPlay.click(); await settle(300); const warned = page.getByRole('alertdialog', { name: 'Before it is played' });
  expect('a battle and no Pokémon: says so first', (await count()) === n && /the battle counts as lost/.test(await warned.textContent()) && /Checkpoints/.test(await warned.textContent())); await shot('20-no-party');
  await page.evaluate(() => { const checkpoint = (dbSymbol, name, party, facts = {}) => JSON.stringify({ klass: 'Checkpoint', dbSymbol, name, party, facts }); const a = window.api; a.files.checkpoint_1 = checkpoint('checkpoint_1', 'Act 1', [{ specie: 'pikachu', form: 0, shinySetup: { kind: 'automatic', rate: -1 }, levelSetup: { kind: 'fixed', level: 9 }, randomEncounterChance: 1, expandPokemonSetup: [] }]); a.files.checkpoint_2 = checkpoint('checkpoint_2', 'At night', null, { time: '23:00', period: 'night' }); window.dispatchEvent(new Event('focus')); }); await settle(200);
  await warned.getByRole('button', { name: '▶ From “Act 1”' }).click(); start = await started(); expect('... and offers the checkpoints that have one', start.name === 'Act 1' && start.party.length === 1 && start.scene.nextTo === 'tomas' && /Act 1/.test(await about.textContent()) && (await warned.count()) === 0, start);
  await about.click(); await settle(); await page.getByRole('group', { name: 'Where and when' }).getByLabel('When it is played').click(); await settle(); await page.getByRole('option', { name: 'At night' }).click().catch(() => page.getByRole('group', { name: 'Where and when' }).getByLabel('When it is played').selectOption({ label: 'At night' })); await settle(); await shot('21-choices');
  expect('another moment: no party again, which is said below the choices', /At night/.test(await about.textContent()) && /⚠ There is a battle in it, and in “At night”/.test(await page.getByRole('group', { name: 'Where and when' }).textContent())); await toPlay.click(); await settle(); await page.getByRole('button', { name: 'Play anyway' }).click(); start = await started(); n = await count(); await toPlay.click(); await started();
  expect('"Play anyway" is asked once', start.facts.time === '23:00' && (await count()) === n + 1); starts.push({ start: { ...start, scene: { ...start.scene, from: undefined, name: 'pp_quay' } }, at: [13, 5, 6], said: ['Look at the quay. Now!', 'It is dark.', 'Light again.'] });
  await page.getByLabel('Where it is played').selectOption('a place'); await settle(300); await ask.locator('[data-map="map012"]').click(); await settle(300); n = await count(); const other = await ask.locator('[data-target-map]').boundingBox(); await page.mouse.click(other.x + other.width / 2, other.y + other.height / 2); await settle(300);
  expect('another place is only remembered, not started', (await count()) === n && /on Verdale Harbour/.test(await about.textContent()));
  await go('/world/characters'); await page.locator('[role="button"]', { hasText: 'Tomas' }).first().click(); await page.locator('button.tab', { hasText: 'Lines' }).click(); await settle(); await page.locator('[data-line="1"] [role="button"]').first().click(); await settle(); await toPlay.click(); start = await started();
  expect('at a line that plays a scene: the line first', start.scene.speaker === 'tomas' && start.scene.line === 1 && start.scene.nextTo === 'tomas' && !start.scene.name, start.scene); await shot('22-line');
  starts.push({ start: { ...start, facts: { time: '12:00' } }, at: [12, 10, 13], said: [(await data()).text[700000][3][0], 'Look at the quay. Now!', 'It is dark.', 'Light again.'] });
  await page.getByLabel('Then play').selectOption('inline'); await settle(); await k.type('Come with me.'); await k.press('Enter'); await k.type('Hurry.'); await k.press('Enter'); await settle(650); await toPlay.click(); start = await started();
  expect('... also written there', start.scene.line === 1 && !start.scene.from); await page.locator('.line').nth(1).hover(); await page.locator('.gear').nth(1).click(); await settle(); await page.getByRole('button', { name: '▶ Play from here' }).click(); start = await started(); expect('... from one of its steps', start.scene.from === 'b2' && start.scene.speaker === 'tomas', start.scene); await shot('23-inline');
  await go('/world/view'); await settle(500); await page.locator('[data-row^="p:map012"]').first().click(); await settle(300); await page.getByLabel(/^Add a line/).last().click(); await settle(200);
  const own = page.locator('[data-line]').filter({ has: page.getByLabel('Then play') }).last(); await own.getByLabel('Then play').selectOption('inline'); await settle(); await k.type('My own words.'); await settle(650); n = await count(); await own.getByRole('button', { name: '▶ Play', exact: true }).click(); await settle(300);
  expect('someone who is not on the map yet: says so first', (await count()) === n && /Old villager is not there at that moment/.test(await own.getByRole('alertdialog').textContent())); await shot('24-map'); await own.getByRole('button', { name: 'Cancel' }).click();
  await page.getByRole('button', { name: /^As if:/ }).click(); await settle(); const rod = page.getByLabel(/^old.rod$/i); await rod.selectOption('stage:find'); await settle(); await page.keyboard.press('Escape'); await settle();
  await own.getByRole('button', { name: '▶ Play', exact: true }).click(); start = await started(); await shot('26-as-if-after'); expect('what "As if" shows on the map is what is played', (await count()) === n + 1 && start.facts['quest:old_rod'] === 'stage:find' && /as if/.test(await own.getByRole('button', { name: 'Where and when it is played' }).textContent()), start);
  expect('a line all villagers have, on the map: beside the one that is picked there', start.scene.who === 'map012#1' && start.scene.nextTo === 'map012#1' && start.scene.speaker === '@old_villager', start.scene); await shot('25-as-if');
  const placed = (await data()).eventPlacements.map012.placements.find((x) => `map012#${x.uid}` === start.scene.who); starts.push({ start, beside: [12, placed.x, placed.y], said: ['My own words.'] });
  {
    const all2 = await data(); const out = `${process.env.VERDIA_EXPORT ?? '/tmp/verdia-studio-export'}-play`; await fs.rm(out, { recursive: true, force: true });
    for (const name of ['eventPlacements', 'characters', 'characterTypes', 'events', 'worldStates', 'quests', 'conversations']) { await fs.mkdir(`${out}/Data/Studio/${name}`, { recursive: true }); for (const [id, one] of Object.entries(all2[name] ?? {})) await fs.writeFile(`${out}/Data/Studio/${name}/${id}.json`, JSON.stringify(one, null, 2)); }
    // the line of Tomas as it was when it named a scene
    const tomas2 = { ...all2.characters.tomas, lines: all2.characters.tomas.lines.map((l) => ({ ...l, scene: { conversation: 'pp_quay' } })) }; await fs.writeFile(`${out}/Data/Studio/characters/tomas.json`, JSON.stringify(tomas2));
    await fs.writeFile(`${out}/starts.json`, JSON.stringify(starts)); await fs.writeFile(`${out}/texts.json`, JSON.stringify(Object.fromEntries(Object.entries(all2.text).map(([id, rows]) => [id, rows.slice(1).map((r) => r[0])]))));
  }

  // ---- a long scene ------------------------------------------------------------------------------------------------------------------------------------------------
  await page.evaluate(() => {
    const s = window.getTestState(); const rows = [['en', 'fr']]; const text = (words) => rows.push([words, '']) - 2; let n = 0; const id = () => `b${++n}`;
    const say = (i) => ({ id: id(), kind: 'line', speaker: { type: 'character', character: i % 3 ? 'lyra' : 'tomas' }, emotion: '', text: text(`Line ${i}: something is said here that is about as long as a line usually is.`), side: '', effects: [] });
    const blocks = Array.from({ length: 400 }, (_, i) => (i % 8 === 7 ? { id: id(), kind: 'wait', seconds: 1 } : i % 40 === 20 ? { id: id(), kind: 'choice', options: ['Yes', 'No'].map((w) => ({ text: text(w), effects: [], blocks: [say(i), say(i + 1), say(i + 2), say(i + 3), say(i + 4)] })) } : say(i)));
    const long = { klass: 'Conversation', id: 99, dbSymbol: 'zz_long', csvFileId: 609999, path: '', tags: [], character: '', notes: '', blocks, nextTextId: rows.length - 1, nextBlockId: n + 1 };
    window.long = n; window.setTestState({ ...s, projectData: { ...s.projectData, conversations: { ...s.projectData.conversations, zz_long: long } }, projectText: { ...s.projectText, 609999: rows } });
  });
  await go('/world/scenes'); await openScene('pp_alone'); await settle(300);
  /** until the page has been drawn: the work of an input and what follows it */
  const timed = (run) => page.evaluate(async (what) => { const start = performance.now(); await new Function(`return (async () => { ${what} })()`)(); document.body.getBoundingClientRect(); const work = performance.now() - start; await new Promise((ok) => requestAnimationFrame(() => setTimeout(ok))); return work; }, run);
  const middle = async (run, times = 9) => { const all2 = []; for (let i = 0; i < times; i++) { all2.push(await timed(run)); await settle(40); } return all2.sort((a, b) => a - b)[Math.floor(times / 2)]; };
  const opening = await timed(`[...document.querySelectorAll('[role="button"]')].find((x) => x.textContent.startsWith('zz_long')).click()`); await settle(300); await shot('16-long');
  const total = await page.evaluate(() => window.long);
  const letter = await middle(`const a = document.querySelectorAll('textarea[data-words]')[150]; if (document.activeElement !== a) { a.focus(); } a.setRangeText('x', 3, 3, 'end'); a.dispatchEvent(new Event('input', { bubbles: true }));`);
  await settle(700);
  const change = await middle(`const c = [...document.querySelectorAll('[aria-label="Emotion"]')][0]; c.value = c.value === 'happy' ? 'sad' : 'happy'; c.dispatchEvent(new Event('change', { bubbles: true }));`);
  console.log(`     ${total} steps: opens in ${Math.round(opening)} ms, a letter ${letter.toFixed(1)} ms, a changed step ${Math.round(change)} ms`);
  expect('500 steps: opens < 300 ms', total >= 490 && opening < 300); expect('... a typed letter < 16 ms', letter < 16); expect('... a changed step < 50 ms', change < 50);
} catch (e) {
  failed++;
  console.log('FAIL stopped:', e.message.split('\n').slice(0, 6).join(' | '), e.stack?.split('\n').find((r) => r.includes('run.mjs')));
  await shot('failed');
}
await close();
console.log(`${failed} failure(s)`);
process.exit(failed ? 1 : 0);
