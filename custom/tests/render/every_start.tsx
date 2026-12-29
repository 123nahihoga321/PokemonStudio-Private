// "Try every start" (Habitat H5.3c) without a browser: on which tiles a scene can begin (the sides of somebody, the ways into an area), what is found from there
// with every answer, the first step that repairs it. Then random scenes, with Studio's moments from every start, go to <export>-every:
// custom/tests/world/world_every_start_test.rb begins them in the game's code by talking and walking in. With the mouse: custom/tests/scenes/every.mjs.
import './i18n_stub';
import fs from 'fs';
import path from 'path';
import { JSDOM } from 'jsdom';
(global as any).window = new JSDOM('').window; (window as any).api = { platform: 'linux' }; (global as any).document = window.document;
const { everyoneAt, lookedAt, personAt, stageMoments } = require('../../../src/utils/dialogue/stageMoments');
const { stageStart } = require('../../../src/utils/dialogue/stageStart');
const { startGroups, troublesFrom, tryStarts } = require('../../../src/utils/dialogue/everyStart');
const { ConversationIds } = require('../../../src/utils/dialogue/blockTree');
const { talkersOfScene, peopleOfScene } = require('../../../src/utils/dialogue/scenePlay');
const { startsAlone } = require('../../../src/utils/memory/sceneStarts');
const { groundOf, reachable } = require('../../../src/utils/map/paths');
const { CONVERSATION_BLOCK_VALIDATOR, CONVERSATION_VALIDATOR } = require('../../../src/models/entities/conversation');
const { CHARACTER_VALIDATOR } = require('../../../src/models/entities/character');
const { CHARACTER_TYPE_VALIDATOR } = require('../../../src/models/entities/characterType');
const { EVENT_PLACEMENTS_VALIDATOR } = require('../../../src/models/entities/eventPlacements');
const { STATE_GROUP_VALIDATOR } = require('../../../src/models/entities/worldState');
const expect = (label: string, ok: boolean, got?: unknown) => console.log(ok ? 'PASS' : 'FAIL', label, ok || got === undefined ? '' : JSON.stringify(got));
const is = (got: unknown, wanted: unknown) => JSON.stringify(got) === JSON.stringify(wanted);

// a house with Doran in front of it, a yard with a tree and a closed pocket in it, a stall with a counter ("=")
const YARD = [
  '..............................', '..............................', '...######.....................', '...#....#.....................', '...######.....................', '..............................',
  '..............................', '..............................', '..............#####...........', '..............#...#...........', '..............##=##...........', '..............................',
  '..............................', '....................###.......', '....................#.#.......', '....................###.......', '..............................', '..............................',
];
const ROOM = ['############', '#..........#', '#..........#', '#..........#', '#..........#', '#..........#', '#..........#', '#..........#', '#..........#', '#####.######'];
const map = (id: number, rows: string[]) => ({
  klass: 'Map', id, dbSymbol: `map0${id}`,
  tileMetadata: { width: rows[0].length, height: rows.length, tilesets: [], tileByTileId: [[{ globalId: 1 }, { passage: 0 }], [{ globalId: 2 }, { passage: 15 }], [{ globalId: 3 }, { passage: 0x8f }], [{ globalId: 4 }, { systemTag: 384 + 24 }]], layerData: rows.flatMap((row) => [...row].map((c) => [Math.max(0, '.#=v'.indexOf(c))])) },
});
const flag = (uid: number) => ({ kind: 'state', uid, op: 'is', value: true });
const SCENES = Number(process.env.SCENES ?? 24);
const line = (key: number) => ({ key, kind: 'talk', text: 1, when: flag(100 + key), scene: { conversation: `every${key}` } });
const LINES = Array.from({ length: SCENES }, (_, i) => line(i + 1));
const person = (id: number, dbSymbol: string, places: object[], more = {}) => CHARACTER_VALIDATOR.parse({ klass: 'Character', id, dbSymbol, csvFileId: 700000 + id, sprite: `npc_${dbSymbol}`, places, ...more });
const inside = (key: string) => ({ kind: 'inside', place: `map012.${key}` });
const start = (uid: number, scene: string, when: object) => ({ uid, key: `s${uid}`, type: 'situation', scope: 'global', default: false, when, then: [], repeat: 'every', scene });
const project: any = {
  maps: { map012: map(12, YARD), map013: map(13, ROOM) }, mapLinks: {}, events: {}, quests: {}, pokemon: {}, conversations: {}, trainers: {},
  characters: {
    doran: person(1, 'doran', [{ key: 'home', map: 12, x: 5, y: 5, direction: 2 }], { lines: LINES }), vex: person(2, 'vex', []), lyra: person(3, 'lyra', [{ key: 'p1', map: 12, x: 12, y: 13, direction: 4 }]),
    clerk: person(4, 'clerk', [{ key: 'p1', map: 12, x: 16, y: 9, direction: 2 }]), sitting: person(5, 'sitting', [{ key: 'p1', map: 12, x: 25, y: 3, direction: 6, movement: { moveType: 0, moveSpeed: 3, moveFrequency: 3, route: '', walkAnime: true, stepAnime: false, directionFix: true, through: false, alwaysOnTop: false } }]),
  },
  characterTypes: { sailor: CHARACTER_TYPE_VALIDATOR.parse({ klass: 'CharacterType', id: 1, dbSymbol: 'sailor', csvFileId: 720000, sprites: ['sailor'] }) },
  worldStates: { flags: STATE_GROUP_VALIDATOR.parse({ klass: 'StateGroup', id: 1, dbSymbol: 'flags', path: '', description: '', entries: [
    ...LINES.map(({ key }) => ({ uid: 100 + key, key: `flag${key}`, type: 'flag', scope: 'global', switchId: 200 + key, default: false })), ...LINES.map(({ key }) => ({ uid: 200 + key, key: `now${key}`, type: 'flag', scope: 'global', switchId: 300 + key, default: false })),
    ...LINES.map(({ key }) => start(300 + key, `every${key}`, { all: [inside('a1'), flag(200 + key)] })), start(400, 'plain', { all: [inside('a1')] }), start(401, 'anywhere', { all: [{ kind: 'map', maps: [13] }] }), start(402, 'spot', { all: [inside('s1')] }),
  ] }) },
  eventPlacements: {
    map012: EVENT_PLACEMENTS_VALIDATOR.parse({ klass: 'EventPlacements', id: 12, dbSymbol: 'map012', mapId: 12, csvFileId: 740012, nextUid: 9, placements: [{ uid: 1, x: 10, y: 7, direction: 6, who: '@sailor' }], spots: [{ key: 's1', name: 'gate', x: 28, y: 1, direction: 8 }], areas: [{ key: 'a1', name: 'Yard', rects: [{ x: 19, y: 12, w: 4, h: 4 }] }] }),
    map013: EVENT_PLACEMENTS_VALIDATOR.parse({ klass: 'EventPlacements', id: 13, dbSymbol: 'map013', mapId: 13, csvFileId: 740013, nextUid: 3, placements: [{ uid: 1, x: 5, y: 9, direction: 8, behaviours: [{ kind: 'door', to: { map: 12, x: 21, y: 12, direction: 2 } }] }] }),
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
const who = (name: string) => ({ who: name, name: cap(name), label: cap(name) });
const groupsOf = (scene: string, people: string[], along: string[] = [], now = moment) => startGroups(now, scene, people.map(who), 'doran', along);
const report = (blocks: any[], groups: any[]) => [...tryStarts(sceneOf(blocks), project, groups)].pop() as any;
const tilesOf = (group: any) => group.points.map(({ tile }: any) => [tile.x, tile.y, tile.direction]);

// ---- where it begins ------------------------------------------------------------------------------------------------------------------------------------------
let [group] = groupsOf('', ['doran']);
expect('a talk: from each side one can stand on, looking at them; not from inside the wall behind them', is(tilesOf(group), [[5, 6, 8], [4, 5, 6], [6, 5, 4]]) && group.apart === 0, tilesOf(group));
expect('... they turn to the player', is(group.points.map(({ start: one }: any) => one.turned), [2, 4, 6]) && personAt(stageMoments(sceneOf([say()]), project, group.points[1].start).start, 'doran').direction === 4);
[group] = groupsOf('', ['clerk']);
expect('behind a counter: only across it; the closed stall behind it is no way in', is(tilesOf(group), [[16, 11, 8]]) && group.apart === 2, [tilesOf(group), group.apart]);
[group] = groupsOf('', ['sitting']);
expect('somebody who keeps their direction does not turn', group.points.length === 4 && group.points.every(({ start: one }: any) => one.turned === undefined));
expect('somebody who is on no map, or comes along: said, nothing tried', /not there/.test(groupsOf('', ['vex'])[0].note) && /comes along/.test(groupsOf('', ['doran'], ['doran'])[0].note));
[group] = groupsOf('plain', []);
const yard = tilesOf(group);
expect('an area: every tile and side one walks in by', yard.some((tile: number[]) => is(tile, [19, 12, 6])) && yard.some((tile: number[]) => is(tile, [19, 12, 2])) && yard.some((tile: number[]) => is(tile, [22, 12, 4])) && !yard.some(([x, y]: number[]) => (x > 19 && y > 12)) && yard.every(([x, y]: number[]) => x === 19 || y === 12), yard);
expect('... and the tile a door leads to', yard.some((tile: number[]) => is(tile, [21, 12, 2])) && groupsOf('plain', [])[0].points.every(({ start: one }: any) => one.turned === undefined));
[group] = groupsOf('every1', []);
expect('with another condition also a tile one stands on already; the closed pocket is left out', group.apart === 1 && group.points.length === yard.length, [group.apart, group.points.length, yard.length]);
expect('a spot: from all of its sides', is(tilesOf(groupsOf('spot', [])[0]).map((tile: number[]) => tile[2]), [2, 4, 6, 8]));
expect('a whole map: said, not guessed', /anywhere/.test(groupsOf('anywhere', [])[0].note) && groupsOf('nothing', []).length === 0);
expect('an area is not a talk: nobody turns to the player', startsAlone(project, 'plain', { map: 12, x: 19, y: 12 }) && !startsAlone(project, 'plain', { map: 12, x: 5, y: 5 }) && startsAlone(project, 'anywhere', { map: 13, x: 1, y: 1 }) && stageStart(moment, { place: { map: 12, x: 19, y: 12, direction: 2 } }, 'doran', [], false).turned === undefined);
const uses = new Map([['plain', [{ source: 'character', name: 'lyra' }]]]);
const withMain = { ...project, conversations: { plain: { character: 'doran', blocks: [] } } };
expect('the main character of a scene is not somebody one talks to for it', is(talkersOfScene(withMain, data, 'plain', uses).map((one: any) => one.who), ['lyra']) && is(peopleOfScene(withMain, data, 'plain', uses).map((one: any) => one.who), ['lyra', 'doran']));
const cliff = groundOf(map(20, ['.....', '.....', 'vvvvv', '.....', '.....']) as any);
expect('down a ledge, not up again', is(cliff.jump(2, 1, 2), { x: 2, y: 3 }) && cliff.jump(2, 3, 8) === undefined && !cliff.stands(2, 2) && reachable(cliff, [{ x: 0, y: 0 }])({ x: 4, y: 4 }));
const ledge: any = { ...project, maps: { ...project.maps, map012: map(12, ['..............................', '..............................', 'vvvvvvvvvvvvvvvvvvvvvvvvvvvvvv', ...Array.from({ length: 15 }, () => '.'.repeat(30))]) }, eventPlacements: { map012: { ...project.eventPlacements.map012, areas: [{ key: 'a1', name: 'Yard', rects: [{ x: 5, y: 3, w: 1, h: 1 }] }] } } };
expect('... which is a way into an area too', is(tilesOf(startGroups({ ...moment, projectData: ledge }, 'plain', [], '', [])[0]).map((tile: number[]) => tile[2]).sort(), [2, 4, 6, 8]));

// ---- what is found ----------------------------------------------------------------------------------------------------------------------------------------------
[group] = groupsOf('', ['doran']);
let steps = [walk('player', { kind: 'steps', direction: 4, count: 3 }), say()];
let found = report(steps, [group]);
expect('three steps left: from every side, also past Doran', found.finished && found.of === 3 && found.steps.length === 0, found.steps);
steps = [walk('player', { kind: 'steps', direction: 8, count: 2 }), say()];
found = report(steps, [group]);
expect('two steps up: the house is there on every side', found.steps.length === 1 && found.steps[0].points.length === 3 && !found.cure, found.steps);
steps = [walk('lyra', at(4, 5)), say()];
found = report(steps, [group]);
expect('somebody walks to the tile the player may stand on: only from that side', is(found.steps.map((step: any) => [step.block, step.points]), [[steps[0].id, ['talk:doran:4']]]) && /stands on/.test(found.steps[0].problem), found.steps);
expect('... the player walks to another side first, looks at Doran, who turns to them: tried, and it works', !!found.cure && !is([found.cure.tile.x, found.cure.tile.y], [4, 5]) && is(found.cure.make(new ConversationIds(sceneOf(steps))).map((one: any) => [one.kind, one.who]), [['walk', 'player'], ['turn', 'this']]), found.cure);
const cured = [...found.cure.make(new ConversationIds(sceneOf(steps))), ...steps];
expect('... with it in the scene nothing is left to repair', report(cured, [group]).steps.length === 0);
const both = [walk('lyra', at(4, 5)), walk('vex', at(1, 1)), say()];
found = report(both, [group]);
expect('what never works is told apart, and does not stand in the way of the cure', found.steps.find((step: any) => step.block === both[1].id).points.length === 3 && !!found.cure);
const inner = walk('lyra', at(4, 5));
const late = walk('lyra', at(6, 5));
const question = block('choice', { options: [{ text: 1, blocks: [say(), inner] }, { text: 2, blocks: [block('choice', { options: [{ text: 1, blocks: [] }, { text: 2, blocks: [late] }] })] }] });
found = report([question, say()], [group]);
const reason = (id: string) => [...found.troubles.values()].flat().find((one: any) => one.block === id);
expect('every answer is tried; the report says which one leads there', found.steps.length === 2 && reason(inner.id).assume[question.id] === 0 && is(Object.values(reason(late.id).assume), [1, 1]) && !found.partly, found.steps);
const many = Array.from({ length: 12 }, () => block('choice', { options: [{ text: 1, blocks: [say()] }, { text: 2, blocks: [walk('lyra', at(4, 5)), walk('lyra', at(12, 13))] }] }));
const tried = troublesFrom(sceneOf(many), project, group.points[1].start);
expect('twelve questions in a row: each answer once, and it says that not all combinations were tried', tried.partly && tried.troubles.length === 12, tried.troubles.length);
const area = groupsOf('plain', [])[0];
found = report([walk('player', { kind: 'steps', direction: 2, count: 2 }), say()], [area]);
expect('an area: two steps down end in the wall from most of its tiles; no first step of the player is offered that was not tried', found.steps.length === 1 && found.steps[0].points.length < found.of && (!found.cure || report([...found.cure.make(new ConversationIds(sceneOf([]))), walk('player', { kind: 'steps', direction: 2, count: 2 }), say()], [area]).steps.length === 0), [found.steps, found.of, !!found.cure]);
expect('an area: the cure has nobody to look at', !found.cure || found.cure.make(new ConversationIds(sceneOf([]))).length === 1);

// ---- the same as the game ------------------------------------------------------------------------------------------------------------------------------------------
let seed = Number(process.env.SEED ?? 815);
const random = (count: number) => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor((seed / 2147483648) * count); };
const any = <T,>(list: T[]) => list[random(list.length)];
const PEOPLE = ['doran', 'lyra', 'player', 'this', '@sailor'];
const near = () => any([at(2 + random(8), 5 + random(4)), at(18 + random(6), 11 + random(3)), at(random(30), random(18)), at(21, 14), at(7, 3)]);
const steady = (): any[] => {
  switch (random(8)) {
    case 0: return [block('turn', { who: any(PEOPLE), look: any([{ direction: any([2, 4, 6, 8]) }, { who: any(PEOPLE), away: random(2) === 0 }]), keep: false })];
    case 1: return [block('person', { do: 'appear', who: any(PEOPLE), to: any([near(), by(any(PEOPLE), 'front')]), direction: 0 }), block('wait', { seconds: 1 })];
    default: return [walk(any(PEOPLE), any([near(), by(any(PEOPLE)), by(any(PEOPLE), 'front'), { kind: 'steps', direction: any([2, 4, 6, 8]), count: 1 + random(4) }]), { pace: 'run' })];
  }
};
const scenes = LINES.map(({ key }) => {
  const blocks: any[] = [];
  const marks: string[] = [];
  Array.from({ length: 1 + random(3) }).forEach(() => { const mark = say(); blocks.push(...steady(), block('wait', { seconds: 0.5 }), mark); marks.push(mark.id); });
  const scene = sceneOf([...blocks, say()], { id: key, dbSymbol: `every${key}` });
  const starts = [...groupsOf('', ['doran']), ...startGroups(moment, `every${key}`, [], '', [])].flatMap(({ points }: any) => points).map(({ id, tile, start: one }: any) => {
    const told = stageMoments(scene, project, one);
    const seen = marks.map((mark) => {
      const snap = told.moments.get(mark).after;
      return { camera: (({ x, y }) => [x, y])(lookedAt(snap)), people: everyoneAt(snap).map(({ key: name, x, y, direction }: any) => [name, x, y, direction]).sort((a: any, b: any) => (a[0] < b[0] ? -1 : 1)) };
    });
    return { talk: id.startsWith('talk'), x: tile.x, y: tile.y, direction: tile.direction, seen, noWay: [...told.moments.values()].some(({ problem }: any) => /no way from/.test(problem ?? '')) };
  });
  return { key, scene, starts };
});
const all = scenes.flatMap(({ starts }) => starts);
expect('random scenes from every start: by talking and by walking in, some without a way', all.some(({ talk }) => talk) && all.some(({ talk }) => !talk) && all.some(({ noWay }) => noWay), all.length);
const long = Array.from({ length: 60 }, (_, i) => walk(any(['doran', 'lyra', 'player']), at(i % 28, 5 + (i % 3))));
const from = performance.now(); let slowest = 0; let last = from;
for (const _ of tryStarts(sceneOf(long), project, [group, area])) { const now = performance.now(); slowest = Math.max(slowest, now - last); last = now; }
console.log('INFO', `60 walks from ${group.points.length + area.points.length} starts, and looking for a cure: ${(performance.now() - from).toFixed(0)} ms in all, the longest piece ${slowest.toFixed(0)} ms`);
if (process.env.VERDIA_EXPORT) {
  const out = `${process.env.VERDIA_EXPORT}-every`;
  fs.rmSync(out, { recursive: true, force: true });
  const write = (folder: string, name: string, one: unknown) => { fs.mkdirSync(path.join(out, 'Data/Studio', folder), { recursive: true }); fs.writeFileSync(path.join(out, 'Data/Studio', folder, `${name}.json`), JSON.stringify(one)); };
  for (const folder of ['characters', 'characterTypes', 'worldStates', 'eventPlacements']) Object.entries(project[folder]).forEach(([name, one]) => write(folder, name, one));
  scenes.forEach(({ scene }) => write('conversations', scene.dbSymbol, scene));
  fs.writeFileSync(path.join(out, 'starts.json'), JSON.stringify({ yard: YARD, room: ROOM, scenes: scenes.map(({ key, starts }) => ({ key, starts })) }));
}
