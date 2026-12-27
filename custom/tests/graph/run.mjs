// Mouse and keyboard on the event graph, a quest's stage graph and the Quest graph, in a real Chromium.
// Needs: npm i --no-save esbuild playwright (and a Chromium: CHROMIUM=/path/to/chrome). Run: node custom/tests/graph/run.mjs [screenshot folder]
import { build } from 'esbuild';
import { createRequire } from 'module';
import fs from 'fs/promises';
import http from 'http';
import os from 'os';
import path from 'path';
const { chromium } = createRequire(process.env.PLAYWRIGHT ?? import.meta.url)('playwright');
const here = path.dirname(new URL(import.meta.url).pathname);
const out = await fs.mkdtemp(path.join(os.tmpdir(), 'verdia-graph-'));
const shots = process.argv[2];
await build({
  entryPoints: [path.join(here, 'graph_entry.tsx')], bundle: true, platform: 'browser', format: 'iife', jsx: 'automatic', outfile: path.join(out, 'graph.js'), logLevel: 'error',
  define: { 'process.env.NODE_ENV': '"production"', 'import.meta.env': '{}', global: 'window' },
  loader: { '.png': 'dataurl', '.ttf': 'dataurl', '.woff': 'dataurl', '.woff2': 'dataurl', '.otf': 'dataurl' },
  alias: { '@src/GlobalStateProvider': path.join(here, '../render/world_stub.tsx'), '@src/i18n': path.join(here, '../render/i18n_stub.ts') },
  plugins: [
    { name: 'svg', setup(b) { b.onLoad({ filter: /\.svg$/ }, () => ({ contents: 'export default () => null;', loader: 'js' })); } },
    { name: 'select-options', setup(b) { b.onLoad({ filter: /hooks[\\/]useSelectOptions\.ts$/ }, async (args) => {
      const marker = 'export const addSelectOption = (key: TextSourceKey, state: State) => {';
      return { contents: (await fs.readFile(args.path, 'utf8')).replace(marker, `${marker}\n  if ((globalThis as any).__SKIP_SELECT_OPTIONS__) return;`), loader: 'ts' };
    }); } },
  ],
});
// window.api comes from Electron; Studio reads it while its files load
const api = `window.__SKIP_SELECT_OPTIONS__ = true; window.api = { isDev: false, platform: 'linux', shortcut: { on: () => {}, removeListener: () => {} }, worldStateImportSources: (_, done) => (done({ switches: [], variables: [] }), () => {}) };`;
await fs.writeFile(path.join(out, 'index.html'), '<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="graph.css"><style>html,body,#root{height:100%;margin:0}#root{display:flex;height:100vh}</style><div id="root"></div><div id="dialogs"></div><script>' + api + '</script><script src="graph.js"></script>');
const server = http.createServer(async (req, res) => {
  const file = path.join(out, path.basename(new URL(req.url, 'http://x').pathname) || 'index.html');
  try { const body = await fs.readFile(file); res.setHeader('content-type', { '.js': 'text/javascript', '.css': 'text/css' }[path.extname(file)] ?? 'text/html'); res.end(body); } catch { res.statusCode = 404; res.end(); }
}).listen(0, '127.0.0.1');
await new Promise((done) => server.once('listening', done));
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined, args: ['--no-sandbox'] });

let failed = 0;
const expect = (label, ok) => { if (!ok) failed++; console.log(ok ? 'PASS' : 'FAIL', label); };
let page;
const open = async (name) => {
  await page?.close();
  page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  page.on('pageerror', (e) => { failed++; console.log('FAIL page error:', e.message); });
  await page.goto(`http://127.0.0.1:${server.address().port}/?page=${name}`);
  if (name === 'stages') await page.getByRole('button', { name: /^Stages/ }).click();
  await page.waitForSelector('.react-flow__node');
  await settle(500);
};
/** Longer than the time in which two changes count as one undo step */
const settle = (ms = 320) => page.waitForTimeout(ms);
const box = (selector) => page.locator(selector).first().boundingBox();
const middle = async (selector) => { const b = await box(selector); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };
const node = (id) => `.react-flow__node[data-id="${id}"]`;
const handle = (id, name, type) => `${node(id)} .react-flow__handle.${type}${name ? `[data-handleid="${name}"]` : ''}`;
const drag = async (from, to) => {
  await page.mouse.move(from.x, from.y); await page.mouse.down();
  await page.mouse.move(from.x + 8, from.y + 8, { steps: 3 }); await page.mouse.move(to.x, to.y, { steps: 12 });
  await page.mouse.up(); await settle();
};
/** A point on an arrow, away from its ends */
const onArrow = (id, part = 0.35) => page.evaluate(([edge, at]) => {
  const line = document.querySelector(`.react-flow__edge[data-id="${edge}"] .react-flow__edge-path`);
  const p = line.getPointAtLength(line.getTotalLength() * at).matrixTransform(line.getScreenCTM());
  return { x: p.x, y: p.y };
}, [id, part]);
/** The head of an arrow: just in front of the block it points to */
const head = (id) => onArrow(id, 0.97);
const click = async (p, options) => { await page.mouse.click(p.x, p.y, options); await settle(80); };
const press = async (key) => { await page.keyboard.press(key); await settle(); };
const menu = async (label) => { await page.locator('[role="menu"] button', { hasText: label }).click(); await settle(); };
const shot = async (name) => shots && page.screenshot({ path: path.join(shots, `${name}.png`) });
const event = () => page.evaluate(() => window.state().projectData.events.sign);
const targets = async (id) => Object.values((await event()).commands[id].connections).map((c) => `${c.sourceHandle}>${c.target}`).sort().join();
const E = (from, to, out = 'Sright_default') => `xy-edge__${from}${out}-${to}Tleft_default`;
const count = (selector) => page.locator(selector).count();
/** An empty place on the canvas, in the middle at the bottom */
const empty = async () => { const b = await box('.react-flow__pane'); return { x: b.x + b.width * 0.5, y: b.y + b.height - 40 }; };

// ---- event graph -------------------------------------------------------------------------------------------------------
await open('event');
await click(await onArrow(E('command_0', 'command_1')));
expect('event: a clicked arrow is selected and shows ✕', (await count('.react-flow__edge.selected')) === 1 && (await count('[title="Delete this arrow (Del)"]')) === 1);
await shot('event-arrow');
await press('Delete');
expect('event: Delete removes the arrow', (await targets('command_0')) === '' && (await count(`.react-flow__edge`)) === 3);
await press('Control+z');
expect('event: Ctrl+Z brings it back', (await targets('command_0')) === 'Sright_default>command_1' && (await count('.react-flow__edge')) === 4);
await press('Control+y');
expect('event: Ctrl+Y removes it again', (await targets('command_0')) === '');
await press('Control+z');
await click(await onArrow(E('command_0', 'command_1')));
await press('Backspace');
expect('event: Backspace too', (await targets('command_0')) === '');
await press('Control+z');
await click(await onArrow(E('command_0', 'command_1')));
await page.locator('[title="Delete this arrow (Del)"]').click(); await settle();
expect('event: ✕ on the arrow', (await targets('command_0')) === '');
await page.locator('[aria-label="Undo"]').click(); await settle();
expect('event: the undo button', (await targets('command_0')) === 'Sright_default>command_1');

await drag(await middle(handle('command_0', 'Sright_default', 'source')), await middle(node('command_2')));
expect('event: from a connected output onto another block (its middle) moves the arrow', (await targets('command_0')) === 'Sright_default>command_2');
await drag(await middle(handle('command_0', 'Sright_default', 'source')), await middle(handle('command_1', 'Tleft_default', 'target')));
expect('event: ... and onto its input point', (await targets('command_0')) === 'Sright_default>command_1' && (await count('.react-flow__edge')) === 4);
await drag(await middle(handle('command_0', 'Sright_default', 'source')), await empty());
expect('event: ... and to empty space takes it off', (await targets('command_0')) === '');
await press('Control+z');
await click(await onArrow(E('command_0', 'command_1')));
await drag(await head(E('command_0', 'command_1')), await middle(node('command_2')));
expect('event: of two arrows that end together, the head of the selected one is moved', (await targets('command_0')) === 'Sright_default>command_2');
await click(await onArrow(E('command_0', 'command_2')));
await drag(await head(E('command_0', 'command_2')), await empty());
expect('event: ... and dropped on empty space to remove it', (await targets('command_0')) === '');
await press('Control+z'); await press('Control+z');
expect('event: two steps back', (await targets('command_0')) === 'Sright_default>command_1');
const from = await middle(handle('command_0', 'Sright_default', 'source'));
await drag(from, { x: from.x + 14, y: from.y + 10 });
expect('event: a small slip on an output changes nothing', (await targets('command_0')) === 'Sright_default>command_1');
await drag(await middle(handle('command_3', 'Sright_default', 'source')), await middle(node('command_1')));
expect('event: an arrow that would make a loop is refused', (await targets('command_3')) === '' && (await targets('command_1')) === 'Sright_default>command_3');
await drag(await middle(handle('command_4', 'Sright_1', 'source')), await middle(node('command_3')));
expect('event: a block with two outputs keeps the other arrow', (await targets('command_4')) === 'Sright_0>command_2,Sright_1>command_3');
await press('Control+z');

const title = async (id) => { const b = await box(node(id)); return { x: b.x + b.width * 0.55, y: b.y + 14 }; };
await click(await title('command_3'));
await shot('event-block');
await page.locator('[title="Delete this block (Del)"]').click(); await settle();
expect('event: ✕ on a block deletes it with its arrows', !(await event()).commands.command_3 && (await targets('command_1')) === '');
// a new message takes the free text numbers of the deleted one
await page.evaluate(() => { const s = window.state(); s.projectText[600001] = [['en'], [''], ['']]; });
await press('Control+z');
expect('event: undo brings the block back with its words and arrows', (await event()).commands.command_3?.message === 0 && (await targets('command_1')) === 'Sright_default>command_3' &&
  (await page.evaluate(() => window.state().projectText[600001][1][0])) === 'Hello there' && (await page.locator(node('command_3')).textContent()).includes('Hello there'));
await click(await title('command_2'), { button: 'right' });
await shot('event-menu');
expect('event: right-click menu of a block', (await page.locator('[role="menu"]').textContent()).includes('Remove its arrows'));
await menu('Copy');
await click(await empty(), { button: 'right' });
await menu('Paste here');
expect('event: copy and paste from the menu', Object.keys((await event()).commands).length === 7);
await press('Delete');
expect('event: the pasted block is selected and can be deleted', Object.keys((await event()).commands).length === 6);
await click(await title('command_2'), { button: 'right' });
await menu('Remove its arrows');
expect('event: remove the arrows of a block', (await targets('command_4')) === 'Sright_1>command_1');
await press('Control+z');
await click(await onArrow(E('command_4', 'command_2', 'Sright_0')), { button: 'right' });
await menu('Delete arrow');
expect('event: delete an arrow from its menu', (await targets('command_4')) === 'Sright_1>command_1');
await click(await title('command_2'));
await page.locator('[aria-label="State name"]').first().click();
await press('Delete'); await press('Backspace');
expect('event: Delete in a side panel field leaves the blocks alone', !!(await event()).commands.command_2);
const before = (await event()).commands.command_2.studioData;
await drag(await title('command_2'), { x: (await title('command_2')).x + 60, y: (await title('command_2')).y + 60 });
const moved = (await event()).commands.command_2.studioData;
await press('Control+z');
const back = (await event()).commands.command_2.studioData;
expect('event: moving a block can be undone', moved.x !== before.x && back.x === before.x && back.y === before.y);
for (let i = 0; i < 30; i++) await page.keyboard.press('Control+z');
await settle();
expect('event: undo to the start gives the event as it was opened', (await targets('command_0')) === 'Sright_default>command_1' && (await targets('command_4')) === 'Sright_0>command_2,Sright_1>command_1' &&
  Object.keys((await event()).commands).length === 6 && (await page.locator('[aria-label="Undo"]').isDisabled()) && (await page.evaluate(() => window.loads())));

// ---- stages of a quest --------------------------------------------------------------------------------------------------
await open('stages');
const verdia = () => page.evaluate(() => window.state().projectData.quests.bridge.verdia);
const next = async (key) => (await verdia()).stages.find((s) => s.key === key)?.next.map((r) => r.to ?? r.end ?? 'fail').join();
await click(await onArrow('stage:gather>0', 0.5));
expect('stages: an arrow is selected without its box; the card of its stage opens', (await count('.react-flow__edge.selected')) === 1 && (await count('.react-flow__node.selected')) === 0 &&
  (await page.locator('h3', { hasText: 'Stage: gather' }).count()) === 1);
await shot('stages-arrow');
await press('Delete');
expect('stages: Delete removes that way out only', (await next('gather')) === 'finished' && (await verdia()).stages.length === 3);
await press('Control+z');
expect('stages: undo brings back the way out with its condition', (await next('gather')) === 'deliver,finished' && !!(await verdia()).stages[0].next[0].when);
await click(await onArrow('stage:gather>0', 0.5));
await drag(await head('stage:gather>0'), await middle(node('stage:extra')));
expect('stages: moving the head of an arrow keeps its condition', (await next('gather')) === 'extra,finished' && !!(await verdia()).stages[0].next[0].when);
await press('Control+z');
await drag(await head('stage:deliver>0'), await empty());
expect('stages: dropped on empty space the way out is removed', (await next('deliver')) === '');
await press('Control+z');
await drag(await middle(handle('stage:deliver', '', 'source')), await middle(node('ending:kind')));
expect('stages: from a connected stage a second arrow is added, not moved', (await next('deliver')) === 'kind,finished' || (await next('deliver')) === 'finished,kind');
await press('Control+z');
await drag(await head('stage:gather>fail'), await middle(node('fail')));
expect('stages: "if it fails" moved to Failed', (await verdia()).stages[0].failTo === null);
await press('Control+z');
expect('stages: ... and back', (await verdia()).stages[0].failTo?.to === 'deliver');
await drag(await head('start'), await empty());
expect('stages: the start arrow cannot be taken off', (await verdia()).stages[0].key === 'gather' && (await count('.react-flow__edge[data-id="start"]')) === 1);
await drag(await head('start'), await middle(node('stage:extra')));
expect('stages: ... but moved to another stage it makes that one the first', (await verdia()).stages.map((s) => s.key).join() === 'extra,gather,deliver');
await press('Control+z');
await click(await middle(node('stage:deliver')));
await shot('stages-box');
await press('Delete');
expect('stages: Delete on a box removes the stage and what leads to it', (await verdia()).stages.map((s) => s.key).join() === 'gather,extra' && (await next('gather')) === 'finished' && (await verdia()).stages[0].failTo === null);
await press('Control+z');
expect('stages: undo brings it all back', (await verdia()).stages.length === 3 && (await next('gather')) === 'deliver,finished' && (await verdia()).stages[0].failTo?.to === 'deliver');
await page.locator('[aria-label="New stage or ending"]').fill('Repair');
await page.keyboard.press('Enter'); await settle();
await press('Control+z');
expect('stages: Ctrl+Z in a text field is left to the field', (await verdia()).stages.length === 4);
await page.locator('[aria-label="Undo"]').click(); await settle();
expect('stages: the undo button takes back an added stage', (await verdia()).stages.length === 3);
await page.locator('[aria-label="Redo"]').click(); await settle();
expect('stages: redo adds it again, with its name', (await verdia()).stages.length === 4 && (await page.locator(node('stage:repair')).textContent()).includes('Repair'));
await click(await middle(node('ending:kind')), { button: 'right' });
await menu('Delete');
expect('stages: delete an ending from its menu; the last one stays', (await verdia()).endings.length === 1);
await click(await middle(node('ending:finished')));
await press('Delete');
expect('stages: the last ending cannot be deleted', (await verdia()).endings.length === 1);
// lines of a stage (Habitat H1): kept in the speaker's file, undone from the quest page
const lyra = () => page.evaluate(() => { const s = window.state(); const c = s.projectData.characters.lyra; return c.lines.map((l) => `${l.owner?.stage}: ${s.projectText[700000]?.[l.text + 1]?.[0]}`).join(' | '); });
await click(await middle(node('stage:gather')));
await page.getByRole('button', { name: /^＋ Line/ }).click(); await settle();
await page.locator('[data-line] textarea').first().fill('Bring me planks!'); await page.locator('[data-line] textarea').first().blur(); await settle();
expect('stages: a line written on a stage is in the character\'s file', (await lyra()) === 'gather: Bring me planks!' && (await page.evaluate(() => window.saved())).includes('characters/lyra'));
await page.getByRole('button', { name: /undo/i }).first().click(); await settle();
expect('stages: undo takes back its words', (await lyra()) === 'gather: ');
await page.getByRole('button', { name: /undo/i }).first().click(); await settle();
expect('stages: ... then the line', (await lyra()) === '');
await page.getByRole('button', { name: /redo/i }).first().click(); await page.getByRole('button', { name: /redo/i }).first().click(); await settle();
expect('stages: redo brings both back', (await lyra()) === 'gather: Bring me planks!');
await shot('stages-lines');
expect('stages: what is saved still loads', await page.evaluate(() => window.loads() && window.saved().includes('quests/bridge')));

await page.evaluate(() => window.openQuest('old')); await settle();
await page.locator('[aria-label="New stage or ending"]').fill('Later');
await page.keyboard.press('Enter'); await settle();
await page.locator('[aria-label="Undo"]').click(); await settle();
const old = await page.evaluate(() => ({ quest: window.state().projectData.quests.old, effect: window.state().projectData.events.sign.commands.command_5.effects[0] }));
expect('stages: an older quest keeps the stage and keys it got when its first change is undone (events name them by then)', old.quest.verdia?.stages.length === 1 &&
  old.effect.key === old.quest.objectives[0].verdia?.key && (await page.locator('[aria-label="Undo"]').isDisabled()));

// ---- quest graph ---------------------------------------------------------------------------------------------------------
await open('quests');
const requires = (id) => page.evaluate((q) => (window.state().projectData.quests[q].requires ?? []).join(), id);
await click(await onArrow('bridge>second', 0.5));
await shot('quests');
expect('quests: a click selects the arrow and no longer deletes it', (await requires('second')) === 'bridge' && (await count('.react-flow__edge.selected')) === 1);
await press('Delete');
expect('quests: Delete removes it', (await requires('second')) === '');
await press('Control+z');
expect('quests: undo', (await requires('second')) === 'bridge');
await drag(await middle(handle('second', '', 'source')), await middle(node('third')));
expect('quests: drag from one quest to another links them', (await requires('third')) === 'second');
await drag(await middle(handle('fourth', '', 'source')), await middle(node('bridge')));
expect('quests: a loop is refused', (await requires('bridge')) === '');
await click(await middle(node('third')));
await press('Delete');
expect('quests: Delete never deletes a quest', await page.evaluate(() => Object.keys(window.state().projectData.quests).length === 5));
await click(await middle(node('third')), { button: 'right' });
await menu('Remove its arrows');
expect('quests: remove all arrows of a quest, and every changed quest is saved', (await requires('third')) === '' && (await requires('fourth')) === '' &&
  (await page.evaluate(() => window.saved().includes('quests/third') && window.saved().includes('quests/fourth'))));
await press('Control+z');
expect('quests: ... undone in one step', (await requires('third')) === 'second' && (await requires('fourth')) === 'third');

await browser.close();
server.close();
await fs.rm(out, { recursive: true });
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
