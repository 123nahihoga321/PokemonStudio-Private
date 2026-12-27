// The scene page's rows and edits without a browser (Habitat H4.5a): what shares a row, going through black, moving in and out of
// paths, headings that stay, the menu's search, pasted text of which nothing is lost.
import './i18n_stub';
import { JSDOM } from 'jsdom';
// some of the project's word lists live in files with components
(global as any).window = new JSDOM('').window; (window as any).api = { platform: 'linux' }; (global as any).document = window.document;
const { sceneRows, stepsOf, moveSteps, stepsBetween, headingLabel, headingWords, sideBySide } = require('../../../src/utils/dialogue/sceneRows');
const { ConversationIds, createBlock, insertAt, locate, moveBlocksTo, removeBlocks, updateBlock } = require('../../../src/utils/dialogue/blockTree');
const { STEP_MENU, findEntries, namedEntries, chipOf, STEP_LABELS } = require('../../../src/utils/dialogue/stepLabels');
const { readSteps, writeSteps } = require('../../../src/utils/dialogue/sceneText');
const { conversationProblems } = require('../../../src/utils/dialogue/conversationProblems');
const { BLOCK_ROLES, CONVERSATION_BLOCK_VALIDATOR, CONVERSATION_VALIDATOR, walkConversationBlocks } = require('../../../src/models/entities/conversation');
const expect = (label: string, ok: boolean, got?: unknown) => console.log(ok ? 'PASS' : 'FAIL', label, ok || got === undefined ? '' : JSON.stringify(got));

const say = (id: string, more = {}) => ({ id, kind: 'line', speaker: { type: 'narrator' }, emotion: '', text: Number(id.slice(1)), side: '', effects: [], ...more });
const screen = (id: string, to: string, seconds = 0.5, more = {}) => ({ id, kind: 'screen', do: to, seconds, wait: true, ...more });
const goTo = (id: string) => ({ id, kind: 'go_to', to: { map: 1, x: 1, y: 1, direction: 0, door: 0, spot: '' } });
const wait = (id: string, more = {}) => ({ id, kind: 'wait', seconds: 1, ...more });
const choice = (id: string, ...paths: any[][]) => ({ id, kind: 'choice', options: paths.map((blocks, i) => ({ text: 90 + i, effects: [], blocks })) });
const battle = (id: string, win: any[], lose: any[]) => ({ ...createBlock('battle', new ConversationIds(CONVERSATION_VALIDATOR.parse({ klass: 'Conversation', id: 1, dbSymbol: 'xx', csvFileId: 600000 })), ''), id, canLose: true, win, lose });
/** "1 2 [3|4] 5": the ids, what is inside a block behind it */
const order = (blocks: any[]): string => blocks.map((b) => `${b.label ? '#' : ''}${b.id}${b.kind === 'choice' ? `[${b.options.map((o: any) => order(o.blocks)).join('|')}]` : b.kind === 'battle' ? `[${order(b.win)}|${order(b.lose)}]` : ''}`).join(' ');
const text = (id: number) => `text ${id}`;

const mixed = [say('b1'), wait('b2'), screen('b3', 'dark'), goTo('b4'), screen('b5', 'normal'), battle('b6', [say('b7')], []), say('b8', { label: 'again' }), choice('b9', [say('b10')], [])];
const rows = sceneRows(mixed, text);
expect('rows: words, chips that share one, a battle with its paths, a heading, a question', rows.map((r: any) => r.kind + (r.steps?.length ?? '')).join() === 'line,chips3,paths,heading,line,paths', rows);
expect('dark, go to, back to normal: one step with one time', stepsOf(mixed)[2].through === 0.5 && stepsOf(mixed)[2].ids.join() === 'b3,b4,b5');
const kinds = (list: any[]) => stepsOf(list).length;
expect('... three again with something in between, two times, a heading, or one that does not wait', kinds([screen('b1', 'dark'), say('b2'), goTo('b3'), screen('b4', 'normal')]) === 4 && kinds([screen('b1', 'dark'), goTo('b2'), screen('b3', 'normal', 1)]) === 3 && kinds([screen('b1', 'dark'), goTo('b2'), screen('b3', 'normal', 0.5, { label: 'x' })]) === 3 && kinds([screen('b1', 'dark', 0.5, { wait: false }), goTo('b2'), screen('b3', 'normal')]) === 3);
expect('a folded part hides its steps until the next heading', sceneRows([say('b1', { label: 'a' }), wait('b2'), say('b3', { label: 'b' })], text, new Set(['b1'])).map((r: any) => r.kind + (r.hidden ?? '')).join() === 'heading2,heading,line');
expect('two paths beside each other in 420 px, three not; four never', sideBySide(420, 2) && !sideBySide(420, 3) && !sideBySide(2000, 4));

// moving: every place of the scene is reached, down and up again
let list: any[] = [say('b1'), choice('b2', [say('b3')], []), battle('b4', [], [say('b5')]), screen('b6', 'dark'), goTo('b7'), screen('b8', 'normal')];
const down = [order(list)];
for (let i = 0; i < 9; i++) down.push(order((list = moveSteps(list, ['b1'], 1))));
expect('down: through both answers, both ends of the battle, over the three that are one', down.slice(1, 9).join(' / ') ===
  'b2[b1 b3|] b4[|b5] b6 b7 b8 / b2[b3 b1|] b4[|b5] b6 b7 b8 / b2[b3|b1] b4[|b5] b6 b7 b8 / b2[b3|] b1 b4[|b5] b6 b7 b8 / b2[b3|] b4[b1|b5] b6 b7 b8 / b2[b3|] b4[|b1 b5] b6 b7 b8 / b2[b3|] b4[|b5 b1] b6 b7 b8 / b2[b3|] b4[|b5] b1 b6 b7 b8', down);
expect('... and at the end it stays', order(list) === 'b2[b3|] b4[|b5] b6 b7 b8 b1' && moveSteps(list, ['b1'], 1) === list);
const up = []; for (let i = 0; i < 9; i++) up.push(order((list = moveSteps(list, ['b1'], -1))));
expect('up: the same way back', up.join(' / ') === down.slice(0, 9).reverse().join(' / '), up);
expect('a step cannot go into itself', moveBlocksTo(list, ['b2'], { list: { block: 'b2', path: 0 }, after: null }) === list);
expect('from a line in an answer to one outside: the question and what is between', stepsBetween([say('b1'), choice('b2', [say('b3')]), wait('b4'), say('b5')], 'b3', 'b5').join() === 'b2,b4,b5');
const named = [say('b1', { label: 'a' }), say('b2'), say('b3', { label: 'b' })];
expect('a heading stays where it is when its first step goes', order(removeBlocks(named, ['b1'])) === '#b2 #b3' && order(moveSteps(named, ['b1'], 1)) === '#b2 b1 #b3', order(moveSteps(named, ['b1'], 1)));
expect('what an edit does not touch stays the same object', (() => { const next = updateBlock(mixed, 'b7', (b: any) => ({ ...b, emotion: 'sad' })); return next[7] === mixed[7] && next[0] === mixed[0] && next[5] !== mixed[5] && updateBlock(mixed, 'none', (b: any) => ({ ...b })) === mixed; })());
expect('headings as the data keeps them', headingLabel('  Zurück am Kai! ') === 'zuruck_am_kai' && headingLabel('Again', ['again', 'again_2']) === 'again_3' && headingWords('at_the_quay') === 'At the quay' && insertAt(named, { list: null, after: null }, [wait('b9')])[0].id === 'b9' && locate(mixed, 'b10').list.path === 0);

// the menu
const data: any = { row: (uid: number) => (uid === 7 ? { fullName: 'oars.debt', name: 'Debt' } : undefined), rows: [{ entry: { uid: 7, type: 'number' }, fullName: 'oars.debt' }], situations: [], facts: [], trainerOptions: [{ id: 'trainer_9', label: 'Vex' }], creatures: ['miltank', 'gastly'], speakers: [{ key: 'lyra', name: 'Lyra' }], speakerName: () => 'Lyra', trainerName: () => 'Vex', conversations: ['the_arrest'] };
const names = { data, place: () => 'the quay' };
const all = [...STEP_MENU, ...namedEntries(names, { se: ['knock'] }, ['at_the_quay'])];
const first = (query: string) => findEntries(query, all)[0]?.id;
expect('the menu finds what is meant', ['dark', 'knock', 'battle vex', 'cry milt', 'lyra angry', 'back quay', 'arrest', 'wait', 'if'].map(first).join() === 'dark,se:knock,trainer:trainer_9,cry:miltank,bubble:lyra:angry,jump:at_the_quay,scene:the_arrest,wait,branch', ['dark', 'knock', 'battle vex', 'cry milt', 'lyra angry', 'back quay', 'arrest', 'wait', 'if'].map(first));
const fresh = () => new ConversationIds(CONVERSATION_VALIDATOR.parse({ klass: 'Conversation', id: 1, dbSymbol: 'xx', csvFileId: 600000, nextTextId: 2 }));
const made = all.flatMap((entry: any) => entry.make?.(fresh()) ?? []);
expect('everything in the menu is a valid block, and every kind has a chip', made.every((b: any) => CONVERSATION_BLOCK_VALIDATOR.safeParse(b).success && !!chipOf({ ids: [b.id], block: b }, names).text) && Object.keys(BLOCK_ROLES).every((kind) => STEP_LABELS[kind] && (['line', 'choice'].includes(kind) || made.some((b: any) => b.kind === kind))));

// text
const around = { characters: { lyra: { dbSymbol: 'lyra', portraits: [] } }, characterName: () => 'Lyra', displayName: () => 'Lyra', data, selfName: 'Old sailor' };
const read = (script: string) => { const ids = fresh(); const { blocks, problems } = readSteps(script, ids, around); const words = new Map(ids.texts); return { blocks, problems, words: (id: number) => (id === 0 && !words.has(0) ? 'Old sailor' : words.get(id) ?? ''), said: (() => { const s: string[] = []; walkConversationBlocks(blocks, (b: any) => b.kind === 'line' && s.push(words.get(b.text) ?? '')); return s; })() }; };
const odd = read('Lyra: Hello. [if: nope.x] [effects: oars.debt + 5]\n[screen purple]\nif nope.y > 2\n  Lyra: Rich!\nelse\n  Lyra: Poor.\nelse\n  Lyra: Lost?\n> Yes [effects: nope.z = 1]\n> No');
expect('pasted: nothing is lost; what could not be read stays as words, what could be is a step', odd.said.join('|') === 'Hello. [if: nope.x]|[screen purple]|[if nope.y > 2]|Rich!|Poor.|[else]|Lost?' && odd.blocks[0].effects[0].amount === 5 && !odd.blocks[0].condition && odd.words(odd.blocks.at(-1).options[0].text) === 'Yes [effects: nope.z = 1]' && odd.problems.length === 5, [odd.said, odd.problems]);
const scene = (blocks: any[]) => CONVERSATION_VALIDATOR.parse({ klass: 'Conversation', id: 1, dbSymbol: 'xx', csvFileId: 600000, blocks });
expect('... and each of them is a problem of the scene', conversationProblems(scene(odd.blocks), around.characters, odd.words).filter((p: any) => /could not be read/.test(p.text)).length === 5);
const twice = read('Yes.\nYes.\nGuard: Halt!\nGuard: You!\nOld sailor: Aye.\n[wait 1]');
expect('the same words twice are two texts; a name is one; the person the line belongs to is known by name', twice.blocks[0].text !== twice.blocks[1].text && twice.blocks[2].speaker.nameText === twice.blocks[3].speaker.nameText && twice.blocks[4].speaker.nameText === 0);
expect('copied and pasted: the same', (() => { const script = writeSteps(twice.blocks, twice.words, around); const again = read(script); return writeSteps(again.blocks, again.words, around) === script; })());
