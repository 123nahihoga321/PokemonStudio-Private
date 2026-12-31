// Ways from map to map, and "… is at …" (Habitat H3.3), without a browser: what the card says, problems, questions. Then random worlds of six maps with doors,
// borders and people whose places ask about each other go to <export>/worlds.json: custom/tests/world/ways_studio.rb asks the game's own code the same.
import fs from 'fs';
import './i18n_stub';
import { JSDOM } from 'jsdom';
(global as any).window = new JSDOM('').window; (window as any).api = { platform: 'linux' }; (global as any).document = window.document;
/* eslint-disable @typescript-eslint/no-explicit-any, @typescript-eslint/no-require-imports */
const { CHARACTER_VALIDATOR } = require('../../../src/models/entities/character');
const { STATE_GROUP_VALIDATOR } = require('../../../src/models/entities/worldState');
const { EVENT_PLACEMENTS_VALIDATOR } = require('../../../src/models/entities/eventPlacements');
const { CONDITION_VALIDATOR, newConditionLeaf } = require('../../../src/models/entities/worldLogic');
const { NEW_CLOCK, hoursOf } = require('../../../src/models/entities/clock');
const { buildMemoryNames, buildLists } = require('../../../src/views/components/worldLogic/worldLogicData');
const { conditionProblems } = require('../../../src/views/components/worldLogic/ConditionEditor');
const { describeCondition } = require('../../../src/views/components/world/event/commands/world/worldCommandSummary');
const { answerIn, collectFacts, factId, whyFalse } = require('../../../src/utils/lines/situation');
const { leafOf, canBeSet } = require('../../../src/utils/checkpoints/checkpointFacts');
const { situationProblem, asksBack } = require('../../../src/utils/memory/situations');
const { memoryReferenceProblems } = require('../../../src/utils/lines/lineProblems');
const { mapProblems, zoneUsage } = require('../../../src/utils/map/mapProblems');
const { mapThings } = require('../../../src/utils/map/mapThings');
const { wayBetween, waysHere, wayWords } = require('../../../src/utils/map/ways');
const S = require('../../../src/utils/map/dayStrip');

let failed = 0;
const expect = (label: string, ok: unknown, got?: unknown) => { if (!ok) failed++; console.log(ok ? 'PASS' : 'FAIL', label, ok || got === undefined ? '' : JSON.stringify(got)); };
let seed = 20261231;
const random = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const roll = (n: number) => Math.floor(random() * n);
const pick = <T,>(list: readonly T[]): T => list[roll(list.length)];

const map = (id: number, rows: string[]) => ({
  klass: 'Map', id, dbSymbol: `map0${id}`, tiledFilename: 'x',
  tileMetadata: { width: rows[0].length, height: rows.length, tilesets: [], tileByTileId: [[{ globalId: 1 }, { passage: 0 }], [{ globalId: 2 }, { passage: 15 }]], layerData: rows.flatMap((row) => [...row].map((c) => [c === '#' ? 1 : 0])) },
});
const door = (uid: number, x: number, y: number, direction: number, to: object, more = {}) => ({ uid, x, y, direction, behaviours: [{ kind: 'door', to: { map: 0, x: 1, y: 1, direction: 0, door: 0, spot: '', ...to } }], ...more });
const file = (id: number, placements: object[], more = {}) => EVENT_PLACEMENTS_VALIDATOR.parse({ klass: 'EventPlacements', id, dbSymbol: `map0${id}`, mapId: id, csvFileId: 740000 + id, nextUid: 90, placements, ...more });
const link = (mapId: number, links: object) => ({ klass: 'MapLink', id: mapId, dbSymbol: `maplink_${mapId}`, mapId, northMaps: [], eastMaps: [], southMaps: [], westMaps: [], ...links });
const person = (id: number, dbSymbol: string, places: object[], more = {}) => CHARACTER_VALIDATOR.parse({ klass: 'Character', id, dbSymbol, csvFileId: 700000 + id, places: places.map((place, i) => ({ key: `p${i + 1}`, map: 12, x: 2 + i, y: 3, ...place })), ...more });
const worldStates = { day: STATE_GROUP_VALIDATOR.parse({ klass: 'StateGroup', id: 1, dbSymbol: 'day', path: '', description: '', entries: [
  { uid: 1, key: 'alarm', type: 'flag', scope: 'global', switchId: 101, default: false },
  { uid: 2, key: 'tomas_in', type: 'situation', scope: 'global', default: false, when: { all: [{ kind: 'whereabouts', who: 'tomas', at: 'map', map: 13 }] }, then: [] },
] }) };
const project = (more: object): any => ({ characters: {}, characterTypes: {}, eventPlacements: {}, maps: {}, mapLinks: {}, worldStates, quests: {}, items: {}, pokemon: {}, events: {}, conversations: {}, trainers: {}, shops: {}, ...more });
const dataOf = (projectData: any, clock = NEW_CLOCK) => ({ ...buildLists(projectData), ...buildMemoryNames(projectData, {}, 'en'), hours: hoursOf(clock) });
const time = (range: string) => ({ kind: 'time', range });
const where = (who: string | undefined, at: string, more = {}) => CONDITION_VALIDATOR.parse({ kind: 'whereabouts', at, ...(who && { who }), ...more });

// ---- a town, an inn, a map with two rooms, an island -------------------------------------------------------------------------------------------------------------------
const TOWN = ['################', '################', ...Array(8).fill('#..............#'), '################'];
const INN = ['##########', ...Array(5).fill('#........#'), '####.#####'];
const ROOMS = ['################', ...Array(4).fill('#.....####.....#'), '###.########.###'];
const ISLE = ['######', '#....#', '#....#', '######'];
const town = project({
  maps: { map012: map(12, TOWN), map013: map(13, INN), map014: map(14, ROOMS), map015: map(15, ISLE) },
  eventPlacements: {
    map012: file(12, [door(1, 3, 1, 2, { map: 14, door: 1 }), door(2, 8, 1, 2, { map: 14, door: 2 }), door(3, 12, 1, 2, { map: 13, door: 1 })], { spots: [{ key: 's1', name: 'pier', x: 2, y: 9, direction: 2 }], areas: [{ key: 'a1', name: 'square', rects: [{ x: 6, y: 4, w: 4, h: 4 }] }] }),
    map013: file(13, [door(1, 4, 6, 8, { map: 12, door: 3 })]),
    map014: file(14, [door(1, 3, 5, 8, { map: 12, door: 1 }), door(2, 12, 5, 8, { map: 12, door: 2 })]),
    map015: file(15, []),
  },
  characters: {
    tomas: person(1, 'tomas', [{ map: 13, x: 2, y: 2, when: time('19:00-07:00') }, { x: 7, y: 5 }]),
    lyra: person(2, 'lyra', [{ map: 14, x: 13, y: 2, when: time('12:00-14:00') }, { map: 15, x: 2, y: 1, when: { kind: 'state', uid: 1, op: 'is', value: true } }, { map: 14, x: 2, y: 2 }]),
    mira: person(3, 'mira', [{ x: 9, y: 9, when: { kind: 'whereabouts', who: 'tomas', at: 'place', place: 'map012.a1' } }]),
    ferry: person(4, 'ferry', [{ map: 15, x: 2, y: 2, when: time('08:00-12:00') }, { x: 2, y: 8, by: 's1' }]),
    chicken: person(5, 'chicken', [{ x: 5, y: 9, when: { kind: 'whereabouts', who: 'egg', at: 'map', map: 12 } }]),
    egg: person(6, 'egg', [{ x: 6, y: 9, when: { any: [{ kind: 'whereabouts', who: 'chicken', at: 'nowhere' }, { kind: 'situation', uid: 2 }] } }]),
  },
});
const data = dataOf(town);
const { tomas, lyra, ferry } = town.characters;
expect('into the inn: one door', wayWords(wayBetween(town, { map: 12, x: 7, y: 5 }, { map: 13, x: 2, y: 2 }), data) === 'door');
const across = wayBetween(town, { map: 14, x: 2, y: 2 }, { map: 14, x: 13, y: 2 });
expect('from one room of a map to the other: over the town, through the doors of those rooms', wayWords(across, data) === 'door › map012 › door' && across[1].from.x === 3 && across[1].to.x === 8, across);
expect('what the card of a place says: one way for each map they come from', waysHere(town, tomas.places, tomas.places[0]).map(({ from, legs }: any) => `${from.key} ${wayWords(legs, data)}`).join() === 'p2 door' && waysHere(town, lyra.places, lyra.places[1]).map(({ legs }: any) => legs).join() === '');
const problems = (id: number, all = town) => { const names = dataOf(all); const here = Object.values(all.maps).find((one: any) => one.id === id) as any; return mapProblems(mapThings(all, here, names, (symbol: string) => symbol), { projectData: all, map: here, size: { width: 16, height: 11 }, data: names, text: () => '' }).map(({ id: thing, text, level }: any) => `${level} ${thing}: ${text}`); };
expect('no way is told, as a note, on the place it leads to', problems(15).filter((text: string) => /No door/.test(text)).length === 2 && problems(15).every((text: string) => !/No door/.test(text) || text.startsWith('info')) && !problems(13).some((text: string) => /No door/.test(text)), problems(15));
expect('"goes and comes by" a spot: nothing is missing there; a spot that is gone is told', !problems(12).some((text: string) => /c:ferry:p2.*No door/.test(text)) && problems(12, project({ ...town, characters: { ferry: { ...ferry, places: ferry.places.map((place: any) => ({ ...place, ...(place.by && { by: 'gone' }) })) } } })).some((text: string) => /c:ferry:p2.*spot by which/.test(text)));
expect('the spot knows who uses it', zoneUsage(town, data, town.maps.map012, 's1').some((text: string) => /ferry goes and comes by it/.test(text)) && zoneUsage(town, data, town.maps.map012, 'a1').some((text: string) => /mira asks about it/.test(text)));
expect('files without it are saved as before', !('by' in tomas.places[0]) && ferry.places[1].by === 's1');

// ---- "… is at …" ----------------------------------------------------------------------------------------------------------------------------------------------------------
const holdsAt = (condition: any, now: string, more = {}, names = data) => answerIn({ time: now, ...more }, collectFacts([condition], names, {}), names)(condition);
const square = where('tomas', 'place', { place: 'map012.a1' });
expect('Tomas is in the square by day, in the inn at night', holdsAt(square, '12:00') && !holdsAt(square, '20:00') && holdsAt(where('tomas', 'map', { map: 13 }), '20:00') && !holdsAt(where('tomas', 'nowhere'), '20:00'));
expect('all "As if" has to ask is what his places ask', collectFacts([square], data, {}).map(({ id }: any) => id).join() === 'time');
expect('"on the way", and "this person", are moments of their own', collectFacts([where('tomas', 'way'), where(undefined, 'map', { map: 13 })], data, {}).map(({ id }: any) => id).sort().join() === 'at:this:map:13,way:tomas' && holdsAt(where('tomas', 'way'), '12:00', { 'way:tomas': true }));
expect('... with an id that can be read again; a start of the game does not set them', ['way:tomas', 'way:this', 'at:this:map:13', 'at:this:place:map012.a1', 'at:this:nowhere:'].every((id) => factId(leafOf(id)) === id && !canBeSet(id)));
expect('somebody whose place asks it: her day follows his', S.dayOf(town.characters.mira, { projectData: town, data }).blocks.map(({ from, place }: any) => `${S.timeText(from)} ${place?.key ?? '-'}`).join() === '00:00 -,07:00 p1,19:00 -');
expect('inside a situation too', holdsAt({ kind: 'situation', uid: 2 }, '20:00') && !holdsAt({ kind: 'situation', uid: 2 }, '12:00'));
expect('two who ask about each other are told, on both; the others are not', !!asksBack('chicken', data) && !!asksBack('egg', data) && !asksBack('mira', data) && problems(12).filter((text: string) => /neither is anywhere/.test(text)).length === 2, problems(12));
expect('said in words', describeCondition(square, data) === 'tomas is at square (map012)' && describeCondition(where(undefined, 'way'), data) === 'this person is on the way' && describeCondition(where('tomas', 'map', { map: 13 }), data) === 'tomas is at map013' && describeCondition(where('ghost', 'nowhere'), data) === 'ghost is nowhere', describeCondition(square, data));
expect('why not', whyFalse(square, (condition: any) => holdsAt(condition, '20:00'), data)[0]?.startsWith('not true: tomas is at square'), whyFalse(square, (condition: any) => holdsAt(condition, '20:00'), data));
expect('what is missing is told', conditionProblems(newConditionLeaf('whereabouts')).length === 1 && conditionProblems(where('tomas', 'map')).length === 1 && !conditionProblems(where('tomas', 'way')).length && memoryReferenceProblems({ when: where('nobody', 'way') }, data).length === 1 && memoryReferenceProblems({ when: where('tomas', 'place', { place: 'map012.a9' }) }, data).length === 1 && !memoryReferenceProblems({ when: square }, data).length);
expect('a situation has to say who', !!situationProblem(where(undefined, 'way'), data) && !situationProblem(square, data));
const joins = project({ ...town, conversations: { trip: { blocks: [{ kind: 'effects', effects: [{ kind: 'companion', do: 'join', who: 'tomas' }] }] } } });
expect('somebody who can come along with the player: then he is at no place', collectFacts([square], dataOf(joins), {}).map(({ id }: any) => id).sort().join() === 'time,with:tomas' && !holdsAt(square, '12:00', { 'with:tomas': true }, dataOf(joins)));

// ---- random worlds for the game ----------------------------------------------------------------------------------------------------------------------------------------
const IDS = [12, 13, 14, 15, 16, 17];
const randomGround = (width: number, height: number) => Array.from({ length: height }, () => Array.from({ length: width }, () => (random() < 0.34 ? '#' : '.')).join(''));
const worlds = Array.from({ length: 40 }, (_, number) => {
  const grounds = Object.fromEntries(IDS.map((id) => [id, randomGround(8 + roll(14), 6 + roll(10))]));
  const tile = (id: number) => ({ x: roll(grounds[id][0].length), y: roll(grounds[id].length) });
  const files = Object.fromEntries(IDS.map((id) => {
    const doors = Array.from({ length: 1 + roll(4) }, (__, i) => {
      const to = pick(IDS);
      const at = tile(id);
      return door(i + 1, at.x, at.y, pick([2, 4, 6, 8]), { map: to, ...tile(to), ...(random() < 0.6 ? { door: 1 + roll(3) } : random() < 0.3 ? { spot: 's1' } : {}) });
    });
    return [`map0${id}`, file(id, doors, { spots: [{ key: 's1', name: 's1', ...tile(id), direction: 2 }], areas: [{ key: 'a1', name: 'a1', rects: [{ ...tile(id), w: 6, h: 5 }] }] })];
  }));
  const links: Record<string, object> = {};
  for (let i = 0; i < 2; i++) {
    const [one, other] = [IDS[i * 2], IDS[i * 2 + 1 + roll(2)]];
    const offset = roll(7) - 3;
    const [side, back] = pick([['northMaps', 'southMaps'], ['eastMaps', 'westMaps'], ['southMaps', 'northMaps'], ['westMaps', 'eastMaps']]);
    links[`l${one}`] ??= link(one, { [side]: [{ mapId: other, offset }] });
    links[`l${other}`] ??= link(other, { [back]: [{ mapId: one, offset: -offset }] });
  }
  const names = ['ann', 'ben', 'cat', 'dan', 'eva'];
  const ask = (): any => {
    const r = random();
    const zone = `map0${pick(IDS)}.${pick(['s1', 'a1'])}`;
    if (r < 0.35) return time(`${String(roll(24)).padStart(2, '0')}:00-${String(roll(24)).padStart(2, '0')}:30`);
    if (r < 0.45) return { kind: 'state', uid: 1, op: 'is', value: true };
    if (r < 0.75) return { kind: 'whereabouts', who: pick(names), ...pick([{ at: 'map', map: pick(IDS) }, { at: 'place', place: zone }, { at: 'nowhere' }]) };
    return r < 0.9 ? { not: ask() } : { [pick(['all', 'any'])]: [ask(), ask()] };
  };
  const characters = Object.fromEntries(names.map((name, i) => [name, person(i + 1, name, Array.from({ length: 1 + roll(3) }, () => { const id = pick(IDS); return { map: id, ...tile(id), ...(random() < 0.8 && { when: ask() }), ...(random() < 0.2 && { spot: 's1' }) }; }))]));
  const all = project({ maps: Object.fromEntries(IDS.map((id) => [`map0${id}`, map(id, grounds[id])])), mapLinks: links, eventPlacements: files, characters });
  const known = dataOf(all);
  const routes = Array.from({ length: 30 }, () => {
    const [a, b] = [pick(IDS), pick(IDS)];
    const [from, to] = [{ map: a, ...tile(a) }, { map: b, ...tile(b) }];
    return { from: [from.map, from.x, from.y], to: [to.map, to.x, to.y], legs: wayBetween(all, from, to)?.map((leg: any) => [leg.map, ...[leg.from, leg.to].map((point: any) => (point ? [point.kind, point.x, point.y] : null))]) ?? null };
  });
  // questions about people who are not in a circle: there the game's answer depends on who is asked first
  const free = names.filter((name) => !names.some((other) => asksBack(other, known) && (other === name || reaches(characters[name], other, characters))));
  const asked = free.flatMap((who) => Array.from({ length: 6 }, () => {
    const condition: any = { kind: 'whereabouts', who, ...pick([{ at: 'map', map: pick([...characters[who].places.map((place: any) => place.map), pick(IDS)]) }, { at: 'place', place: `map0${pick(characters[who].places.map((place: any) => place.map))}.${pick(['s1', 'a1'])}` }, { at: 'nowhere' }]) };
    const [hour, alarm] = [roll(24), random() < 0.5];
    return { condition, hour, alarm, holds: holdsAt(condition, `${String(hour).padStart(2, '0')}:15`, { 'state:1:this': alarm }, known) };
  }));
  return { number, grounds, routes, asked, files: { eventPlacements: files, characters, worldStates }, links: Object.values(links) };
});
function reaches(character: any, other: string, all: any, seen = new Set<string>()): boolean {
  const names = [...JSON.stringify(character.places).matchAll(/"who":"(\w+)"/g)].map(([, who]) => who).filter((who) => !seen.has(who));
  names.forEach((who) => seen.add(who));
  return names.some((who) => who === other || reaches(all[who], other, all, seen));
}
const found = worlds.flatMap(({ routes }) => routes);
const answers = worlds.flatMap(({ asked }) => asked);
expect(`${found.length} random ways over six maps, ${found.filter(({ legs }) => legs).length} of them possible, up to ${Math.max(...found.map(({ legs }) => legs?.length ?? 0))} maps long; ${answers.length} questions`, found.filter(({ legs }) => (legs?.length ?? 0) > 1).length > 200 && answers.length > 200 && answers.some(({ holds }) => holds) && answers.some(({ holds }) => !holds));
if (process.env.VERDIA_EXPORT) fs.writeFileSync(`${process.env.VERDIA_EXPORT}/worlds.json`, JSON.stringify(worlds));

// ---- speed -----------------------------------------------------------------------------------------------------------------------------------------------------------------
const many = project({ ...town, characters: Object.fromEntries(Array.from({ length: 80 }, (_, i) => [`c_${i}`, person(i + 10, `c_${i}`, [{ map: 13, x: 1 + (i % 8), y: 1 + (i % 5), when: time('19:00-07:00') }, { map: 14, x: 2, y: 1 + (i % 4), when: time('12:00-14:00') }, { x: 1 + (i % 14), y: 2 + (i % 8) }])])) });
const started = performance.now();
problems(12, many);
const spent = performance.now() - started;
console.log(`INFO problems of a map with 80 people who go to other maps: ${spent.toFixed(0)} ms`);
expect('... in under 250 ms', spent < 250);
if (failed) process.exitCode = 1;
