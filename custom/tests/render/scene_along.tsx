// Somebody comes along with the player, poses, everyone in the picture, the camera's own map (Habitat H5.2) without a browser: When, Then, "As if",
// chips, menu, text form, what Studio says about a step, what "Play from here" tells the game. With mouse and keyboard: custom/tests/scenes/along.mjs.
import './i18n_stub';
import { JSDOM } from 'jsdom';
(global as any).window = new JSDOM('').window; (window as any).api = { platform: 'linux' }; (global as any).document = window.document;
const { ConversationIds, createBlock } = require('../../../src/utils/dialogue/blockTree');
const { chipOf, directedEntries, findEntries, namedEntries, STEP_MENU } = require('../../../src/utils/dialogue/stepLabels');
const { readCommand, writeCommand } = require('../../../src/utils/dialogue/sceneScript');
const { conversationProblems } = require('../../../src/utils/dialogue/conversationProblems');
const { sceneMoments } = require('../../../src/utils/dialogue/sceneMoments');
const { leftBefore } = require('../../../src/utils/dialogue/scenePlay');
const { answerIn, collectFacts, factId } = require('../../../src/utils/lines/situation');
const { leafOf, situationFor, settledFacts } = require('../../../src/utils/checkpoints/checkpointFacts');
const { activePlace, presenceConditions } = require('../../../src/utils/map/mapThings');
const { isAround } = require('../../../src/utils/dialogue/scenePlay');
const { companionsOf } = require('../../../src/utils/memory/companions');
const { situationProblem } = require('../../../src/utils/memory/situations');
const { describeCondition, describeEffect } = require('../../../src/views/components/world/event/commands/world/worldCommandSummary');
const { CONDITION_VALIDATOR, EFFECT_VALIDATOR, newConditionLeaf, newEffect } = require('../../../src/models/entities/worldLogic');
const { CONVERSATION_BLOCK_VALIDATOR, CONVERSATION_VALIDATOR, peopleIn } = require('../../../src/models/entities/conversation');
const { CHARACTER_VALIDATOR } = require('../../../src/models/entities/character');
const { EVENT_PLACEMENTS_VALIDATOR } = require('../../../src/models/entities/eventPlacements');
const expect = (label: string, ok: boolean, got?: unknown) => console.log(ok ? 'PASS' : 'FAIL', label, ok || got === undefined ? '' : JSON.stringify(got));

// ---- a yard with a house and a cell; Doran is always there, Lyra only at night, Vex on no map ---------------------------------------------------------
const rows = ['..........', '..####....', '..#..#....', '..####....', '..........', '..........'];
const tileMetadata = { width: 10, height: 6, tilesets: [], tileByTileId: [[{ globalId: 1 }, { passage: 0 }], [{ globalId: 2 }, { passage: 15 }]], layerData: rows.flatMap((row) => [...row].map((c) => [c === '#' ? 1 : 0])) };
const map = (id: number, dbSymbol: string) => ({ klass: 'Map', id, dbSymbol, tileMetadata });
const person = (id: number, dbSymbol: string, places: object[] = []) => CHARACTER_VALIDATOR.parse({ klass: 'Character', id, dbSymbol, csvFileId: 700000 + id, places });
const at = (x: number, y: number, m = 12, more = {}) => ({ map: m, x, y, direction: 0, door: 0, spot: '', ...more });
const project: any = {
  maps: { map012: map(12, 'map012'), map013: map(13, 'map013') }, characterTypes: { sailor: {} }, pokemon: { miltank: {} }, conversations: {},
  characters: { doran: person(1, 'doran', [{ key: 'p1', map: 12, x: 1, y: 2, direction: 2 }]), lyra: person(2, 'lyra', [{ key: 'p1', map: 12, x: 8, y: 0, when: { kind: 'period', periods: ['night'] } }]), vex: person(3, 'vex') },
  eventPlacements: { map012: EVENT_PLACEMENTS_VALIDATOR.parse({ klass: 'EventPlacements', id: 12, dbSymbol: 'map012', mapId: 12, nextUid: 1, placements: [], spots: [{ key: 's1', name: 'gate', x: 9, y: 4, direction: 4 }] }) },
};
const people = [['doran', 'Doran'], ['lyra', 'Lyra'], ['vex', 'Vex'], ['@sailor', 'Sailor']].map(([key, name]) => ({ key, name }));
const nameOf = (key: string) => people.find((one) => one.key === key)?.name ?? key;
const cast = [{ key: 'guard', name: 'Guard', look: { type: 'sailor' } }];
const names: any = {
  data: { speakers: people, speakerName: nameOf, trainerOptions: [], creatures: ['miltank'], conversations: [], rows: [], situations: [], facts: [], row: () => undefined },
  place: (to: any) => (to.spot ? 'gate' : 'Yard'), extras: cast, spots: [{ name: 'gate (Yard)', at: at(9, 4, 12, { spot: 's1', direction: 4 }) }, { name: 'quay (Harbour)', at: at(1, 1, 13, { spot: 's1' }) }],
};
let n = 0;
const block = (kind: string, more: object): any => CONVERSATION_BLOCK_VALIDATOR.parse({ id: `b${++n}`, kind, ...more });
const walk = (who: string, to: any, more = {}) => block('walk', { who, to, ...more });
const place = (x: number, y: number, m = 12) => ({ kind: 'place', at: at(x, y, m) });
const by = (who: string, side = 'any') => ({ kind: 'person', who, side });
const scene = (blocks: any[], more = {}) => CONVERSATION_VALIDATOR.parse({ klass: 'Conversation', id: 1, dbSymbol: 'the_arrest', csvFileId: 600000, blocks, ...more });


// ---- When, Then, As if ------------------------------------------------------------------------------------------------------------------------------------
const along = (who?: string, change = 'join') => EFFECT_VALIDATOR.parse({ kind: 'companion', do: change, ...(who && { who }) });
const withPlayer = (who?: string) => CONDITION_VALIDATOR.parse({ kind: 'with_player', ...(who && { who }) });
expect('said in words', [describeEffect(along('doran'), names.data), describeEffect(along('doran', 'leave'), names.data), describeEffect(newEffect('companion'), names.data), describeCondition({ not: withPlayer('doran') }, names.data), describeCondition(newConditionLeaf('with_player'), names.data)].join(' | ') ===
  'Doran comes along | Doran stays behind | this person comes along | not Doran is with the player | this person is with the player', [describeCondition({ not: withPlayer('doran') }, names.data)]);
expect('a fact of "As if" and of checkpoints, both ways', factId(withPlayer('doran')) === 'with:doran' && JSON.stringify(leafOf('with:doran')) === '{"kind":"with_player","who":"doran"}' && factId(leafOf('with:this')) === 'with:this');
const own = collectFacts([withPlayer()], names.data, {}, 'doran');
expect('"this person" is whoever asks', situationFor({ facts: { 'with:doran': true }, party: null }, own, () => ['doran'], {})['with:this'] === true && settledFacts({ 'with:this': true }, () => ['doran'])['with:doran'] === true);
expect('a situation has to say who', /say who is with the player/.test(situationProblem(withPlayer(), names.data)) && !situationProblem(withPlayer('doran'), names.data));

const travels: any = { ...project, quests: { q: { dbSymbol: 'q', then: [along('doran')] } } };
const doran = travels.characters.doran;
const thing: any = { kind: 'character', character: doran, place: doran.places[0], order: 0 };
expect('who comes along at some time is found anywhere in the project; "this person" too', [...companionsOf(travels)].join() === 'doran' && [...companionsOf({ characters: { lyra: { ...project.characters.lyra, lines: [{ effects: [along()] }] } } })].join() === 'lyra' && !companionsOf(project).size);
expect('the map view asks only about those', presenceConditions(travels, [thing]).some((when: any) => when?.kind === 'with_player') && !presenceConditions(project, [thing]).some((when: any) => when?.kind === 'with_player'));
const facts = collectFacts(presenceConditions(travels, [thing]), names.data, {}, 'doran');
const placed = (is: boolean) => activePlace(doran, answerIn({ 'with:doran': is }, facts, names.data));
expect('with the player his place on the map is empty', placed(false)?.key === 'p1' && placed(true) === undefined);
expect('... but a scene can be played with him', isAround(travels, names.data, 'doran', undefined, { 'with:doran': true }) === true);

// ---- steps ------------------------------------------------------------------------------------------------------------------------------------------------
const chip = (one: any) => { const { icon, text } = chipOf({ ids: [one.id], block: one }, names); return `${icon} ${text}`; };
const join = block('effects', { effects: [along('doran')] });
const stay = block('effects', { effects: [along('doran', 'leave')] });
const shown = [join, stay, block('effects', { effects: [along('doran'), { kind: 'heal_party' }] }), block('pose', { who: 'doran', picture: 'kneeling.png' }), block('pose', { who: 'doran', do: 'end' }), block('pose', {}), block('turn', { who: '*', look: { who: 'vex' } }), block('bubble', { who: '*' })].map(chip);
expect('chips', shown.join(' | ') === '👣 Doran comes along | 👣 Doran stays behind | ✦ Doran comes along, heal the party | 🧎 Doran poses: kneeling | 🧎 Doran ends the pose | 🧎 this person poses: ? | 👀 everyone looks at Vex | ❗ everyone', shown);
const find = (query: string) => findEntries(query, [...STEP_MENU, ...directedEntries(query, names), ...namedEntries(names, {}, [])])[0]?.name;
const asked = ['doran comes along', 'doran stays behind', 'comes along', 'lyra pose', 'doran kneels', 'pose', 'everyone looks', 'bubble everyone surprised', 'this comes along'];
expect('the menu', JSON.stringify(asked.map(find)) === JSON.stringify(['Doran comes along', 'Doran stays behind', 'Somebody comes along with the player', 'Lyra takes a pose', 'Doran takes a pose', 'Somebody takes a pose', 'Everyone looks at somebody', 'Bubble over everyone: surprised', 'This person comes along']), asked.map(find));
expect('... offers it only for named characters', ['player', 'sailor', 'guard'].every((who) => !directedEntries(`${who} comes along`, names).some((entry: any) => /comes along$/.test(entry.name) && entry.name !== 'Doran comes along')));
const ids = () => new ConversationIds(scene([]));
expect('all it offers is valid', [...STEP_MENU, ...asked.flatMap((query) => directedEntries(query, names))].every((entry: any) => !entry.make || entry.make(ids()).every((one: any) => CONVERSATION_BLOCK_VALIDATOR.safeParse(one).success)));
const texts = ['[pose doran kneeling]', '[pose doran kneeling 2, row left]', '[pose vex laughing, loops, 0.5 s]', '[pose doran fall, once, go on]', '[pose doran over]', '[turn * to vex]', '[bubble * love]'];
const again = texts.map((text) => { const read = readCommand(text); return 'block' in read ? writeCommand({ id: 'b1', ...read.block }) : read.problem; });
expect('every short form reads back as it was written', again.join() === texts.join(), again);
expect('a picture with blanks, or named "over": nothing is lost', ['my pose.png', 'over'].every((picture) => { const one = block('pose', { who: 'doran', picture }); const text = writeCommand(one); return text.startsWith('[block {') && readCommand(text).block.picture === picture; }));

// ---- what Studio says about them ----------------------------------------------------------------------------------------------------------------------------
const problems = (blocks: any[], data = project, more: any = { character: '' }) => conversationProblems(scene(blocks, more), data.characters, () => 'words', { ...data, nameOf }).map((one: any) => one.text);
const moments = (blocks: any[], data = project, more: any = {}) => { const all = sceneMoments(scene(blocks, more), data, nameOf); return blocks.map((one) => all.get(one.id) ?? {}); };
expect('a pose needs a picture; everyone exists', problems([block('pose', { who: 'doran' })]).some((text: string) => /No picture is chosen for the pose/.test(text)) && !problems([block('turn', { who: '*', look: { who: 'player' } }), block('bubble', { who: '*' }), block('pose', { who: 'doran', picture: 'a' }), join, stay]).length, problems([block('turn', { who: '*', look: { who: 'player' } }), block('bubble', { who: '*' }), join, stay]));
expect('who may be with the player is nowhere for certain: no wrong distances, no false alarm', moments([walk('doran', place(6, 2))])[0].walk && !moments([walk('doran', place(6, 2))], travels)[0].walk && !problems([walk('doran', place(3, 2, 13))], travels).length && problems([walk('doran', place(3, 2, 13))]).length === 1);
expect('... also when this very scene lets him come along, before and after "Go to"', !moments([join, walk('doran', place(6, 2)), block('go_to', { to: at(5, 5, 13) }), walk('doran', place(0, 0, 13))]).some((note: any) => note.walk || note.problem));
expect('he leaves the picture but still comes along: he would be back after the scene', /back with the player.*stays behind/.test(moments([join, walk('doran', { kind: 'out' })])[1].hint) && /place still holds/.test(moments([join, walk('doran', { kind: 'out' }), stay])[1].hint) && !moments([join, stay])[0].hint);
const linked = { ...project, mapLinks: {} };
const beside = { ...project, mapLinks: { l: { klass: 'MapLink', mapId: 12, northMaps: [], southMaps: [], westMaps: [], eastMaps: [{ mapId: 13, offset: 0 }] } } };
const elsewhere = block('camera', { to: place(1, 1, 13) });
expect('the camera cannot look at another map; at a linked one it can', /cannot look at another map/.test(moments([elsewhere], linked, { character: 'doran' })[0].problem) && /cannot/.test(moments([walk('vex', place(1, 1)), elsewhere], linked)[1].problem) && !moments([elsewhere], beside, { character: 'doran' })[0].problem && !moments([elsewhere], linked)[0].problem, moments([elsewhere], beside, { character: 'doran' }));
expect('... behind "Go to" that map it can, and back at the first it cannot', !moments([block('go_to', { to: at(5, 5, 13) }), elsewhere], linked, { character: 'doran' })[1].problem && /cannot/.test(moments([block('go_to', { to: at(5, 5, 13) }), block('camera', { to: place(1, 1) })], linked)[1].problem));

// ---- play from here ---------------------------------------------------------------------------------------------------------------------------------------------
const say = block('line', { speaker: { type: 'narrator' }, text: 0, effects: [along('lyra'), { kind: 'heal_party' }] });
const last = block('line', { speaker: { type: 'narrator' }, text: 0 });
const kneel = block('pose', { who: 'doran', picture: 'kneeling' });
const stage = (blocks: any[]) => leftBefore(blocks, last.id, {}).stage;
expect('from here: who came along before, and the pose; no other change', JSON.stringify(stage([join, kneel, say, last]).map((one: any) => [one.kind, one.effects?.length])) === '[["effects",1],["pose",null],["effects",1]]', stage([join, kneel, say, last]));
expect('... who came along is still there behind a "Go to"', stage([join, kneel, block('go_to', { to: at(5, 5, 13) }), last]).map((one: any) => one.kind).join() === 'effects' && !stage([kneel, block('go_to', { to: at(5, 5, 13) }), last]));
expect('who is in these steps', peopleIn(kneel).join() === 'doran' && createBlock('pose', ids(), '').who === 'this');
