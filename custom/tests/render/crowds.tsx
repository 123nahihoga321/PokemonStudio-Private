// Crowds (Habitat H3.4), without a browser: how many and when, who is in it, where they can be, what is told as a problem, who uses what, scenes with one of them. Then
// random maps with crowds go to <export>/crowds.json: custom/tests/world/crowds_studio.rb asks the game's own code for the same tiles and numbers.
import fs from 'fs';
import './i18n_stub';
import { JSDOM } from 'jsdom';
(global as any).window = new JSDOM('').window; (window as any).api = { platform: 'linux' }; (global as any).document = window.document;
/* eslint-disable @typescript-eslint/no-explicit-any, @typescript-eslint/no-require-imports */
const { CHARACTER_VALIDATOR } = require('../../../src/models/entities/character');
const { CHARACTER_TYPE_VALIDATOR } = require('../../../src/models/entities/characterType');
const { STATE_GROUP_VALIDATOR } = require('../../../src/models/entities/worldState');
const { EVENT_PLACEMENTS_VALIDATOR } = require('../../../src/models/entities/eventPlacements');
const { NEW_CLOCK, hoursOf } = require('../../../src/models/entities/clock');
const { withNumber, newCrowd, splitCrowdKey, isCrowdKey } = require('../../../src/models/entities/crowd');
const { buildMemoryNames, buildLists } = require('../../../src/views/components/worldLogic/worldLogicData');
const { answerIn, collectFacts } = require('../../../src/utils/lines/situation');
const { mapProblems } = require('../../../src/utils/map/mapProblems');
const { mapThings, presenceConditions } = require('../../../src/utils/map/mapThings');
const { buildQuestUsage } = require('../../../src/utils/quests/questUsage');
const { peopleOf, isAround, onlyMapOf } = require('../../../src/utils/dialogue/scenePlay');
const { peopleOn, homeOf, stageStart } = require('../../../src/utils/dialogue/stageStart');
const C = require('../../../src/utils/map/crowds');

let failed = 0;
const expect = (label: string, ok: unknown, got?: unknown) => { if (!ok) failed++; console.log(ok ? 'PASS' : 'FAIL', label, ok || got === undefined ? '' : JSON.stringify(got)); };
let seed = 20270104;
const random = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const roll = (n: number) => Math.floor(random() * n);
const pick = <T,>(list: readonly T[]): T => list[roll(list.length)];
const map = (id: number, rows: string[]) => ({
  klass: 'Map', id, dbSymbol: `map0${id}`, tiledFilename: 'x',
  tileMetadata: { width: rows[0].length, height: rows.length, tilesets: [], tileByTileId: [[{ globalId: 1 }, { passage: 0 }], [{ globalId: 2 }, { passage: 15 }]], layerData: rows.flatMap((row) => [...row].map((c) => [c === '#' ? 1 : 0])) },
});
const file = (id: number, more: object) => EVENT_PLACEMENTS_VALIDATOR.parse({ klass: 'EventPlacements', id, dbSymbol: `map0${id}`, mapId: id, csvFileId: 740000 + id, nextUid: 90, placements: [], ...more });
const type = (id: number, dbSymbol: string, more = {}) => CHARACTER_TYPE_VALIDATOR.parse({ klass: 'CharacterType', id, dbSymbol, csvFileId: 720000 + id, sprites: [`${dbSymbol}_a`, `${dbSymbol}_b`], lines: [{ key: 1, kind: 'talk', text: 2 }], ...more });
const types = { sailor: type(1, 'sailor'), shopper: type(2, 'shopper'), kid: type(3, 'kid', { lines: [] }), ghost: type(4, 'ghost', { sprites: [] }) };
const worldStates = { day: STATE_GROUP_VALIDATOR.parse({ klass: 'StateGroup', id: 1, dbSymbol: 'day', path: '', description: '', entries: [{ uid: 1, key: 'alarm', type: 'flag', scope: 'global', switchId: 101, default: false }, { uid: 2, key: 'fair', type: 'flag', scope: 'global', switchId: 102, default: false }] }) };
const project = (more: object): any => ({ characters: {}, characterTypes: types, eventPlacements: {}, maps: {}, mapLinks: {}, worldStates, quests: {}, items: {}, pokemon: {}, events: {}, conversations: {}, trainers: {}, shops: {}, ...more });
const dataOf = (projectData: any) => ({ ...buildLists(projectData), ...buildMemoryNames(projectData, {}, 'en'), hours: hoursOf(NEW_CLOCK) });
const time = (range: string) => ({ kind: 'time', range });
const flag = (uid: number) => ({ kind: 'state', uid, op: 'is', value: true });
const area = (key: string, rect: number[], crowd?: object) => ({ key, name: key === 'a1' ? 'market' : key, rects: [{ x: rect[0], y: rect[1], w: rect[2], h: rect[3] }], ...(crowd && { crowd }) });

// ---- a market ------------------------------------------------------------------------------------------------------------------------------------------
const MARKET = ['##############################', '##############################', ...Array(18).fill(`#${'.'.repeat(28)}#`), '##############################'];
MARKET[8] = `#....#####${'.'.repeat(19)}#`; MARKET[9] = `#....#...#${'.'.repeat(19)}#`; MARKET[10] = MARKET[8];
const mix = [{ type: '@sailor', share: 3 }, { type: '@shopper', share: 2 }, { type: '@kid', share: 1 }];
const crowd = { people: mix, numbers: [{ count: 0, when: flag(1) }, { count: 12, when: time('07:00-19:00') }, { count: 4, when: time('19:00-22:00') }, { count: 0, when: null }] };
const market = (crowdNow: object | undefined = crowd, more = {}) => project({
  maps: { map012: map(12, MARKET) },
  eventPlacements: { map012: file(12, { areas: [area('a1', [1, 2, 28, 18], crowdNow)], placements: [{ uid: 1, x: 5, y: 1, direction: 2, behaviours: [{ kind: 'door', to: { map: 12, x: 9, y: 9, direction: 2, door: 0, spot: '' } }] }, { uid: 2, who: '@kid', x: 20, y: 12, direction: 4 }], ...more }) },
  characters: { coral: CHARACTER_VALIDATOR.parse({ klass: 'Character', id: 1, dbSymbol: 'coral', csvFileId: 700001, sprite: 'coral', lines: [{ key: 1, kind: 'talk', text: 2 }], places: [{ key: 'p1', map: 12, x: 15, y: 6, direction: 2 }] }) },
});
const town = market();
const names = dataOf(town);
const day = (changes = {}) => C.crowdDay(town.eventPlacements.map012.areas[0].crowd, { projectData: town, data: names, changes }).map(({ from, to, count }: any) => `${from / 60}-${to / 60}:${count}`).join(' ');
expect('how many from midnight to midnight', day() === '0-7:0 7-19:12 19-22:4 22-24:0', day());
expect('... and what the story changes about it', day({ 's:1': true }) === '0-24:0' || day({ 'state:1': true }) === '0-24:0' || (() => { const id = collectFacts([flag(1)], names, {})[0].id; return day({ [id]: true }) === '0-24:0'; })());
const things = mapThings(town, town.maps.map012, names, (symbol: string) => symbol);
expect('"As if" asks what the crowd depends on', collectFacts(presenceConditions(town, things), names, {}).map(({ label }: any) => label).length === 2);
const [here] = C.crowdsOf(town, town.maps.map012);
const tiles = here.people.map(({ x, y }: any) => `${x},${y}`);
expect('an example of 12: 6 sailors, 4 shoppers, 2 kids', here.people.length === 12 && ['@sailor', '@shopper', '@kid'].map((one) => here.people.filter((p: any) => p.type === one).length).join() === '6,4,2');
expect('... the first four are the same mix', new Set(here.people.slice(0, 4).map((p: any) => p.type)).size >= 2 && here.people.slice(0, 4).filter((p: any) => p.type === '@sailor').length === 2);
expect('... each kind in its own pictures, in turn', new Set(here.people.map((p: any) => p.sprite)).size === 6);
expect('... and always the same example, one on a tile', JSON.stringify(C.crowdsOf(town, town.maps.map012)[0].people) === JSON.stringify(here.people) && new Set(tiles).size === 12);
const room = new Set(C.crowdTiles(town, town.maps.map012, town.eventPlacements.map012.areas[0]).map(({ x, y }: any) => `${x},${y}`));
expect('nobody in the closed yard, in front of the door, on somebody or right in front of them', room.size > 400 && !['7,9', '8,9', '5,2', '20,12', '19,12', '15,6', '15,7', '6,8'].some((tile) => room.has(tile)) && room.has('21,12') && tiles.every((tile: string) => room.has(tile)));
const example = (does: string) => C.crowdExample(town, { ...here.crowd, does, numbers: [{ count: 30, when: null }] }, C.crowdTiles(town, town.maps.map012, town.eventPlacements.map012.areas[0]));
const pairs = example('stand').filter((one: any, _: number, all: any[]) => all.some((other) => Math.abs(one.x - other.x) + Math.abs(one.y - other.y) === 1)).length;
expect('who stands about is often beside another', pairs >= 12, pairs);

// ---- problems --------------------------------------------------------------------------------------------------------------------------------------------
const problems = (all: any) => { const n = dataOf(all); const m = all.maps.map012; return mapProblems(mapThings(all, m, n, (symbol: string) => symbol), { projectData: all, map: m, size: { width: 30, height: 21 }, data: n, text: () => '' }).filter(({ id }: any) => id.startsWith('a:')).map(({ level, text }: any) => `${level}: ${text}`); };
const only = (more: object) => ({ people: [{ type: '@sailor', share: 1 }], numbers: [{ count: 8, when: null }], ...more });
expect('nothing to fix: a kind without words is only a note', problems(town).join() === 'info: @kid has nothing to say yet.' || (problems(town).length === 1 && /^info: .*nothing to say/.test(problems(town)[0])), problems(town));
expect('nobody in it, a kind that is gone, one without a picture', /nobody in it/.test(problems(market(only({ people: [] })))[0]) && /was deleted/.test(problems(market(only({ people: [{ type: '@pirate' }, { type: '@sailor' }] })))[0]) && /no picture/.test(problems(market(only({ people: [{ type: '@ghost' }] })))[0]));
expect('a number that hides those below it; one that can never count; always 0', problems(market(only({ numbers: [{ count: 3, when: { all: [] } }, { count: 8, when: null }] }))).some((text: string) => /never count/.test(text)) && problems(market(only({ numbers: [{ count: 3, when: { any: [] } }, { count: 8, when: null }] }))).some((text: string) => /can never be true, so it never counts/.test(text)) && problems(market(only({ numbers: [{ count: 0 }] }))).some((text: string) => /^info.*always 0/.test(text)));
const small = (count: number, rect: number[]) => { const all = market(only({ numbers: [{ count }] })); all.eventPlacements.map012.areas[0].rects = [{ x: rect[0], y: rect[1], w: rect[2], h: rect[3] }]; return problems(all); };
expect('no room, too little, tight', /No room/.test(small(5, [6, 9, 1, 1])[0]) && /Room for only 9 of 20/.test(small(20, [22, 14, 3, 3])[0]) && /^info: 6 people on 9 tiles/.test(small(6, [22, 14, 3, 3])[0]), [small(5, [6, 9, 1, 1]), small(20, [22, 14, 3, 3]), small(6, [22, 14, 3, 3])]);
expect('too many for a small PC: on the map (100), in one picture (30)', small(99, [1, 2, 28, 18]).some((text: string) => /Up to 101 people on this map/.test(text)) && small(60, [1, 2, 28, 18]).some((text: string) => /people of crowds in one picture/.test(text)) && !small(20, [1, 2, 28, 18]).some((text: string) => /small PC/.test(text)));
expect('an area without a crowd is saved as before', !('crowd' in file(12, { areas: [area('a1', [1, 2, 3, 3])] }).areas[0]) && !problems(market(undefined, { areas: [area('a1', [1, 2, 3, 3])] })).length);
expect('another number comes before "otherwise"', withNumber(newCrowd('@sailor', 9), 3, time('20:00-22:00')).numbers.map(({ count, when }: any) => `${count}${when ? ' when' : ''}`).join() === '3 when,9');

// ---- used by, scenes ------------------------------------------------------------------------------------------------------------------------------------------
const usage = buildQuestUsage(town);
expect('"Used by" of a flag knows the crowd', usage.byUid.get(1)?.some((use: any) => use.source === 'map' && use.name === 'map012' && use.zone === 'a1'), usage.byUid.get(1));
const sailors = peopleOf(town, names, '@sailor');
expect('"Play this scene" for a kind that is only in a crowd', sailors.length === 1 && sailors[0].who === 'map012.a1#@sailor' && /crowd in “market”/.test(sailors[0].label) && isCrowdKey(sailors[0].who) && splitCrowdKey(sailors[0].who).join() === 'map012,a1,@sailor' && onlyMapOf(town, sailors[0].who) === 12, sailors);
expect('... somebody placed comes first', peopleOf(town, names, '@kid').map(({ who }: any) => who).join() === 'map012#2,map012.a1#@kid');
expect('... is anybody there at that moment?', isAround(town, names, 'map012.a1#@sailor', undefined, { time: '12:00' }) === true && isAround(town, names, 'map012.a1#@sailor', undefined, { time: '23:30' }) === false);
const moment = (now: string) => ({ projectData: town, data: names, eventName: (s: string) => s, situation: () => ({ time: now }) });
const stage = peopleOn(moment('12:00'), town.maps.map012);
const sailor = stage.find(({ key }: any) => key === 'map012.a1#@sailor');
expect('on the stage they are there as an example, in nobody\'s way', stage.filter(({ key }: any) => key.startsWith('map012.a1#')).length === 12 && sailor && !sailor.solid && sailor.type === '@sailor' && peopleOn(moment('23:30'), town.maps.map012).every(({ key }: any) => !key.startsWith('map012.a1#')));
const start = stageStart(moment('12:00'), { nextTo: 'map012.a1#@sailor' }, 'map012.a1#@sailor', []);
expect('... and the player starts beside one of them', start && Math.abs(start.player.x - sailor.x) + Math.abs(start.player.y - sailor.y) === 1 && homeOf(moment('12:00'), 'map012.a1#@sailor').x === sailor.x && start.self === 'map012.a1#@sailor', start?.player);

// ---- speed -------------------------------------------------------------------------------------------------------------------------------------------------------
const wide = project({ maps: { map012: map(12, Array.from({ length: 200 }, (_, y) => Array.from({ length: 200 }, (_, x) => ((x % 9) > 5 && (y % 9) > 5 ? '#' : '.')).join(''))) }, eventPlacements: { map012: file(12, { areas: [area('a1', [0, 0, 100, 100], only({ numbers: [{ count: 100 }] }))] }) } });
C.crowdsOf(wide, wide.maps.map012);
const before = performance.now();
for (let i = 0; i < 5; i++) C.crowdsOf(wide, wide.maps.map012);
const took = (performance.now() - before) / 5;
expect(`a crowd of 100 on 100 x 100 tiles is worked out in ${took.toFixed(0)} ms after an edit`, took < 60);

// ---- for the game -------------------------------------------------------------------------------------------------------------------------------------------------
const worlds = Array.from({ length: 40 }, (_, number) => {
  const [width, height] = [14 + roll(20), 12 + roll(14)];
  const rows = Array.from({ length: height }, (_, y) => Array.from({ length: width }, (_, x) => (!x || !y || x === width - 1 || y === height - 1 || random() < 0.24 ? '#' : '.')).join(''));
  const spot = () => ({ x: roll(width), y: roll(height), direction: pick([2, 4, 6, 8]) });
  const placements = Array.from({ length: 1 + roll(6) }, (_, i) => ({ uid: i + 1, ...spot(), ...(random() < 0.4 ? { behaviours: [{ kind: 'door', to: { map: 12, x: 1, y: 1, direction: 2, door: 0, spot: '' } }] } : { who: '@sailor' }) }));
  const numbers = () => [...Array.from({ length: roll(4) }, () => ({ count: roll(12), when: pick([time(`${10 + roll(8)}:00-${19 + roll(4)}:30`), time(`22:00-0${1 + roll(8)}:15`), flag(1), flag(2), { all: [flag(1), time('08:00-16:00')] }, { any: [{ not: flag(2) }, { kind: 'period', periods: [pick(['morning', 'day', 'evening', 'night'])] }] }]) })), { count: 1 + roll(12), when: null }];
  const areas = Array.from({ length: 1 + roll(3) }, (_, i) => { const x = roll(width - 4), y = roll(height - 4); return { ...area(`a${i + 1}`, [x, y, 3 + roll(width - x - 3), 3 + roll(height - y - 3)], { people: mix.slice(0, 1 + roll(3)).map((one) => ({ ...one, share: 1 + roll(5) })), numbers: numbers(), does: pick(['stroll', 'stand', 'both']) }), name: `area ${i}` }; });
  const spots = [{ key: 's9', name: 'spot', ...spot() }];
  const characters = { coral: CHARACTER_VALIDATOR.parse({ klass: 'Character', id: 1, dbSymbol: 'coral', csvFileId: 700001, places: [{ key: 'p1', map: 12, ...spot() }, { key: 'p2', map: 12, ...spot(), spot: 's9' }] }) };
  const all = project({ maps: { map012: map(12, rows) }, characters, eventPlacements: { map012: file(12, { placements, areas, spots }) } });
  const n = dataOf(all);
  const asked = Array.from({ length: 12 }, () => ({ hour: roll(24), alarm: random() < 0.5, fair: random() < 0.5 }));
  return {
    number, rows, files: { characters, characterTypes: types, worldStates, eventPlacements: all.eventPlacements }, asked,
    crowds: all.eventPlacements.map012.areas.map((one: any) => {
      const facts = collectFacts(C.crowdConditions(one), n, {});
      const ids = Object.fromEntries([1, 2].map((uid) => [uid, collectFacts([flag(uid)], n, {})[0].id]));
      return { key: one.key, tiles: C.crowdTiles(all, all.maps.map012, one).map(({ x, y }: any) => [x, y]), numbers: asked.map(({ hour, alarm, fair }) => C.crowdNumber(one.crowd, answerIn({ time: `${String(hour).padStart(2, '0')}:20`, [ids[1]]: alarm, [ids[2]]: fair }, facts, n))) };
    }),
  };
});
if (process.env.VERDIA_EXPORT) fs.writeFileSync(`${process.env.VERDIA_EXPORT}/crowds.json`, JSON.stringify({ clock: NEW_CLOCK, worlds }));
console.log(failed ? `${failed} FAILED` : 'ALL PASS');
process.exit(failed ? 1 : 0);
