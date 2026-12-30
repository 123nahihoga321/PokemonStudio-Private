// Somebody's day (Habitat H3.2b): the strip against the places asked minute by minute, edges that are dragged, hours somewhere else, problems of a day.
// 120 made-up characters and their days are exported; custom/tests/world/day_studio.rb asks the game's own World::Places.active_place about them.
import fs from 'fs';
import './i18n_stub';
import { JSDOM } from 'jsdom';
(global as any).window = new JSDOM('').window; (window as any).api = { platform: 'linux' }; (global as any).document = window.document;
/* eslint-disable @typescript-eslint/no-explicit-any, @typescript-eslint/no-require-imports */
const { CHARACTER_VALIDATOR } = require('../../../src/models/entities/character');
const { STATE_GROUP_VALIDATOR } = require('../../../src/models/entities/worldState');
const { NEW_CLOCK, hoursOf } = require('../../../src/models/entities/clock');
const { buildMemoryNames, buildLists } = require('../../../src/views/components/worldLogic/worldLogicData');
const S = require('../../../src/utils/map/dayStrip');
const { activePlace } = require('../../../src/utils/map/mapThings');
const { mapProblems } = require('../../../src/utils/map/mapProblems');
const { mapThings } = require('../../../src/utils/map/mapThings');
const { answerIn, collectFacts } = require('../../../src/utils/lines/situation');
const { oneTime, situationOf } = require('../../../src/utils/checkpoints/checkpointFacts');

let failed = 0;
const expect = (label: string, ok: unknown, got?: unknown) => { if (!ok) failed++; console.log(ok ? 'PASS' : 'FAIL', label, ok || got === undefined ? '' : JSON.stringify(got)); };
// a steady row of numbers: the same people each time
let seed = 20261230;
const random = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const pick = <T,>(list: readonly T[]): T => list[Math.floor(random() * list.length)];

const worldStates = { day: STATE_GROUP_VALIDATOR.parse({ klass: 'StateGroup', id: 1, dbSymbol: 'day', path: '', description: '', entries: [
  { uid: 1, key: 'alarm', type: 'flag', scope: 'global', switchId: 101, default: false },
  { uid: 2, key: 'late', type: 'situation', scope: 'global', default: false, when: { any: [{ kind: 'period', periods: ['night'] }, { kind: 'time', range: '20:30-23:10' }] }, then: [] },
] }) };
const size = { width: 30, height: 20 };
const map = (id: number, dbSymbol: string) => ({ klass: 'Map', id, dbSymbol, tiledFilename: 'x', tileMetadata: { ...size, tilesets: [], tileByTileId: [[{ globalId: 1, transformId: 0 }, { passage: 0 }]], layerData: Array.from({ length: 600 }, () => [0]) } });
const project = (characters: any = {}, eventPlacements: any = {}): any => ({ characters, characterTypes: {}, eventPlacements, maps: { map012: map(12, 'map012'), map013: map(13, 'map013') }, mapLinks: {}, worldStates, quests: {}, items: {}, pokemon: {}, events: {}, conversations: {}, trainers: {}, shops: {} });
const dataOf = (projectData: any, clock = NEW_CLOCK) => ({ ...buildLists(projectData), ...buildMemoryNames(projectData, {}, 'en'), hours: hoursOf(clock) });
const person = (id: number, dbSymbol: string, places: any[], more = {}) => CHARACTER_VALIDATOR.parse({ klass: 'Character', id, dbSymbol, csvFileId: 700000 + id, places: places.map((place, i) => ({ key: `p${i + 1}`, map: 12, x: 2 + i, y: 3, ...place })), nextPlace: places.length + 1, ...more });
const time = (range: string) => ({ kind: 'time', range });
const strip = (day: any) => day.blocks.map(({ from, to, place }: any) => `${S.timeText(from)}-${S.timeText(to)} ${place?.key ?? '-'}`).join(', ');

// ---- one day ---------------------------------------------------------------------------------------------------------------------------------------------------------
const none = project();
const source = { projectData: none, data: dataOf(none) };
const hemlock = person(1, 'hemlock', [{ when: time('07:00-12:00') }, { when: time('12:00-19:00') }, {}]);
const day = S.dayOf(hemlock, source);
expect('a day of three places; the last one fills what is left', strip(day) === '00:00-07:00 p3, 07:00-12:00 p1, 12:00-19:00 p2, 19:00-00:00 p3', strip(day));
const night = person(2, 'doran', [{ when: { kind: 'period', periods: ['night'] } }, { when: { all: [time('22:00-06:30'), { kind: 'state', uid: 1, op: 'is', value: true }] } }]);
expect('time of day by the clock of the project; hours in which someone is nowhere', strip(S.dayOf(night, source)) === '00:00-07:00 p1, 07:00-22:00 -, 22:00-00:00 p1' && strip(S.dayOf(night, { ...source, data: dataOf(none, { ...NEW_CLOCK, night: 23, morning: 5 }), changes: { 'state:1:this': true } })) === '00:00-05:00 p1, 05:00-06:30 p2, 06:30-22:00 -, 22:00-23:00 p2, 23:00-00:00 p1', strip(S.dayOf(night, { ...source, data: dataOf(none, { ...NEW_CLOCK, night: 23, morning: 5 }), changes: { 'state:1:this': true } })));
expect('with the player: no places', S.dayOf(hemlock, { ...source, changes: { 'with:hemlock': true } }).along === true);
expect('a checkpoint of before says "night": an hour in it', oneTime({ period: 'night' }, NEW_CLOCK).time === '22:00' && oneTime({ period: 'night', time: '05:00' }, NEW_CLOCK).time === '05:00' && situationOf({ facts: { period: 'evening' }, taken: { facts: { time: '08:00', period: 'morning' } }, party: null }, NEW_CLOCK).time === '20:00');

// ---- edges -----------------------------------------------------------------------------------------------------------------------------------------------------------
const edge = (who: any, at: string, from = source) => S.edgesOf(who, S.dayOf(who, from), from.data).find((one: any) => S.timeText(one.at) === at);
const moved = (who: any, at: string, to: string, from = source) => { const one = edge(who, at, from); return { ...who, ...S.moveEdge(who, one, S.edgeTo(one, S.minutesOf(to)), from.data) }; };
expect('between two places with hours both change: no gap', strip(S.dayOf(moved(hemlock, '12:00', '13:30'), source)) === '00:00-07:00 p3, 07:00-13:30 p1, 13:30-19:00 p2, 19:00-00:00 p3');
expect('a place without hours only makes room', JSON.stringify(moved(hemlock, '19:00', '21:00').places.map((place: any) => place.when?.range ?? null)) === '["07:00-12:00","12:00-21:00",null]');
expect('an edge stops a quarter of an hour before the next one', strip(S.dayOf(moved(hemlock, '12:00', '23:00'), source)) === '00:00-07:00 p3, 07:00-18:45 p1, 18:45-19:00 p2, 19:00-00:00 p3', strip(S.dayOf(moved(hemlock, '12:00', '23:00'), source)));
expect('earlier: the place before gives way', strip(S.dayOf(moved(hemlock, '07:00', '05:00'), source)) === '00:00-05:00 p3, 05:00-12:00 p1, 12:00-19:00 p2, 19:00-00:00 p3');
const guard = person(3, 'guard', [{ when: time('18:00-00:00') }, { when: time('00:00-06:00') }, {}]);
expect('an edge at midnight goes to either side', strip(S.dayOf(moved(guard, '00:00', '22:00'), source)).endsWith('18:00-22:00 p1, 22:00-00:00 p2') && strip(S.dayOf(moved(guard, '00:00', '01:15'), source)).startsWith('00:00-01:15 p1, 01:15-06:00 p2'));
expect('times of day and situations are not dragged', !S.canDrag(edge(night, '07:00')) && S.hoursOfWhen({ kind: 'situation', uid: 2 }, source.data) === undefined && S.hoursOfWhen({ any: [time('08:00-09:00')] }, source.data) === undefined && S.hoursOfWhen({ all: [time('08:00-09:00'), { kind: 'period', periods: ['day'] }] }, source.data) === undefined && S.hoursOfWhen({ all: [time('08:00-09:00'), { kind: 'weekday', days: [1] }] }, source.data).from === 480);
const under = person(4, 'under', [{ when: { kind: 'period', periods: ['night'] } }, { when: time('08:00-22:00') }]);
expect('behind a place that comes first there is nothing to gain: only the other way', edge(under, '22:00').most === 0 && edge(under, '22:00').least < 0);
const kept = moved(person(5, 'kept', [{ when: { all: [{ kind: 'weekday', days: [0, 1] }, time('08:00-10:00')] } }, {}]), '10:00', '11:00');
expect('other questions of the "when" stay', JSON.stringify(kept.places[0].when) === '{"all":[{"kind":"weekday","days":[0,1]},{"kind":"time","range":"08:00-11:00"}]}', kept.places[0].when);

// ---- somewhere else --------------------------------------------------------------------------------------------------------------------------------------------------
const later = S.addHours(hemlock, day, { from: 720, to: 840 }, { map: 13, x: 5, y: 5 });
expect('somewhere else for two hours: it comes before the place it takes them from, not before others', later.key === 'p4' && later.nextPlace === 5 && later.places.map(({ key }: any) => key).join() === 'p1,p4,p2,p3' && strip(S.dayOf({ ...hemlock, ...later }, source)) === '00:00-07:00 p3, 07:00-12:00 p1, 12:00-14:00 p4, 14:00-19:00 p2, 19:00-00:00 p3', later.places.map(({ key }: any) => key));
const wide = S.addHours(hemlock, day, { from: 23 * 60, to: 8 * 60 }, hemlock.places[1]);
expect('over midnight and over several places; what they do there comes along', strip(S.dayOf({ ...hemlock, ...wide }, source)) === '00:00-08:00 p4, 08:00-12:00 p1, 12:00-19:00 p2, 19:00-23:00 p3, 23:00-00:00 p4' && wide.places[0].x === hemlock.places[1].x && wide.places[0].when.range === '23:00-08:00', strip(S.dayOf({ ...hemlock, ...wide }, source)));
expect('a gap is filled', !strip(S.dayOf({ ...night, ...S.addHours(night, S.dayOf(night, source), { from: 420, to: 1320 }, { map: 12, x: 1, y: 1 }) }, source)).includes(' -'));

// ---- problems --------------------------------------------------------------------------------------------------------------------------------------------------------
const problemsOf = (people: any[], placements: any[] = []) => {
  const projectData = project(Object.fromEntries(people.map((one) => [one.dbSymbol, one])), placements.length ? { map012: { klass: 'EventPlacements', id: 12, dbSymbol: 'map012', mapId: 12, csvFileId: 740012, spots: [], areas: [], placements } } : {});
  const data = dataOf(projectData);
  return mapProblems(mapThings(projectData, projectData.maps.map012, data, (symbol: string) => symbol), { projectData, map: projectData.maps.map012, size, data, text: () => '' }).map(({ id, text }: any) => `${id}: ${text}`).filter((text: string) => /Never|owhere|nowhere|same tile/.test(text));
};
expect('covered by an earlier place at all its hours: never here', problemsOf([person(1, 'anna', [{ when: time('17:00-22:00') }, { when: time('18:00-20:00') }, {}])]).join() === 'c:anna:p2: Never here: whenever their “when” is true, an earlier place in the list is too.', problemsOf([person(1, 'anna', [{ when: time('17:00-22:00') }, { when: time('18:00-20:00') }, {}])]));
expect('a "when" that can never be true', /c:anna:p1: Never here: their “when” can never be true/.test(problemsOf([person(1, 'anna', [{ when: { all: [time('08:00-09:00'), { kind: 'period', periods: ['night'] }] } }, {}])]).join()));
expect('hours in which they are nowhere, by the hour', problemsOf([person(1, 'anna', [{ when: time('07:00-12:00') }, { when: time('14:00-07:00') }])]).join() === 'c:anna:p2: Nowhere from 12:00 to 14:00: none of their places fits then.');
expect('a day without a gap says nothing, although no place is "always"', problemsOf([person(1, 'anna', [{ when: time('07:00-19:00') }, { when: time('19:00-07:00') }])]).length === 0);
expect('the story decides: said as before', /none of their places fits, they are nowhere/i.test(problemsOf([person(1, 'anna', [{ when: { kind: 'state', uid: 1, op: 'is', value: true } }])]).join()));
const both = [person(1, 'anna', [{ x: 4, when: time('08:00-12:00') }, { x: 9 }]), person(2, 'ben', [{ x: 4, when: time('11:00-15:00') }, { x: 10 }])];
expect('two on one tile at the same hours', problemsOf(both).join() === 'c:ben:p1: On the same tile as anna from 11:00 to 12:00.', problemsOf(both));
expect('... not when they take turns, and not when only the story could bring them together', problemsOf([both[0], person(2, 'ben', [{ x: 4, when: time('12:00-15:00') }, { x: 10 }])]).length === 0 && problemsOf([both[0], person(2, 'ben', [{ x: 4, when: { kind: 'state', uid: 1, op: 'is', value: true } }, { x: 10 }])]).length === 0);
const meets = S.meetingsOf(both.map((character) => ({ character, day: S.dayOf(character, source) })), none);
expect('everybody’s day marks both', meets.get('anna')?.[0].with === 'ben' && meets.get('ben')?.[0].from === 660 && meets.get('ben')?.[0].to === 720);

// ---- 120 people, for the game ----------------------------------------------------------------------------------------------------------------------------------------
const clocks = [NEW_CLOCK, { ...NEW_CLOCK, morning: 5, day: 9, evening: 17, night: 24 }, { ...NEW_CLOCK, morning: 8, day: 12, evening: 18, night: 21 }];
const clockText = () => `${String(Math.floor(random() * 24)).padStart(2, '0')}:${pick(['00', '15', '30', '50'])}`;
const question = (deep = 0): any => {
  const kind = pick(deep < 2 ? ['time', 'time', 'period', 'weekday', 'flag', 'late', 'all', 'any', 'not'] : ['time', 'period', 'late']);
  if (kind === 'time') return time(`${clockText()}-${clockText()}`);
  if (kind === 'period') return { kind, periods: ['morning', 'day', 'evening', 'night'].filter(() => random() < 0.4) };
  if (kind === 'weekday') return { kind, days: [0, 1, 2, 3, 4, 5, 6].filter(() => random() < 0.5) };
  if (kind === 'flag') return { kind: 'state', uid: 1, op: 'is', value: random() < 0.5 };
  if (kind === 'late') return { kind: 'situation', uid: 2 };
  return kind === 'not' ? { not: question(deep + 1) } : { [kind]: [question(deep + 1), question(deep + 1)] };
};
const wrong: string[] = [];
const people = Array.from({ length: 120 }, (_, i) => {
  const character = person(i + 1, `one_${i + 1}`, Array.from({ length: 1 + Math.floor(random() * 4) }, () => ({ when: random() < 0.15 ? null : question() })));
  const clock = pick(clocks);
  const data = dataOf(none, clock);
  const changes = { weekday: String(Math.floor(random() * 7)), 'state:1:this': random() < 0.5 };
  const blocks = S.dayOf(character, { projectData: none, data, changes }).blocks;
  const facts = collectFacts(character.places.map((place: any) => place.when), data, {});
  for (let minute = 0; minute < 1440; minute++) {
    const at = activePlace(character, answerIn({ ...changes, time: S.timeText(minute) }, facts, data))?.key;
    const block = blocks.find((one: any) => minute >= one.from && minute < one.to);
    if (block?.place?.key !== at) { wrong.push(`${character.dbSymbol} ${S.timeText(minute)}`); break; }
  }
  return { character, clock, weekday: Number(changes.weekday), alarm: changes['state:1:this'], blocks: blocks.map(({ from, to, place }: any) => [from, to, place?.key ?? null]) };
});
expect('120 people: the strip is right at every minute', !wrong.length, wrong.slice(0, 5));
// every edge that can be dragged does what it says: the two places meet at the new hour, and the rest of the day is as it was
const bad: string[] = [];
let tried = 0;
people.forEach(({ character, clock, weekday, alarm }) => {
  const from = { projectData: none, data: dataOf(none, clock), changes: { weekday: String(weekday), 'state:1:this': alarm } };
  const before = S.dayOf(character, from);
  S.edgesOf(character, before, from.data).filter(S.canDrag).forEach((one: any) => {
    [one.least, one.most].filter(Boolean).forEach((by: number) => {
      const step = Math.sign(by) * Math.min(Math.abs(by), 30);
      const to = S.edgeTo(one, one.at + step);
      const after = S.dayOf({ ...character, ...S.moveEdge(character, one, to, from.data) }, from);
      tried++;
      // the place that had the time before gives it away
      const taken = S.blockAt(after, ((one.at + (step > 0 ? step / 2 : step / 2)) + 1440) % 1440).place?.key;
      const had = before.blocks[step > 0 ? one.after : one.before].place?.key;
      if (taken === had && had !== undefined) bad.push(`${character.dbSymbol} ${S.timeText(one.at)} by ${step}: ${strip(before)} -> ${strip(after)}`);
    });
  });
});
expect(`${tried} edges dragged: the time changes hands each time`, tried > 30 && !bad.length, bad.slice(0, 3));
if (process.env.VERDIA_EXPORT) fs.writeFileSync(`${process.env.VERDIA_EXPORT}/days.json`, JSON.stringify({ worldStates, people }));

// ---- speed -----------------------------------------------------------------------------------------------------------------------------------------------------------
const crowd = Array.from({ length: 500 }, (_, i) => person(i + 1, `c_${i}`, [{ when: time('07:00-12:00') }, { when: { kind: 'period', periods: ['evening'] } }, {}].map((place, j) => ({ ...place, map: 12 + (i % 2), x: (i * 3 + j) % 30, y: Math.floor(i / 20) }))));
let started = performance.now();
S.meetingsOf(crowd.map((character) => ({ character, day: S.dayOf(character, source) })), none);
const spent = performance.now() - started;
console.log(`INFO the days of 500 characters: ${spent.toFixed(0)} ms`);
expect('500 characters in under 250 ms', spent < 250);
started = performance.now();
problemsOf(crowd.slice(0, 60).map((one, i) => ({ ...one, places: one.places.map((place: any) => ({ ...place, x: 1 + (i % 28), y: 2 + Math.floor(i / 28) })) })));
console.log(`INFO problems of a map with 60 characters: ${(performance.now() - started).toFixed(0)} ms`);
if (failed) process.exitCode = 1;
