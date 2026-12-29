// Maps that lie side by side, on the stage (Habitat H5.3c.1) without a browser: people near the border of the next map are there, walk over it, and "Try every
// start" knows them. Then random scenes near two borders go to <export>-linked: custom/tests/world/world_linked_maps_test.rb plays them in the game's code.
import './i18n_stub';
import fs from 'fs';
import path from 'path';
import { JSDOM } from 'jsdom';
(global as any).window = new JSDOM('').window; (window as any).api = { platform: 'linux' }; (global as any).document = window.document;
const { everyoneAt, lookedAt, personAt, stageMoments } = require('../../../src/utils/dialogue/stageMoments');
const { peopleAround, stageStart } = require('../../../src/utils/dialogue/stageStart');
const { startGroups, tryStarts } = require('../../../src/utils/dialogue/everyStart');
const { bend, bendsOf, placeTarget } = require('../../../src/utils/dialogue/stageEdits');
const { sceneMoments } = require('../../../src/utils/dialogue/sceneMoments');
const { tileOnMap, tileSeenFrom } = require('../../../src/utils/map/linkedMaps');
const { CONVERSATION_BLOCK_VALIDATOR, CONVERSATION_VALIDATOR } = require('../../../src/models/entities/conversation');
const { CHARACTER_VALIDATOR } = require('../../../src/models/entities/character');
const { CHARACTER_TYPE_VALIDATOR } = require('../../../src/models/entities/characterType');
const { EVENT_PLACEMENTS_VALIDATOR } = require('../../../src/models/entities/eventPlacements');
const { STATE_GROUP_VALIDATOR } = require('../../../src/models/entities/worldState');
const expect = (label: string, ok: boolean, got?: unknown) => console.log(ok ? 'PASS' : 'FAIL', label, ok || got === undefined ? '' : JSON.stringify(got));
const is = (got: unknown, wanted: unknown) => JSON.stringify(got) === JSON.stringify(wanted);

// the square; east of it the road (two tiles lower), a wall with a gap on their border; north of it the field, five tiles to the right
const SQUARE = [
  '..............................', '..............................', '...######.....................', '...#....#.....................', '...######....................#', '.............................#',
  '.............................#', '..............................', '..............................', '..............................', '.............................#', '.............................#',
  '....................###......#', '....................#.#.......', '....................###.......', '..............................', '..............................', '..............................',
];
const ROAD = [
  '....................', '....................', '....................', '......##............', '......##............', '....................', '....................', '....................',
  '#######.............', '....................', '....................', '....................', '....................', '....................',
];
const FIELD = ['....................', '....................', '....................', '....................', '....................', '..####..............', '....................', '....................', '....................', '#####...............'];
const map = (id: number, rows: string[]) => ({
  klass: 'Map', id, dbSymbol: `map0${id}`,
  tileMetadata: { width: rows[0].length, height: rows.length, tilesets: [], tileByTileId: [[{ globalId: 1 }, { passage: 0 }], [{ globalId: 2 }, { passage: 15 }]], layerData: rows.flatMap((row) => [...row].map((c) => [c === '#' ? 1 : 0])) },
});
const flag = (uid: number) => ({ kind: 'state', uid, op: 'is', value: true });
const person = (id: number, dbSymbol: string, places: object[]) => CHARACTER_VALIDATOR.parse({ klass: 'Character', id, dbSymbol, csvFileId: 700000 + id, sprite: `npc_${dbSymbol}`, places });
const file = (id: number, placements: object[], more = {}) => EVENT_PLACEMENTS_VALIDATOR.parse({ klass: 'EventPlacements', id, dbSymbol: `map0${id}`, mapId: id, csvFileId: 740000 + id, nextUid: 9, placements, ...more });
const link = (mapId: number, links: object) => ({ klass: 'MapLink', id: mapId, dbSymbol: `maplink_${mapId}`, mapId, northMaps: [], eastMaps: [], southMaps: [], westMaps: [], ...links });
const project: any = {
  maps: { map012: map(12, SQUARE), map014: map(14, ROAD), map015: map(15, FIELD) },
  mapLinks: { a: link(12, { eastMaps: [{ mapId: 14, offset: 2 }], northMaps: [{ mapId: 15, offset: 5 }] }), b: link(14, { westMaps: [{ mapId: 12, offset: -2 }] }) },
  events: {}, quests: {}, pokemon: {}, conversations: {}, trainers: {},
  characters: {
    doran: person(1, 'doran', [{ key: 'home', map: 12, x: 5, y: 5, direction: 2 }]), tomas: person(2, 'tomas', [{ key: 'p1', map: 14, x: 5, y: 6, direction: 4 }]), mira: person(3, 'mira', [{ key: 'p1', map: 14, x: 15, y: 6, direction: 4 }]),
    lyra: person(4, 'lyra', [{ key: 'p1', map: 12, x: 2, y: 15, direction: 2, when: flag(1) }, { key: 'p2', map: 15, x: 12, y: 7, direction: 2 }]), away: person(5, 'away', [{ key: 'p1', map: 14, x: 3, y: 12, direction: 2, when: flag(1) }]),
  },
  characterTypes: { sailor: CHARACTER_TYPE_VALIDATOR.parse({ klass: 'CharacterType', id: 1, dbSymbol: 'sailor', csvFileId: 720000, sprites: ['sailor'] }) },
  worldStates: { flags: STATE_GROUP_VALIDATOR.parse({ klass: 'StateGroup', id: 1, dbSymbol: 'flags', path: '', description: '', entries: [
    { uid: 1, key: 'flag1', type: 'flag', scope: 'global', switchId: 101, default: false },
    { uid: 2, key: 'meet', type: 'situation', scope: 'global', default: false, when: { all: [{ kind: 'inside', place: 'map012.a1' }] }, then: [], repeat: 'once', scene: 'tomas_comes' },
  ] }) },
  eventPlacements: {
    map012: file(12, [{ uid: 1, x: 10, y: 7, direction: 6, who: '@sailor' }], { areas: [{ key: 'a1', name: 'Yard', rects: [{ x: 23, y: 7, w: 3, h: 3 }] }] }),
    map014: file(14, [{ uid: 1, x: 2, y: 2, direction: 6, who: '@sailor' }, { uid: 2, x: 12, y: 2, direction: 6, who: '@sailor' }], { spots: [{ key: 's1', name: 'corner', x: 3, y: 10, direction: 2 }] }),
    map015: file(15, [{ uid: 1, x: 14, y: 8, direction: 2, who: '@sailor' }, { uid: 2, x: 14, y: 0, direction: 2, who: '@sailor' }]),
  },
};
const cap = (who: string) => who.replace(/^@/, '').replace(/^./, (c) => c.toUpperCase());
const data: any = { speakerName: cap, mapName: (id: number) => `Map ${id}`, itemName: cap, trainerName: cap, row: () => undefined, rows: [], situations: [], facts: [], places: [{ id: 'map012.a1', label: 'Yard' }], maps: [], options: () => [] };
const moment: any = { projectData: project, data, eventName: (symbol: string) => symbol, situation: () => ({}) };
let n = 0;
const block = (kind: string, more: object = {}): any => CONVERSATION_BLOCK_VALIDATOR.parse({ id: `b${++n}`, kind, ...more });
const at = (x: number, y: number, m = 12) => ({ kind: 'place', at: { map: m, x, y, direction: 0, door: 0, spot: '' } });
const by = (who: string, side = 'any') => ({ kind: 'person', who, side });
const walk = (who: string, to: any, more = {}) => block('walk', { who, to, ...more });
const say = () => block('line', { speaker: { type: 'narrator' }, text: 1 });
const sceneOf = (blocks: any[], more = {}) => CONVERSATION_VALIDATOR.parse({ klass: 'Conversation', id: 1, dbSymbol: 'the_arrest', csvFileId: 600000, blocks, ...more });
const begin = (x = 24, y = 8, now = moment) => stageStart(now, { place: { map: 12, x, y, direction: 6 } }, 'doran', [], false);
const played = (blocks: any[], start = begin()) => stageMoments(sceneOf(blocks), project, start);
const where = (snap: any, key: string) => { const one = personAt(snap, key); return one?.here ? [one.x, one.y, one.direction] : null; };

// ---- who is there ------------------------------------------------------------------------------------------------------------------------------------------------
const later = { ...moment, situation: (facts: any[]) => Object.fromEntries(facts.filter(({ id }) => /^state:1:/.test(id)).map(({ id }) => [id, true])) };
const whereNow = (all: any[], who: string) => { const one = all.find(({ key, here: there }) => key === who && there); return one && [one.x, one.y]; };
const people = peopleAround(moment, project.maps.map012);
const here = people.filter((one: any) => one.here).map(({ key, x, y }: any) => [key, x, y]).sort();
expect('people near the border of the maps beside it are there too, on tiles beyond the edge; those further away are not', is(here, [['doran', 5, 5], ['lyra', 17, -3], ['map012#1', 10, 7], ['map014#1', 32, 4], ['map015#1', 19, -2], ['tomas', 35, 8]]), here);
expect('... each once: somebody with a place on both maps is where they are now', people.filter(({ key }: any) => key === 'lyra').length === 1 && is(whereNow(peopleAround(later, project.maps.map012), 'lyra'), [2, 15]) && is(whereNow(peopleAround(later, project.maps.map012), 'away'), [33, 14]), peopleAround(later, project.maps.map012).filter(({ key }: any) => key === 'lyra' || key === 'away'));
expect('... as far as the project shows of the next map', peopleAround({ ...moment, strip: { x: 14, y: 7 } }, project.maps.map012).some(({ key }: any) => key === 'mira'));

// ---- the scene of the owner's playtest: the player walks into an area, somebody comes over from the next map ------------------------------------------------------
const camera = block('camera', { do: 'follow', to: by('tomas') });
const comes = walk('tomas', by('player'));
const meeting = [camera, comes, say()];
let play = played(meeting);
const way = play.moments.get(comes.id).ways[0];
expect('he comes over the border to the player, step by step', [...play.moments.values()].every(({ problem }: any) => !problem) && way.steps.length === 10 && way.from.x === 35 && way.steps.every((step: any, i: number) => Math.abs(step.x - (way.steps[i - 1] ?? way.from).x) + Math.abs(step.y - (way.steps[i - 1] ?? way.from).y) === 1), [way, play.moments.get(comes.id).problem]);
expect('... the camera goes with him', is(lookedAt(play.moments.get(comes.id).after), personAt(play.moments.get(comes.id).after, 'tomas')));
const groups = startGroups(moment, 'tomas_comes', [], 'doran', []);
const report = [...tryStarts(sceneOf(meeting), project, groups)].pop() as any;
expect('"Try every start": it works from every tile of the area', groups[0].points.length >= 8 && report.finished && report.steps.length === 0, report.steps);
play = played([walk('mira', by('player')), walk('vex', by('player'))]);
expect('somebody too far from the border: said why', /Mira is on Map 14, too far from the border/.test([...play.moments.values()][0].problem) && /not here at this moment/.test([...play.moments.values()][1].problem), [...play.moments.values()].map(({ problem }: any) => problem));
const back = [walk('doran', at(3, 6, 14)), walk('doran', at(18, 6, 14)), walk('tomas', at(6, 3, 14)), walk('player', at(3, 6, 14))];
play = played(back);
const problems = back.map(({ id }) => play.moments.get(id).problem ?? '');
expect('to a tile of the next map: the real way; not further than the game looks; a wall there; the player stays on this map', problems[0] === '' && play.moments.get(back[0].id).ways[0].steps.length > 20 && /no way/.test(problems[1]) && /wall/.test(problems[2]) && /Go to/.test(problems[3]), problems);

const unknown = { ...project, maps: { ...project.maps, map014: { ...project.maps.map014, tileMetadata: null } } };
const blind = stageMoments(sceneOf(meeting), unknown, stageStart({ ...moment, projectData: unknown }, { place: { map: 12, x: 24, y: 8, direction: 6 } }, 'doran', [], false));
expect('a next map that was never converted: nothing is claimed about the way', !blind.moments.get(comes.id).problem && is(where(blind.moments.get(comes.id).after, 'tomas')?.slice(0, 2).map((one: number, i: number) => Math.abs(one - [24, 8][i])).reduce((a: number, b: number) => a + b), 1), blind.moments.get(comes.id).problem);

// ---- what the mouse writes, and the page of the scene ----------------------------------------------------------------------------------------------------------------
const square = project.maps.map012;
expect('a tile beyond the edge is one of the next map, with its spot', is(placeTarget(project, square, { x: 33, y: 12 }).at, { map: 14, x: 3, y: 10, direction: 0, door: 0, spot: 's1' }) && placeTarget(project, square, { x: 3, y: 3 }).at.map === 12 && is(tileSeenFrom(project, square, { map: 15, x: 0, y: 9 }), { x: 5, y: -1 }) && tileOnMap(project, square, { x: 40, y: 40 }).map === square);
const via = bend([], way, 2, { map: 14, x: 3, y: 7 });
play = played([walk('tomas', by('player'), { via })]);
const [bent] = [...play.moments.values()] as any[];
expect('a way bent on the next map goes through there, and the bend is drawn there', bent.ways[0].steps.some(({ x, y }: any) => x === 33 && y === 9) && is(bendsOf(via, bent.ways[0], (tile: any) => tileSeenFrom(project, square, tile)).map(({ tile }: any) => tile), [{ x: 33, y: 9 }]), bent.problem);
const pageSteps = [walk('tomas', at(24, 8)), walk('tomas', at(3, 6, 14)), walk('mira', at(24, 8)), walk('doran', at(1, 1, 15)), walk('doran', { kind: 'steps', direction: 2, count: 4 })];
const notes = sceneMoments(sceneOf(pageSteps), project, cap);
expect('the page says how long such a walk is, and nothing wrong about it', notes.get(pageSteps[0].id)?.walk.tiles === 11 && notes.get(pageSteps[1].id)?.walk.tiles === 9 && pageSteps.every(({ id }) => !notes.get(id)?.problem), pageSteps.map(({ id }) => notes.get(id)));

// ---- the same as the game ------------------------------------------------------------------------------------------------------------------------------------------------
let seed = Number(process.env.SEED ?? 1229);
const random = (count: number) => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor((seed / 2147483648) * count); };
const any = <T,>(list: T[]) => list[random(list.length)];
const PEOPLE = ['doran', 'tomas', 'lyra', 'player', '@sailor', 'mira', 'away', 'tomas'];
const near = () => any([at(20 + random(10), random(18)), at(random(14), random(14), 14), at(random(20), random(10), 15), at(random(30), random(18))]);
const steady = (): any[] => {
  const extra = random(4) === 0 ? { via: [near()].map(({ at: { map: on, x, y } }) => ({ map: on, x, y })) } : {};
  switch (random(9)) {
    case 0: return [block('turn', { who: any(PEOPLE), look: { who: any(PEOPLE), away: random(2) === 0 }, keep: false })];
    case 1: return [block('person', { do: 'appear', who: any(PEOPLE), to: any([near(), by(any(PEOPLE), 'front')]), direction: 0 }), block('wait', { seconds: 1 })];
    case 2: return [block('camera', { do: any(['go', 'follow', 'back']), to: any([near(), by(any(PEOPLE))]), seconds: 0 })];
    case 3: return [walk(any(PEOPLE.filter((who) => who !== 'player')), { kind: 'out' }, { pace: 'run' })];
    default: {
      const own = any(PEOPLE);
      const to = any([near(), near(), by(any(PEOPLE)), by(any(PEOPLE), 'front'), { kind: 'steps', direction: any([2, 4, 6, 8]), count: 1 + random(8) }]);
      return [walk(own, to, { pace: 'run', ...extra })];
    }
  }
};
const scenes = Array.from({ length: Number(process.env.SCENES ?? 150) }, (_, i) => {
  const blocks: any[] = [];
  const marks: string[] = [];
  Array.from({ length: 1 + random(5) }).forEach(() => { const mark = say(); blocks.push(...steady(), block('wait', { seconds: 0.5 }), mark); marks.push(mark.id); });
  const start = { x: any([18, 20, 22, 26, 27, 28]), y: any([1, 3, 7, 8, 9, 16]) }; // not in the area: its own scene would begin
  const told = played(blocks, begin(start.x, start.y));
  const seen = marks.map((id) => {
    const snap = told.moments.get(id).after;
    return { camera: (({ x, y }) => [x, y])(lookedAt(snap)), people: everyoneAt(snap).map(({ key, x, y, direction }: any) => [key, x, y, direction]).sort((a: any, b: any) => (a[0] < b[0] ? -1 : 1)) };
  });
  return { name: `linked${i}`, start, scene: sceneOf([...blocks, say()], { id: i + 10, dbSymbol: `linked${i}` }), seen };
});
expect('random scenes near two borders', scenes.some(({ seen }) => seen.some(({ people: all }: any) => all.some(([key, x]: any) => key === 'tomas' && x < 30))));
if (process.env.VERDIA_EXPORT) {
  const out = `${process.env.VERDIA_EXPORT}-linked`;
  fs.rmSync(out, { recursive: true, force: true });
  const write = (folder: string, name: string, one: unknown) => { fs.mkdirSync(path.join(out, 'Data/Studio', folder), { recursive: true }); fs.writeFileSync(path.join(out, 'Data/Studio', folder, `${name}.json`), JSON.stringify(one)); };
  for (const folder of ['characters', 'characterTypes', 'worldStates', 'eventPlacements']) Object.entries(project[folder]).forEach(([name, one]) => write(folder, name, one));
  write('conversations', 'tomas_comes', sceneOf(meeting, { id: 5, dbSymbol: 'tomas_comes' }));
  scenes.forEach(({ scene }) => write('conversations', scene.dbSymbol, scene));
  const area = groups[0].points.map(({ tile, start }: any) => ({ x: tile.x, y: tile.y, direction: tile.direction, end: where(stageMoments(sceneOf(meeting), project, start).moments.get(comes.id).after, 'tomas') }));
  fs.writeFileSync(path.join(out, 'scenes.json'), JSON.stringify({ grounds: { 12: SQUARE, 14: ROAD, 15: FIELD }, area, scenes: scenes.map(({ name, start, seen }) => ({ name, start, seen })) }));
}
