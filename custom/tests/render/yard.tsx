// The yard: ground, people and helpers of the tests that work out scenes without a browser (scene_moments.tsx, together.tsx). The same ground and people as in
// custom/tests/world/world_stage_test.rb.
import './i18n_stub';
import { JSDOM } from 'jsdom';
(global as any).window = new JSDOM('').window; (window as any).api = { platform: 'linux' }; (global as any).document = window.document;
const { personAt, stageMoments } = require('../../../src/utils/dialogue/stageMoments');
const { stageStart } = require('../../../src/utils/dialogue/stageStart');
const { CONVERSATION_BLOCK_VALIDATOR, CONVERSATION_VALIDATOR } = require('../../../src/models/entities/conversation');
const { CHARACTER_VALIDATOR } = require('../../../src/models/entities/character');
const { CHARACTER_TYPE_VALIDATOR } = require('../../../src/models/entities/characterType');
const { EVENT_PLACEMENTS_VALIDATOR } = require('../../../src/models/entities/eventPlacements');
const expect = (label: string, ok: boolean, got?: unknown) => console.log(ok ? 'PASS' : 'FAIL', label, ok || got === undefined ? '' : JSON.stringify(got));

// ---- the ground and people of custom/tests/world/world_stage_test.rb ------------------------------------------------------------------------------------
const YARD = [
  '..............................', '.........................###..', '.........................#.#..', '.........................###..', '...######.....................', '...#.....................#####',
  '...######................#....', '.........................#.###', '...........#######.......#.#..', '...........#.....#.......#.#..', '...........#######.......#.#..', '..............................',
  '..............................', '..............................', '..............................', '..............................',
];
const ROOM = ['############', '#..........#', '#..........#', '#..........#', '#..........#', '#..........#', '#..........#', '#..........#', '#..........#', '#####.######'];
const map = (id: number, rows: string[]) => ({
  klass: 'Map', id, dbSymbol: `map0${id}`,
  tileMetadata: { width: rows[0].length, height: rows.length, tilesets: [], tileByTileId: [[{ globalId: 1 }, { passage: 0 }], [{ globalId: 2 }, { passage: 15 }]], layerData: rows.flatMap((row) => [...row].map((c) => [c === '#' ? 1 : 0])) },
});
const is = (uid: number) => ({ kind: 'state', uid, op: 'is', value: true });
const person = (id: number, dbSymbol: string, places: object[]) => CHARACTER_VALIDATOR.parse({ klass: 'Character', id, dbSymbol, csvFileId: 700000 + id, sprite: `npc_${dbSymbol}`, places });
const project: any = {
  maps: { map012: map(12, YARD), map013: map(13, ROOM) }, mapLinks: {}, events: {}, quests: {}, pokemon: { miltank: { forms: [{ resources: { character: '241', characterShiny: '241s' } }] } }, conversations: {}, worldStates: {}, trainers: {},
  characters: {
    doran: person(1, 'doran', [{ key: 'cell', map: 13, x: 1, y: 1, direction: 2, when: { kind: 'period', periods: ['night'] } }, { key: 'home', map: 12, x: 5, y: 5, direction: 2 }]), vex: person(2, 'vex', []),
    lyra: person(3, 'lyra', [{ key: 'p1', map: 12, x: 20, y: 5, direction: 4 }, { key: 'p2', map: 12, x: 3, y: 12, direction: 2 }]), mira: person(4, 'mira', [{ key: 'p1', map: 13, x: 4, y: 4, direction: 2 }]), boxed: person(5, 'boxed', [{ key: 'p1', map: 12, x: 26, y: 2, direction: 2 }]),
  },
  characterTypes: { sailor: CHARACTER_TYPE_VALIDATOR.parse({ klass: 'CharacterType', id: 1, dbSymbol: 'sailor', csvFileId: 720000, sprites: ['sailor'] }) },
  eventPlacements: {
    map012: EVENT_PLACEMENTS_VALIDATOR.parse({ klass: 'EventPlacements', id: 12, dbSymbol: 'map012', mapId: 12, nextUid: 9, placements: [
      { uid: 1, x: 10, y: 10, direction: 6, who: '@sailor' }, { uid: 2, x: 28, y: 14, direction: 2, who: '@sailor' }, { uid: 3, x: 14, y: 9, direction: 2, who: '@sailor' }, { uid: 4, x: 17, y: 13, direction: 2, who: '@sailor', here: is(3) },
    ], spots: [{ key: 's1', name: 'gate', x: 12, y: 3, direction: 8 }] }),
    map013: EVENT_PLACEMENTS_VALIDATOR.parse({ klass: 'EventPlacements', id: 13, dbSymbol: 'map013', mapId: 13, nextUid: 3, placements: [{ uid: 1, x: 5, y: 9, direction: 8, behaviours: [{ kind: 'door', to: { map: 12, x: 6, y: 2, direction: 2 } }] }] }),
  },
};
const cap = (who: string) => who.replace(/^@/, '').replace(/^./, (c) => c.toUpperCase());
const data: any = { speakerName: cap, mapName: (id: number) => `Map ${id}`, itemName: cap, trainerName: cap, row: () => undefined, rows: [], situations: [], facts: [], places: [], maps: [], options: () => [] };
const moment: any = { projectData: project, data, eventName: (symbol: string) => symbol, situation: () => ({}) };
const cast = [{ key: 'guard', name: 'Guard', look: { type: 'sailor' } }, { key: 'miltank', name: 'Miltank', look: { creature: 'miltank' } }, { key: 'crate', name: 'a crate', look: { picture: 'crate.png' } }];
let n = 0;
const block = (kind: string, more: object = {}): any => CONVERSATION_BLOCK_VALIDATOR.parse({ id: `b${++n}`, kind, ...more });
const at = (x: number, y: number, m = 12, more = {}) => ({ kind: 'place', at: { map: m, x, y, direction: 0, door: 0, spot: '', ...more } });
const by = (who: string, side = 'any') => ({ kind: 'person', who, side });
const walk = (who: string, to: any, more = {}) => block('walk', { who, to, ...more });
const say = () => block('line', { speaker: { type: 'narrator' }, text: 1 });
const OUT = { kind: 'out' };
const sceneOf = (blocks: any[], more = {}) => CONVERSATION_VALIDATOR.parse({ klass: 'Conversation', id: 1, dbSymbol: 'the_arrest', csvFileId: 600000, blocks, cast, ...more });
const begin = (x = 12, y = 12, along: string[] = [], direction = 2) => stageStart(moment, { place: { map: 12, x, y, direction } }, 'doran', along);
const played = (blocks: any[], start = begin(), assume = {}, more = {}) => stageMoments(sceneOf(blocks, more), project, start, assume);
const where = (snap: any, key: string) => { const one = personAt(snap, key); return one?.here ? [one.x, one.y, one.direction] : null; };

export { YARD, ROOM, map, is, person, project, cap, data, moment, cast, block, at, by, walk, say, OUT, sceneOf, begin, played, where, expect };
