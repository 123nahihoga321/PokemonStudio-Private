// Steps that move people and the camera (Habitat H5.1) without a browser: as chips, in the menu, as text, what cannot work, where everyone
// is at each step, and what "Play from here" tells the game. With mouse and keyboard: custom/tests/scenes/run.mjs.
import './i18n_stub';
import { JSDOM } from 'jsdom';
(global as any).window = new JSDOM('').window; (window as any).api = { platform: 'linux' }; (global as any).document = window.document;
const { ConversationIds, createBlock } = require('../../../src/utils/dialogue/blockTree');
const { chipOf, directedEntries, findEntries, namedEntries, STEP_MENU } = require('../../../src/utils/dialogue/stepLabels');
const { readCommand, writeCommand } = require('../../../src/utils/dialogue/sceneScript');
const { conversationProblems } = require('../../../src/utils/dialogue/conversationProblems');
const { sceneMoments } = require('../../../src/utils/dialogue/sceneMoments');
const { leftBefore } = require('../../../src/utils/dialogue/scenePlay');
const { sceneAsConversation, withScene } = require('../../../src/utils/lines/lineEdits');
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

// ---- chips and menu ------------------------------------------------------------------------------------------------------------------------------------
const chip = (one: any) => { const { icon, text } = chipOf({ ids: [one.id], block: one }, names); return `${icon} ${text}`; };
const shown = [
  walk('vex', { kind: 'place', at: at(9, 4, 12, { spot: 's1' }) }), walk('vex', by('doran'), { pace: 'run', wait: false }), walk('+guard', { kind: 'behind', who: 'vex' }), walk('player', { kind: 'steps', direction: 4, count: 3 }, { pace: 'slow' }), walk('vex', { kind: 'out' }), walk('this', null),
  block('turn', { who: 'player', look: { who: 'vex' } }), block('turn', { who: 'doran', look: { who: 'vex', away: true }, keep: true }), block('turn', { who: 'lyra', look: { direction: 8 } }),
  block('person', { who: '+guard', to: by('vex') }), block('person', { who: 'vex', do: 'disappear' }), block('hop', { who: 'doran', times: 2 }),
  block('camera', { to: place(1, 1) }), block('camera', { do: 'follow', to: by('vex'), wait: false }), block('camera', { do: 'back' }),
].map(chip);
expect('chips say who does what in the fewest words', shown.join(' | ') ===
  '🚶 Vex → gate | 🚶 Vex runs → Doran … | 🚶 Guard behind Vex | 🚶 player slowly 3 ← | 🚶 Vex leaves the picture | 🚶 this person → ? | 👀 player looks at Vex | 👀 Doran keeps looking away from Vex | 👀 Lyra looks up | 👤 Guard appears | 👤 Vex is gone | ⤴ Doran hops 2 × | 🎥 1, 1 | 🎥 follows Vex … | 🎥 back', shown);
const find = (query: string) => findEntries(query, [...STEP_MENU, ...directedEntries(query, names), ...namedEntries(names, {}, [])])[0]?.name;
const asked = ['walk vex gate', 'vex runs', 'vex doran', 'player looks vex', 'guard behind vex', 'vex leaves', 'camera gate', 'camera follows vex', 'camera back', 'guard appears', 'walk', 'lyra hops', 'dark'];
expect('the menu understands who, what and where', JSON.stringify(asked.map(find)) ===
  JSON.stringify(['Vex walks to gate (Yard)', 'Vex runs …', 'Vex walks to Doran', 'The player looks at Vex', 'Guard walks behind Vex', 'Vex leaves the picture', 'Camera looks at gate (Yard)', 'Camera follows Vex', 'Camera back to the player', 'Guard appears', 'Somebody walks', 'Lyra hops', 'Screen goes dark']), asked.map(find));
const ids = () => new ConversationIds(scene([]));
expect('all it offers is valid', asked.flatMap((query) => directedEntries(query, names)).every((entry: any) => entry.make(ids()).every((one: any) => CONVERSATION_BLOCK_VALIDATOR.safeParse(one).success)));
const crowd = { ...names, data: { ...names.data, speakers: Array.from({ length: 2000 }, (_, i) => ({ key: `n${i}`, name: `Villager ${i}` })) }, spots: Array.from({ length: 1000 }, (_, i) => ({ name: `Village ${i}`, at: at(1, 1) })) };
const started = performance.now(); directedEntries('villa', crowd); const took = performance.now() - started;
expect('... with 2,000 people and 1,000 spots in under 60 ms', took < 60, took);

// ---- as text -----------------------------------------------------------------------------------------------------------------------------------------
const texts = ['[walk vex to 12 7 8, runs]', '[walk vex next to lyra, go on]', '[walk vex in front of player, looks down]', '[walk +guard behind vex, go on]', '[walk player 3 left, slowly]', '[walk vex out]', '[walk vex to 12 7 8, looks at lyra]', '[turn player left]', '[turn lyra to vex, keeps]', '[turn vex away from player]',
  '[appear vex 12 7 8 down, 0.5 s]', '[appear +guard next to vex]', '[gone vex, 0.5 s]', '[hop lyra 2]', '[hop lyra, go on]', '[camera 12 7 8, 2 s, evenly]', '[camera on vex]', '[camera follows vex, go on]', '[camera back, 0.5 s]'];
const again = texts.map((text) => { const read = readCommand(text); return 'block' in read ? writeCommand({ id: 'b1', ...read.block }) : read.problem; });
expect('every short form reads back as it was written', again.join() === texts.join(), again.filter((text, i) => text !== texts[i]));
const spot = walk('vex', { kind: 'place', at: at(9, 4, 12, { spot: 's1', direction: 4 }) });
const long = writeCommand(spot);
expect('a spot has no short form: nothing of it is lost', long.startsWith('[block {') && JSON.stringify(readCommand(long).block.to) === JSON.stringify(spot.to), long);
expect('nonsense is said, not guessed', ['[walk vex]', '[walk vex to the moon]', '[turn vex]', '[camera]', '[appear vex]'].every((text) => 'problem' in readCommand(text)));

// ---- what cannot work, and how long it takes ------------------------------------------------------------------------------------------------------------
const problems = (blocks: any[], more: any = { cast, character: '' }) => conversationProblems(scene(blocks, more), project.characters, () => 'words', { ...project, nameOf }).map((one: any) => one.text);
const moments = (blocks: any[], more: any = { cast }) => { const all = sceneMoments(scene(blocks, more), project, nameOf); return blocks.map((one) => all.get(one.id) ?? {}); };
const guard = block('person', { who: '+guard', to: place(5, 5) });
expect('missing places and people', problems([walk('vex', null), walk('player', { kind: 'out' }), walk('nobody', by('doran')), walk('+other', by('doran')), block('person', { who: 'vex' }), block('camera', {}), guard]).length >= 7, problems([walk('vex', null), walk('player', { kind: 'out' }), walk('nobody', by('doran')), walk('+other', by('doran')), block('person', { who: 'vex' }), block('camera', {}), guard]));
expect('an extra nobody needs, or without a look', problems([walk('doran', place(1, 5))]).some((text: string) => /Guard is only in this scene, but in none/.test(text)) && problems([block('hop', { who: '+x' })], { cast: [{ key: 'x', name: 'Box', look: { picture: '' } }] }).some((text: string) => /Box.*no look/.test(text)));
const [round] = moments([walk('doran', place(6, 2))]);
expect('round the house: 9 tiles, 2.4 s; running half of it', round.walk?.tiles === 9 && Math.abs(round.walk.seconds - 2.4) < 0.01 && Math.abs(moments([walk('doran', place(6, 2), { pace: 'run' })])[0].walk.seconds - 1.2) < 0.01, round);
expect('into a wall, and into the cell', /is a wall/.test(moments([walk('doran', place(2, 1))])[0].problem) && /no way/.test(moments([walk('doran', place(3, 2))])[0].problem));
expect('"this person" is the main character', moments([walk('this', place(6, 2))], { character: 'doran' })[0].walk?.tiles === 9);
expect('who is only there at night, or came by another scene: nothing is claimed', !moments([walk('lyra', place(3, 2))])[0].problem && !moments([block('scene', { scene: 'x' }), walk('doran', place(3, 2))])[1].problem);
expect('... an earlier step makes it certain', /no way/.test(moments([block('person', { who: 'lyra', to: place(0, 0) }), walk('lyra', place(3, 2))])[1].problem));
expect('some steps, until something is in the way', /Only 2 of 5/.test(moments([walk('doran', { kind: 'steps', direction: 8, count: 5 })])[0].problem) && moments([walk('doran', { kind: 'steps', direction: 2, count: 3 })])[0].walk.tiles === 3);
expect('in front of someone, face to face', moments([walk('doran', place(1, 5)), block('person', { who: 'vex', to: place(8, 5), direction: 4 }), walk('doran', by('vex', 'front'))])[2].walk.tiles === 6);
expect('an extra walks before it appears; somebody walks who has left', /not there yet/.test(moments([walk('+guard', place(1, 5))])[0].problem) && /is gone at this point/.test(moments([walk('doran', { kind: 'out' }), walk('doran', place(1, 5))])[1].problem));
expect('two on one tile', /stands on this tile/.test(moments([block('person', { who: 'vex', to: place(5, 5) }), guard])[1].problem));
expect('back from another map people are where their places say', moments([walk('doran', place(1, 5)), block('go_to', { to: at(1, 1, 13) }), block('go_to', { to: at(5, 5) }), walk('doran', place(1, 3))])[3].walk?.tiles === 1);
expect('"Go to" on the same map: they stay where they are', moments([walk('doran', place(1, 5)), block('go_to', { to: at(5, 5) }), walk('doran', place(1, 3))])[2].walk?.tiles === 2);
const fork = (then: any[], other: any[]) => block('branch', { condition: { all: [] }, then, else: other });
expect('after an "if" only what both ways agree on is certain', moments([fork([walk('doran', place(0, 5))], [walk('doran', place(0, 5))]), walk('doran', place(1, 5))])[1].walk?.tiles === 1 && !moments([fork([walk('doran', place(0, 5))], []), walk('doran', place(1, 5))])[1].walk);
expect('who leaves but always has a place here is back soon: said once, not as a problem', /place still holds/.test(moments([walk('doran', { kind: 'out' })])[0].hint) && !moments([walk('vex', { kind: 'out' })])[0].hint && !moments([walk('doran', { kind: 'out' }), block('person', { who: 'doran', to: place(1, 5) })])[0].hint && !problems([walk('doran', { kind: 'out' }), guard]).length);

// ---- play from here, extras in lines ---------------------------------------------------------------------------------------------------------------------
const say = block('line', { speaker: { type: 'narrator' }, text: 0 });
const whole = [walk('doran', place(1, 5)), block('hop', { who: 'doran' }), block('camera', { to: place(5, 5) }), block('scene', { scene: 'inner' }), say];
const inner = { inner: scene([block('person', { who: '+x', to: place(1, 1) }), block('turn', { who: 'doran', look: { direction: 4 } })]) };
expect('from here: every step that moved somebody or the camera, in order; extras of an inner scene stay in it', leftBefore(whole, say.id, inner).stage.map((one: any) => one.kind).join() === 'walk,camera,turn', leftBefore(whole, say.id, inner).stage);
const travelled = [walk('doran', place(1, 5)), block('go_to', { to: at(5, 5, 13) }), block('turn', { who: 'player', look: { direction: 4 } }), say];
expect('... behind a "Go to" only what came after it', leftBefore(travelled, say.id, {}).stage.length === 1 && !('stage' in leftBefore([say, walk('doran', null)], say.id, {})));
const made = new ConversationIds(scene([]));
expect('an extra gets a key of its own', [made.extra('Guard', { type: 'sailor' }), made.extra('Guard', { type: 'sailor' }), made.extra('Älteste Kuh 2', { creature: 'miltank' })].join() === '+guard,+guard_2,+alteste_kuh_2', made.conversation.cast);
const speaker = CHARACTER_VALIDATOR.parse({ klass: 'Character', id: 1, dbSymbol: 'doran', csvFileId: 700001, lines: [{ key: 1, kind: 'talk', text: 0, scene: { blocks: [], nextBlockId: 1 } }] });
const kept = withScene(speaker, 1, { ...sceneAsConversation(speaker, speaker.lines[0]), cast });
expect('a scene inside a line keeps them; one without them is saved as before', JSON.stringify(CHARACTER_VALIDATOR.parse(kept).lines[0].scene.cast) === JSON.stringify(cast) && !('cast' in withScene(speaker, 1, sceneAsConversation(speaker, speaker.lines[0])).lines[0].scene));
expect('who is in a step', peopleIn(walk('vex', by('doran'), { look: { who: 'player' } })).join() === 'vex,doran,player' && peopleIn(createBlock('camera', ids(), '')).length === 0);
