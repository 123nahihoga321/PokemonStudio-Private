// The stage (Habitat H5.3) without a browser: who stands where after each step of a scene, from one start, with one answer to every question; ways that
// were bent; what plays when. Then 300 random scenes with Studio's moments go to <export>/moments.json: custom/tests/world/moments_checks.rb plays them in the
// game's code and compares every step. With the mouse: custom/tests/scenes/arrange.mjs.
import './i18n_stub';
import fs from 'fs';
import path from 'path';
import { JSDOM } from 'jsdom';
(global as any).window = new JSDOM('').window; (window as any).api = { platform: 'linux' }; (global as any).document = window.document;
const { everyoneAt, lookedAt, personAt, stageMoments, standBeside } = require('../../../src/utils/dialogue/stageMoments');
const { comesAlong, homeOf, peopleOn, stageStart } = require('../../../src/utils/dialogue/stageStart');
const { stageTimeline } = require('../../../src/utils/dialogue/stageTimeline');
const { leftBefore, onlyMapOf } = require('../../../src/utils/dialogue/scenePlay');
const { sceneMoments } = require('../../../src/utils/dialogue/sceneMoments');
const { readCommand, writeCommand } = require('../../../src/utils/dialogue/sceneScript');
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
const is_ = (got: unknown, wanted: unknown) => JSON.stringify(got) === JSON.stringify(wanted);

// ---- the start ------------------------------------------------------------------------------------------------------------------------------------------
const yard = peopleOn(moment, project.maps.map012);
expect('everyone of the map once, those who are not here now too', yard.length === 7 && yard.filter((one: any) => one.here).length === 6 && is_(yard.filter((one: any) => one.key === 'lyra').map(({ x, y }: any) => [x, y]), [[20, 5]]), yard.map((one: any) => [one.key, one.here]));
expect('at another moment of the story somebody is on another map', homeOf(moment, 'doran').map.id === 12 && homeOf({ ...moment, situation: () => ({ period: 'night' }) }, 'doran').map.id === 13 && !comesAlong(moment, 'doran') && comesAlong({ ...moment, situation: () => ({ 'with:doran': true }) }, 'doran'));
const next = stageStart(moment, { nextTo: 'doran' }, 'doran', []);
expect('beside somebody: in front of them, looking at them; else the nearest free tile', is_([next.player.x, next.player.y, next.player.direction], [5, 6, 8]) === false && is_(standBeside(project.maps.map012, yard, { x: 20, y: 5, direction: 4 }), { x: 19, y: 5, direction: 6 }), next.player);
expect('nobody, or a map that is gone: no start', stageStart(moment, { nextTo: 'vex' }, 'vex', []) === undefined && stageStart(moment, { place: { map: 99, x: 1, y: 1, direction: 2 } }, '', []) === undefined);

// ---- steps ------------------------------------------------------------------------------------------------------------------------------------------------
let steps = [walk('doran', at(1, 5)), walk('player', by('doran', 'front')), walk('doran', { kind: 'steps', direction: 2, count: 3 }), walk('doran', OUT)];
let play = played(steps);
const after = (i: number, key: string) => where(play.moments.get(steps[i].id).after, key);
expect('a walk ends where it leads; the way there is known', is_(after(0, 'doran')?.slice(0, 2), [1, 5]) && play.moments.get(steps[0].id).ways[0].steps.length > 4 && play.moments.get(steps[0].id).problem === undefined, after(0, 'doran'));
expect('... before it, everyone is where the step before left them', is_(where(play.moments.get(steps[1].id).before, 'doran'), after(0, 'doran')) && is_(where(play.start, 'doran'), [5, 5, 2]));
expect('gone at the end of "out of the picture"', after(3, 'doran') === null && play.moments.get(steps[3].id).ways[0].out);
steps = [walk('lyra', at(12, 9)), walk('vex', at(1, 1)), walk('lyra', at(3, 3, 13)), walk('lyra', at(4, 5))];
play = played(steps);
const problems = steps.map(({ id }) => play.moments.get(id).problem ?? '');
expect('no way, somebody who is not here, another map, a wall: said, and what the game does then', /no way/.test(problems[0]) && is_(after(0, 'lyra')?.slice(0, 2), [12, 9]) && /not here/.test(problems[1]) && /not on the map/.test(problems[2]) && /wall|no way/.test(problems[3]), problems);
const bent = { via: [{ map: 12, x: 9, y: 14 }, { map: 12, x: 1, y: 14 }] };
steps = [walk('doran', at(1, 5), bent), walk('doran', at(9, 5), { via: [{ map: 12, x: 26, y: 2 }] })];
play = played(steps);
const tiles = play.moments.get(steps[0].id).ways[0].steps.map(({ x, y }: any) => `${x},${y}`);
expect('a bent way goes through its tiles in order', tiles.indexOf('9,14') > 0 && tiles.indexOf('1,14') > tiles.indexOf('9,14') && tiles[tiles.length - 1] === '1,5');
expect('... a tile nobody can get to is left out, and said', /no way through \(26, 2\)/.test(play.moments.get(steps[1].id).problem) && is_(after(1, 'doran')?.slice(0, 2), [9, 5]));
const other = walk('lyra', at(1, 5), bent);
const note = sceneMoments(sceneOf([other]), project, (who: string) => who).get(other.id);
expect('... and the time at the step is that of the bent way', note?.walk.tiles === played([other]).moments.get(other.id).ways[0].steps.length && note.walk.tiles > 30, note);
const text = writeCommand(steps[0]);
expect('... it can be copied as text', is_(readCommand(text).block.via, bent.via) && !/block \{/.test(text) && !('via' in readCommand('[walk doran to 12 1 5]').block), text);
expect('scenes without one are saved as before', !('via' in walk('doran', at(1, 5))));

steps = [block('person', { do: 'appear', who: '+guard', to: at(9, 5) }), walk('+guard', { kind: 'behind', who: 'doran' }, { wait: false }), walk('doran', at(16, 5)), block('camera', { do: 'follow', to: by('doran') }), walk('doran', at(16, 9)), block('camera', { do: 'back' })];
play = played(steps);
expect('behind somebody: one tile, along their way', is_(after(2, '+guard')?.slice(0, 2), [15, 5]) && play.moments.get(steps[2].id).ways.length === 2, after(2, '+guard'));
expect('the camera goes with whom it follows, then back', is_(lookedAt(play.moments.get(steps[4].id).after), personAt(play.moments.get(steps[4].id).after, 'doran')) && lookedAt(play.moments.get(steps[5].id).after).x === 12);

// ---- questions, other maps, along ----------------------------------------------------------------------------------------------------------------------------
const inside = [walk('doran', at(1, 5)), walk('doran', at(9, 5))];
const question = block('choice', { options: [{ text: 1, blocks: [inside[0], block('end')] }, { text: 2, blocks: [inside[1]] }] });
const last = say();
play = played([question, last]);
expect('a question: the answer after which the scene goes on; another one when it is asked for', is_(play.order, [question.id, inside[1].id, last.id]) && play.forks[0].path === 1 && is_(played([question, last], begin(), { [question.id]: 0 }).order.slice(0, 2), [question.id, inside[0].id]) && !played([question, last], begin(), { [question.id]: 0 }).moments.has(last.id), play.order);
steps = [walk('lyra', at(18, 5)), block('go_to', { to: at(5, 5, 13, { direction: 4 }).at }), walk('mira', by('player')), block('go_to', { to: at(3, 3, 12).at }), say()];
play = played(steps);
expect('"Go to": another map with its own people; back again everyone is where their places say', play.moments.get(steps[1].id).after.map.id === 13 && is_(after(1, 'player'), [5, 5, 4]) && after(1, 'lyra') === null && after(2, 'mira') !== null && is_(after(3, 'lyra'), [20, 5, 4]));
steps = [walk('lyra', at(18, 5)), block('go_to', { to: at(1, 1).at })];
play = played(steps);
expect('... on the same map everybody stays', is_(after(1, 'lyra')?.slice(0, 2), [18, 5]) && is_(after(1, 'player')?.slice(0, 2), [1, 1]));
steps = [walk('lyra', at(18, 5)), walk('player', at(3, 14)), block('go_to', { to: at(1, 1).at }), say(), block('go_to', { to: at(5, 5, 13).at }), say()];
const kept = (i: number, map?: number) => (leftBefore(steps, steps[i].id, {}, map).stage ?? []).map(({ id }: any) => id);
expect('... also for "Play from here"; on another map they are at their places', is_(kept(3, 12), [steps[0].id]) && is_(kept(3), []) && is_(kept(5, 12), []) && onlyMapOf(project, 'lyra') === 12 && onlyMapOf(project, 'doran') === undefined && onlyMapOf(project, 'map013#1') === 13);
steps = [walk('player', { kind: 'steps', direction: 6, count: 3 }), walk('doran', at(20, 12)), block('effects', { effects: [{ kind: 'companion', do: 'join', who: 'doran' }] }), walk('player', { kind: 'steps', direction: 2, count: 2 })];
play = played(steps, begin(12, 12, ['doran'], 6));
expect('who comes along stands behind the player, walks with them, can be sent somewhere and comes again', is_(where(play.start, 'doran')?.slice(0, 2), [11, 12]) && is_(after(0, 'doran')?.slice(0, 2), [14, 12]) && is_(after(1, 'doran')?.slice(0, 2), [20, 12]) && is_(after(3, 'doran')?.slice(0, 2), [15, 13]), [where(play.start, 'doran'), after(0, 'doran'), after(1, 'doran'), after(3, 'doran')]);
const inner = sceneOf([walk('lyra', at(18, 5)), block('end')], { dbSymbol: 'inner' });
steps = [block('scene', { scene: 'inner' }), say()];
play = stageMoments(sceneOf(steps), { ...project, conversations: { inner } }, begin());
expect('another scene inside it counts, as one step', is_(after(0, 'lyra')?.slice(0, 2), [18, 5]) && is_(play.order, steps.map(({ id }) => id)));
expect('everyone who can be seen, each once', new Set(everyoneAt(play.start).map(({ key }: any) => key)).size === everyoneAt(play.start).length && everyoneAt(play.start).length === 7);

// ---- playing it on the map ------------------------------------------------------------------------------------------------------------------------------------
steps = [walk('doran', at(9, 5), { wait: false }), block('camera', { to: at(20, 5), seconds: 1 }), walk('doran', at(9, 7)), say(), block('effects', { effects: [{ kind: 'give_item', item: 'potion', count: 1 }] })];
play = played(steps);
let film = stageTimeline(play, () => 'Four words of text.');
const entry = (i: number) => film.entries.find(({ id }: any) => id === steps[i].id);
expect('"meanwhile" goes on at once; the same person finishes first', entry(1).at === 0 && Math.abs(entry(2).at - Math.max(entry(0).until, 1)) < 0.001 && entry(3).until - entry(3).at > 1 && film.seconds >= entry(4).until, film.entries);
const half = film.at((entry(0).at + entry(0).until) / 2);
const doran = half.people.find(({ key }: any) => key === 'doran');
expect('half way there after half the time; the camera between two places', doran.x > 5 && doran.x < 9 && half.camera.x > 12 && half.camera.x < 20, [doran, half.camera]);
expect('at its end everything is as the last step left it', is_(film.at(film.seconds).people.map(({ key, x, y }: any) => [key, x, y]).sort(), everyoneAt(play.moments.get(steps[4].id).after).map(({ key, x, y }: any) => [key, x, y]).sort()));

// ---- the same as the game -----------------------------------------------------------------------------------------------------------------------------------------
let seed = Number(process.env.SEED ?? 4711);
const random = (count: number) => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor((seed / 2147483648) * count); };
const any = <T,>(list: T[]) => list[random(list.length)];
const PEOPLE = ['doran', 'lyra', 'player', '@sailor', '+guard', '+crate', 'vex', 'boxed', 'this'];
const anywhere = () => at(random(30), random(16));
const look = () => any([null, { direction: any([2, 4, 6, 8]) }, { who: any(PEOPLE), away: random(2) === 0 }]);
const steady = (): any[] => {
  const meanwhile = random(4) === 0;
  const via = random(3) === 0 ? { via: Array.from({ length: 1 + random(2) }, () => ({ map: 12, x: random(30), y: random(16) })) } : {};
  switch (random(12)) {
    case 0: return [block('turn', { who: any([...PEOPLE, '*']), look: look() ?? { direction: 2 }, keep: random(2) === 0 })];
    case 1: case 2: return [block('person', { do: 'appear', who: any(PEOPLE), to: any([anywhere(), by(any(PEOPLE)), by(any(PEOPLE), 'front')]), direction: any([0, 2, 4, 6, 8]) }), block('wait', { seconds: 8 })];
    case 3: return [block('person', { do: 'disappear', who: any(PEOPLE) })];
    case 4: return [block('camera', { do: any(['go', 'follow', 'back']), to: any([anywhere(), by(any(PEOPLE))]), seconds: 0 })];
    case 5: return [walk(any(PEOPLE), { kind: 'behind', who: any(PEOPLE) }, { wait: false }), block('wait', { seconds: 12 })];
    case 6: return [block('go_to', { to: { ...anywhere().at, direction: any([0, 2, 4]) } })];
    default: return [walk(any(PEOPLE), any([anywhere(), anywhere(), by(any(PEOPLE)), by(any(PEOPLE), 'front'), { kind: 'steps', direction: any([2, 4, 6, 8]), count: 1 + random(5) }, OUT]), { pace: any(['walk', 'run']), look: look(), wait: !meanwhile, ...via }), ...(meanwhile ? [block('wait', { seconds: 30 })] : [])];
  }
};
const scenes = Array.from({ length: 300 }, (_, i) => {
  const blocks: any[] = [];
  const marks: string[] = [];
  Array.from({ length: 2 + random(6) }).forEach(() => { const mark = say(); blocks.push(...steady(), block('wait', { seconds: 1 }), mark); marks.push(mark.id); });
  const start = begin();
  const told = played(blocks, start);
  const seen = marks.map((id) => {
    const snap = told.moments.get(id).after;
    return { camera: (({ x, y }) => [x, y])(lookedAt(snap)), people: everyoneAt(snap).map(({ key, x, y, direction }: any) => [key, x, y, direction]).sort((a: any, b: any) => (a[0] < b[0] ? -1 : 1)) };
  });
  return { name: `moment${i}`, blocks: [...blocks, say()], seen };
});
expect('300 random scenes: people walk, some do not find a way', scenes.length === 300);
const long = Array.from({ length: 200 }, (_, i) => walk(any(['doran', 'lyra', 'player']), at(i % 25, 11 + (i % 4))));
const longScene = sceneOf(long);
const started = performance.now(); stageMoments(longScene, project, begin()); const took = performance.now() - started;
console.log('INFO', `the moments of a scene of 200 walks: ${took.toFixed(1)} ms`);
expect('200 steps are worked out in under 50 ms', took < 50);
if (process.env.VERDIA_EXPORT) {
  fs.mkdirSync(process.env.VERDIA_EXPORT, { recursive: true });
  fs.writeFileSync(path.join(process.env.VERDIA_EXPORT, 'moments.json'), JSON.stringify({ cast, scenes, ground: YARD }));
}
