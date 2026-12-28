// Scenes that start where the player walks (Habitat H5.3) without a browser: "the player is in ...", starts as situations and back, where such a scene is
// tried, on which map it is. With mouse and keyboard: custom/tests/scenes/starts.mjs; in the game: custom/tests/world/world_starts_test.rb.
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



const { mapOfScene, placeOfStart, readStart, sceneStarts, startWhen } = require('../../../src/utils/memory/sceneStarts');
const { memoryReferenceProblems } = require('../../../src/utils/lines/lineProblems');
const { conditionProblems } = require('../../../src/views/components/worldLogic/ConditionEditor');
const { canBeSet } = require('../../../src/utils/checkpoints/checkpointFacts');
const data = { ...names.data, places: [{ id: 'map012.a1', label: 'Yard (Oars Rest)' }], trainers: [], items: [], quests: [], maps: [{ id: 12, label: '12' }], options: () => [], lines: () => [] };
const inside = (id = 'map012.a1') => CONDITION_VALIDATOR.parse({ kind: 'inside', place: id });
const night = { kind: 'period', periods: ['night'] };
expect('said in words', describeCondition(inside(), data) === 'the player is in Yard (Oars Rest)' && describeCondition(newConditionLeaf('inside'), data) === 'the player is in ?');
expect('a fact both ways; where the player stands is never set', factId(inside()) === 'inside:map012.a1' && JSON.stringify(leafOf('inside:map012.a1')) === '{"kind":"inside","place":"map012.a1"}' && !canBeSet('inside:map012.a1') && canBeSet('with:doran'));
const facts = collectFacts([inside()], data, {});
expect('"As if" can ask it', facts.length === 1 && !answerIn({}, facts, data)(inside()) && answerIn({ 'inside:map012.a1': true }, facts, data)(inside()));
expect('no place picked, or one that is gone', /pick a spot or area/.test(conditionProblems(newConditionLeaf('inside'), 'when')[0]) && !conditionProblems(inside(), 'when').length && /map012.a9, which does not exist/.test(memoryReferenceProblems([inside('map012.a9')], data)[0]) && !memoryReferenceProblems([inside()], data).length);

const here = { kind: 'inside', place: 'map012.a1' };
const same = (only: any) => JSON.stringify(readStart(startWhen(here, only))) === JSON.stringify({ where: here, only });
expect('a start and its "only when" read back as they were written', [null, night, { all: [] }, { all: [night, { not: night }] }, { any: [night, night] }, { not: night }].every(same));
expect('... also one written on the Memory page', JSON.stringify(readStart({ all: [night, inside(), { kind: 'money', op: 'ge', value: 5 }] })) === JSON.stringify({ where: here, only: { all: [night, { kind: 'money', op: 'ge', value: 5 }] } }) && readStart(inside()).only === null && readStart({ any: [inside(), night] }).where === undefined && readStart({ not: inside() }).where === undefined && readStart({ all: [{ kind: 'map', maps: [12, 13] }] }).where === undefined);
const entry = (uid: number, scene: string | undefined, when: any, more = {}) => ({ uid, key: `k${uid}`, type: 'situation', scope: 'global', default: false, when, then: [], tags: [], repeat: 'once', ...(scene && { scene }), ...more });
const groups: any = { g: { klass: 'StateGroup', dbSymbol: 'g', path: '', entries: [entry(1, 'the_arrest', startWhen(here, night), { label: 'Yard', repeat: 'every' }), entry(2, undefined, inside()), entry(3, 'other', night)] } };
expect('only situations with a scene are starts', JSON.stringify(sceneStarts(groups).map((start: any) => [start.uid, start.name, start.every, !!start.where])) === '[[1,"Yard",true,true],[3,"k3",false,false]]' && !sceneStarts(undefined).length);

const area = (rects: any[]) => ({ ...project, eventPlacements: { map012: { ...project.eventPlacements.map012, areas: [{ key: 'a1', name: 'Yard', rects }] } }, worldStates: groups, mapLinks: {} });
const yard = area([{ x: 0, y: 0, w: 3, h: 1 }]);
const spot = placeOfStart(yard, here);
expect('it is tried in the middle of the area, on a spot where the spot is', spot?.map === 12 && spot.x === 1 && spot.y === 0 && placeOfStart(yard, { kind: 'inside', place: 'map012.s1' })?.x === 9 && placeOfStart(yard, { kind: 'inside', place: 'map012.a7' }) === undefined && placeOfStart(yard, { kind: 'map', map: 13 }) === undefined, spot);
const { isWall, mapSize } = require('../../../src/utils/map/mapGround');
const size = mapSize(yard.maps.map012);
const walls = Array.from({ length: size.width * size.height }, (_unused, i) => ({ x: i % size.width, y: Math.floor(i / size.width) })).filter(({ x, y }) => x > 0 && x < size.width - 1 && isWall(yard.maps.map012, x, y) && !isWall(yard.maps.map012, x + 1, y));
expect('... never in a wall', walls.length > 0 && walls.every(({ x, y }) => { const at = placeOfStart(area([{ x: x - 1, y, w: 3, h: 1 }]), here); return !isWall(yard.maps.map012, at.x, at.y); }), walls.length);
expect('the map of the scene is known from it', mapOfScene(yard, 'the_arrest') === 12 && mapOfScene(yard, 'other') === undefined && mapOfScene({ ...yard, worldStates: { g: { ...groups.g, entries: [...groups.g.entries, entry(4, 'the_arrest', startWhen({ kind: 'map', map: 13 }, null))] } } }, 'the_arrest') === undefined);
const camera = block('camera', { to: place(1, 1, 13) });
const note = (all: any) => sceneMoments(scene([camera]), all, nameOf).get(camera.id)?.problem;
expect('so the camera on another map is noticed in the first step', /cannot look at another map/.test(note(yard) ?? '') && !note({ ...yard, worldStates: {} }));
