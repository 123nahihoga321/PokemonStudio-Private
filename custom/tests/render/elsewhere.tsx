// "Meanwhile, somewhere else" (Habitat H5.3d) without a browser: the stage, the notes of the page, text, menu, "Play from here". Then random scenes on three maps, two of
// them side by side, with cuts between them go to <export>-elsewhere: custom/tests/world/elsewhere_studio.rb plays them in the game's code and compares every step.
import './i18n_stub';
import fs from 'fs';
import path from 'path';
import { JSDOM } from 'jsdom';
(global as any).window = new JSDOM('').window; (window as any).api = { platform: 'linux' }; (global as any).document = window.document;
const { everyoneAt, lookedAt, personAt, stageMoments } = require('../../../src/utils/dialogue/stageMoments');
const { stageStart } = require('../../../src/utils/dialogue/stageStart');
const { startGroups, tryStarts } = require('../../../src/utils/dialogue/everyStart');
const { stageTimeline } = require('../../../src/utils/dialogue/stageTimeline');
const { sceneMoments } = require('../../../src/utils/dialogue/sceneMoments');
const { conversationProblems } = require('../../../src/utils/dialogue/conversationProblems');
const { leftBefore } = require('../../../src/utils/dialogue/scenePlay');
const { readCommand, writeCommand } = require('../../../src/utils/dialogue/sceneScript');
const { chipOf, directedEntries, findEntries, STEP_MENU } = require('../../../src/utils/dialogue/stepLabels');
const { ConversationIds } = require('../../../src/utils/dialogue/blockTree');
const { CONVERSATION_BLOCK_VALIDATOR, CONVERSATION_VALIDATOR } = require('../../../src/models/entities/conversation');
const { CHARACTER_VALIDATOR } = require('../../../src/models/entities/character');
const { CHARACTER_TYPE_VALIDATOR } = require('../../../src/models/entities/characterType');
const { EVENT_PLACEMENTS_VALIDATOR } = require('../../../src/models/entities/eventPlacements');
const expect = (label: string, ok: boolean, got?: unknown) => console.log(ok ? 'PASS' : 'FAIL', label, ok || got === undefined ? '' : JSON.stringify(got));
const is = (got: unknown, wanted: unknown) => JSON.stringify(got) === JSON.stringify(wanted);

// the square; east of it, two tiles lower, the road; the cellar is somewhere else
const SQUARE = [
  '..............................', '..............................', '...######.....................', '...#....#.....................', '...######....................#', '.............................#',
  '.............................#', '..............................', '..............................', '..............................', '.............................#', '.............................#',
  '....................###......#', '....................#.#.......', '....................###.......', '..............................', '..............................', '..............................',
];
const ROAD = [
  '....................', '....................', '....................', '......##............', '......##............', '....................', '....................', '....................',
  '#######.............', '....................', '....................', '....................', '....................', '....................',
];
const CELLAR = ['############', '#..........#', '#..........#', '#..##......#', '#..........#', '#..........#', '#..........#', '#..........#', '#..........#', '#####.######'];
const map = (id: number, rows: string[]) => ({
  klass: 'Map', id, dbSymbol: `map0${id}`,
  tileMetadata: { width: rows[0].length, height: rows.length, tilesets: [], tileByTileId: [[{ globalId: 1 }, { passage: 0 }], [{ globalId: 2 }, { passage: 15 }]], layerData: rows.flatMap((row) => [...row].map((c) => [c === '#' ? 1 : 0])) },
});
const person = (id: number, dbSymbol: string, places: object[]) => CHARACTER_VALIDATOR.parse({ klass: 'Character', id, dbSymbol, csvFileId: 700000 + id, sprite: `npc_${dbSymbol}`, places });
const file = (id: number, placements: object[], more = {}) => EVENT_PLACEMENTS_VALIDATOR.parse({ klass: 'EventPlacements', id, dbSymbol: `map0${id}`, mapId: id, csvFileId: 740000 + id, nextUid: 9, placements, ...more });
const link = (mapId: number, links: object) => ({ klass: 'MapLink', id: mapId, dbSymbol: `maplink_${mapId}`, mapId, northMaps: [], eastMaps: [], southMaps: [], westMaps: [], ...links });
const project: any = {
  maps: { map012: map(12, SQUARE), map013: map(13, CELLAR), map014: map(14, ROAD) },
  mapLinks: { a: link(12, { eastMaps: [{ mapId: 14, offset: 2 }] }), b: link(14, { westMaps: [{ mapId: 12, offset: -2 }] }) },
  events: {}, quests: {}, pokemon: {}, conversations: {}, trainers: {}, worldStates: {},
  characters: {
    doran: person(1, 'doran', [{ key: 'home', map: 12, x: 5, y: 5, direction: 2 }]), tomas: person(2, 'tomas', [{ key: 'p1', map: 14, x: 5, y: 6, direction: 4 }]), mira: person(3, 'mira', [{ key: 'p1', map: 13, x: 4, y: 5, direction: 4 }]),
    host: person(4, 'host', [{ key: 'p1', map: 13, x: 6, y: 5, direction: 2 }]), lyra: person(5, 'lyra', [{ key: 'p1', map: 12, x: 20, y: 5, direction: 4 }]), vex: person(6, 'vex', []),
  },
  characterTypes: { sailor: CHARACTER_TYPE_VALIDATOR.parse({ klass: 'CharacterType', id: 1, dbSymbol: 'sailor', csvFileId: 720000, sprites: ['sailor'] }) },
  eventPlacements: {
    map012: file(12, [{ uid: 1, x: 10, y: 7, direction: 6, who: '@sailor' }, { uid: 2, x: 24, y: 9, direction: 2, who: '@sailor' }]),
    map013: file(13, [{ uid: 1, x: 2, y: 2, direction: 6, who: '@sailor' }, { uid: 2, x: 9, y: 8, direction: 2, who: '@sailor' }, { uid: 3, x: 5, y: 9, direction: 8, behaviours: [{ kind: 'door', to: { map: 12, x: 6, y: 2, direction: 2 } }] }], { spots: [{ key: 's1', name: 'table', x: 6, y: 6, direction: 8 }] }),
    map014: file(14, [{ uid: 1, x: 2, y: 2, direction: 6, who: '@sailor' }]),
  },
};
const cap = (who: string) => who.replace(/^@/, '').replace(/^./, (c) => c.toUpperCase());
const data: any = { speakerName: cap, mapName: (id: number) => `Map ${id}`, itemName: cap, trainerName: cap, row: () => undefined, rows: [], situations: [], facts: [], places: [], maps: [], options: () => [], speakers: [{ key: 'mira', label: 'Mira' }], trainerOptions: [], conversations: [], creatures: [] };
const moment: any = { projectData: project, data, eventName: (symbol: string) => symbol, situation: () => ({}) };
let n = 0;
const block = (kind: string, more: object = {}): any => CONVERSATION_BLOCK_VALIDATOR.parse({ id: `b${++n}`, kind, ...more });
const tile = (x: number, y: number, m = 12, more = {}) => ({ map: m, x, y, direction: 0, door: 0, spot: '', ...more });
const at = (x: number, y: number, m = 12) => ({ kind: 'place', at: tile(x, y, m) });
const by = (who: string, side = 'any') => ({ kind: 'person', who, side });
const walk = (who: string, to: any, more = {}) => block('walk', { who, to, ...more });
const say = () => block('line', { speaker: { type: 'narrator' }, text: 1 });
const meanwhile = (x: number, y: number, m = 13, more = {}) => block('elsewhere', { to: tile(x, y, m), seconds: 0, ...more });
const back = () => block('elsewhere', { do: 'back', seconds: 0 });
const along = (who: string, what = 'join') => block('effects', { effects: [{ kind: 'companion', do: what, who }] });
const cast = [{ key: 'spy', name: 'Spy', look: { type: 'sailor' } }];
const sceneOf = (blocks: any[], more = {}) => CONVERSATION_VALIDATOR.parse({ klass: 'Conversation', id: 1, dbSymbol: 'the_plan', csvFileId: 600000, blocks, cast, ...more });
const begin = (x = 12, y = 12, with_: string[] = [], direction = 2) => stageStart({ ...moment, situation: () => Object.fromEntries(with_.map((who) => [`with:${who}`, true])) }, { place: { map: 12, x, y, direction } }, 'doran', with_, false);
let steps: any[] = [];
let play: any;
const run = (blocks: any[], start = begin()) => { steps = blocks; play = stageMoments(sceneOf(blocks), project, start); };
const where = (i: number, key: string, side = 'after') => { const one = personAt(play.moments.get(steps[i].id)[side], key); return one?.here ? [one.x, one.y] : null; };
const snap = (i: number) => play.moments.get(steps[i].id).after;
const problem = (i: number) => play.moments.get(steps[i].id).problem ?? '';

// ---- the stage ----------------------------------------------------------------------------------------------------------------------------------------------------------------
run([walk('doran', at(9, 5)), meanwhile(6, 6), walk('mira', by('host')), say(), back(), say()], begin(12, 12, ['lyra']));
expect('the other map with its own people; not the player, not who is with them', snap(1).map.id === 13 && is(everyoneAt(snap(1)).map(({ key }: any) => key).sort(), ['host', 'map013#1', 'map013#2', 'map013#3', 'mira']) && where(1, 'player') === null, everyoneAt(snap(1)).map(({ key }: any) => key));
expect('... the camera is on the tile; where the player really is, is known', is(lookedAt(snap(1)), { x: 6, y: 6 }) && snap(1).elsewhere.id === 12 && !snap(0).elsewhere && !snap(4).elsewhere);
expect('... people are directed as usual', where(2, 'mira') !== null && !problem(2) && play.moments.get(steps[2].id).ways[0].steps.length === 1);
expect('back: the player on their tile, who is with them behind, the others where the scene left them', snap(4).map.id === 12 && is(where(4, 'player'), [12, 12]) && is(where(4, 'lyra'), where(0, 'lyra')) && is(where(4, 'doran'), [9, 5]) && is(lookedAt(snap(4)), personAt(snap(4), 'player')) && is(snap(4).along, ['lyra']), [where(4, 'lyra'), where(0, 'lyra')]);
run([meanwhile(6, 6), walk('host', at(3, 7, 13)), block('person', { do: 'appear', who: '+spy', to: at(8, 2, 13) }), back(), say(), meanwhile(2, 7), block('go_to', { to: tile(3, 1, 13) }), meanwhile(5, 5, 12)]);
expect('shown again it is as the scene left it', is(where(5, 'host'), [3, 7]) && is(where(5, '+spy'), [8, 2]) && where(3, 'host') === null);
expect('... "Go to": the player is there, everyone at their places; then the other map is shown', is(where(6, 'player'), [3, 1]) && is(where(6, 'host'), [6, 5]) && where(6, '+spy') === null && snap(7).map.id === 12 && snap(7).elsewhere.id === 13);
run([walk('lyra', at(18, 5)), meanwhile(24, 11, 12), walk('@sailor', at(22, 10)), back()], begin(12, 12, ['doran']));
expect('another part of the same map: people stay, the player and who is with them are not to be seen', is(where(1, 'lyra'), [18, 5]) && where(1, 'player') === null && where(1, 'doran') === null && is(where(2, 'map012#2'), [22, 10]) && is(where(3, 'map012#2'), [22, 10]) && where(3, 'doran') !== null && is(where(3, 'player'), [12, 12]), [where(2, 'map012#2')]);
run([meanwhile(6, 6), along('doran'), along('lyra', 'leave'), say(), back()], begin(12, 12, ['lyra']));
expect('who comes along or stays behind meanwhile does it when the player is seen again', where(1, 'doran') === null && is(where(4, 'doran'), [12, 11]) && is(where(4, 'lyra'), [12, 11]) && is(snap(4).along, ['doran']) && personAt(snap(4), 'lyra').solid, [where(4, 'doran'), where(4, 'lyra'), snap(4).along]);
run([along('tomas'), meanwhile(6, 6, 14), back(), walk('tomas', at(9, 15)), meanwhile(6, 6, 14), back(), block('go_to', { to: tile(3, 1, 13) })]);
expect('who came along in this scene is not at their place on the map that is shown; and goes with the player, also when the scene had them', where(1, 'tomas') === null && where(4, 'tomas') === null && is(where(5, 'tomas'), [9, 15]) && where(6, 'tomas') !== null, [1, 4, 5, 6].map((i) => where(i, 'tomas')));
run([meanwhile(6, 6), walk('player', at(3, 3, 13)), walk('mira', by('player')), block('person', { do: 'appear', who: 'player', to: at(3, 3, 13) }), block('camera', { do: 'back' }), block('camera', { to: at(3, 3, 12) }), walk('doran', at(3, 3, 13)), back(), back(), block('elsewhere', {}), block('elsewhere', { to: tile(1, 1, 99) })]);
expect('steps that need the player are told, and "camera back" is back to the place', [1, 2, 3].every((i) => /player is not there/i.test(problem(i))) && !problem(4) && is(lookedAt(snap(4)), { x: 6, y: 6 }), [1, 2, 3, 4].map(problem));
expect('... so is a place on another map, somebody who is not there, back when nothing is shown, a map that is gone', /not on the map that is shown/.test(problem(5)) && /not here/.test(problem(6)) && !problem(7) && /here already/.test(problem(8)) && !problem(9) && /does not exist/.test(problem(10)), [5, 6, 7, 8, 9, 10].map(problem));
run([meanwhile(6, 6), block('battle', { trainer: 'vex', win: [] }), say()]);
expect('a battle: back to the player first, and told', /not there to fight/.test(problem(1)) && snap(1).map.id === 12 && is(where(1, 'player'), [12, 12]));
const inner = sceneOf([meanwhile(6, 6), say()], { dbSymbol: 'inner' });
steps = [block('scene', { scene: 'inner' }), walk('host', at(3, 7, 13)), back()];
play = stageMoments(sceneOf(steps), { ...project, conversations: { inner } }, begin());
expect('shown by a scene inside this one: it goes on there', snap(0).map.id === 13 && is(where(1, 'host'), [3, 7]) && snap(2).map.id === 12);
const film = (() => { run([meanwhile(6, 6, 13, { seconds: 0.5 }), say(), back()]); return stageTimeline(play, () => 'Some words to read.'); })();
expect('on the map it takes its time, and the camera is where it should be', film.entries[0].until - film.entries[0].at === 1 && is(film.at(0.1).camera, { x: 6, y: 6 }) && film.at(0.1).snap.map.id === 13 && is(film.at(film.seconds).camera, { x: 12, y: 12 }), film.at(0.1).camera);
const groups = startGroups(moment, '', [{ who: 'doran', name: 'Doran', label: 'Doran' }], 'doran', []);
const report = [...tryStarts(sceneOf([meanwhile(6, 6), walk('mira', by('host')), back(), walk('doran', by('player'))]), project, groups)].pop() as any;
expect('"Try every start" plays it from every tile', report.finished && report.of >= 3 && report.steps.length === 0, report.steps);

// ---- the page --------------------------------------------------------------------------------------------------------------------------------------------------------------------
const notes = (blocks: any[], more: object = {}) => { const told = sceneMoments(sceneOf(blocks), { ...project, ...more }, cap); return blocks.map(({ id }) => told.get(id)?.problem ?? ''); };
let said = notes([block('go_to', { to: tile(12, 12) }), meanwhile(6, 6), walk('mira', at(3, 7, 13)), block('camera', { to: at(2, 2, 13) }), block('camera', { to: at(2, 2, 12) }), back(), block('camera', { to: at(2, 2, 13) }), walk('player', at(12, 14))]);
expect('the page: the camera may look around on the map that is shown, and only there', is(said.map((one) => !!one), [false, false, false, false, true, false, true, false]), said);
said = notes([meanwhile(6, 6), walk('player', at(3, 3, 13)), block('turn', { who: 'mira', look: { who: 'player', away: false } }), block('choice', { options: [{ text: 1, blocks: [] }] }), block('battle', { trainer: 'vex' }), walk('player', at(12, 14))]);
expect('... steps, questions and battles that need the player are told; after a battle they are there', said.slice(1, 5).every((one) => /player is not there/i.test(one)) && !said[0] && !said[5], said);
said = notes([block('branch', { condition: { all: [] }, then: [meanwhile(6, 6)], else: [] }), walk('player', at(12, 14)), block('scene', { scene: 'inner' }), walk('player', at(12, 13))], { conversations: { inner } });
expect('... nothing is claimed when it depends on something', said.every((one) => !one), said);
const told = conversationProblems(sceneOf([block('elsewhere', {}), block('elsewhere', { to: tile(1, 1, 99) }), back(), meanwhile(6, 6), say()]), {}, () => 'x', { maps: project.maps }).map(({ text }: any) => text);
expect('... a place that was not chosen, a map that does not exist', told.filter((text: string) => /Choose which place is shown/.test(text)).length === 1 && told.filter((text: string) => /map that does not exist/.test(text)).length === 1, told);
const texts = [meanwhile(6, 6), meanwhile(6, 6, 13, { seconds: 0.5, name: true }), back(), block('elsewhere', { do: 'back' })];
expect('as text and back', is(texts.map((one) => writeCommand(one)), ['[meanwhile 13 6 6, 0 s]', '[meanwhile 13 6 6, with name]', '[back, 0 s]', '[back]']) && texts.every((one) => is({ ...(readCommand(writeCommand(one)) as any).block }, (({ id: _, ...rest }) => rest)(one))), texts.map((one) => writeCommand(one)));
expect('... a spot is kept too', is((readCommand(writeCommand(block('elsewhere', { to: tile(6, 6, 13, { spot: 's1' }) }))) as any).block.to.spot, 's1'));
const names: any = { data, extras: cast, place: (to: any) => (to.spot ? 'table' : `Map ${to.map}`), spots: [{ name: 'table', at: tile(6, 6, 13, { spot: 's1' }) }] };
expect('the menu knows it by the words one would type', ['meanwhile', 'elsewhere', 'cutaway', 'another map'].every((words) => findEntries(words, STEP_MENU)[0]?.id === 'elsewhere') && findEntries('back to the player', STEP_MENU).some(({ id }: any) => id === 'elsewhere_back') && findEntries('meanwhile table', directedEntries('meanwhile table', names))[0]?.id === 'elsewhere:13:s1', findEntries('meanwhile table', directedEntries('meanwhile table', names)).map(({ id }: any) => id));
expect('the chip', chipOf({ ids: ['x'], block: findEntries('meanwhile table', directedEntries('meanwhile table', names))[0].make(new ConversationIds(sceneOf([])))[0] }, names).text === 'meanwhile: table' && chipOf({ ids: ['x'], block: back() }, names).text === 'back to the player');

// ---- from a step -----------------------------------------------------------------------------------------------------------------------------------------------------------------------
const chain = [walk('doran', at(9, 5)), meanwhile(6, 6), walk('host', at(3, 7, 13)), say(), block('go_to', { to: tile(18, 9) }), say(), meanwhile(6, 6), block('battle', { trainer: 'vex', win: [] }), say(), block('go_to', { to: tile(3, 1, 13) }), say()];
const before = (i: number) => (leftBefore(chain, chain[i].id, {}, 12).stage ?? []).map((one: any) => (one.kind === 'elsewhere' ? one.do : one.kind));
expect('"Play from here": what was shown, and back before "Go to" and a battle', is(before(3), ['walk', 'show', 'walk']) && is(before(5), ['walk', 'show', 'walk', 'back']) && is(before(8), ['walk', 'show', 'walk', 'back', 'show', 'back']) && is(before(10), []), [before(3), before(5), before(8), before(10)]);

// ---- the same as the game ---------------------------------------------------------------------------------------------------------------------------------------------------------------
let seed = Number(process.env.SEED ?? 1230);
const random = (count: number) => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor((seed / 2147483648) * count); };
const any = <T,>(list: T[]) => list[random(list.length)];
const SIZE: Record<number, [number, number]> = { 12: [30, 18], 13: [12, 10], 14: [20, 14] };
const PEOPLE = ['doran', 'lyra', 'tomas', 'mira', 'host', 'player', '@sailor', '+spy', 'vex', 'this'];
const spot = (m: number) => at(random(SIZE[m][0]), random(SIZE[m][1]), m);
const scenes = Array.from({ length: Number(process.env.SCENES ?? 250) }, (_, i) => {
  const blocks: any[] = [];
  const marks: string[] = [];
  let home = 12;
  let shown = 12;
  const with_ = random(3) === 0 ? ['lyra'] : [];
  // with somebody behind them the player only goes where “Go to” takes them: how the other one catches up is a matter of the walk, not of this test
  const DOING = PEOPLE.filter((who) => !with_.length || who !== 'player');
  const near = () => spot(random(8) ? shown : any([12, 13, 14]));
  const look = () => any([null, null, { direction: any([2, 4, 6, 8]) }, { who: any(PEOPLE), away: random(2) === 0 }]);
  const steady = (): any[] => {
    switch (random(16)) {
      case 0: case 1: case 2: case 3: { shown = any([12, 13, 13, 14]); return [block('elsewhere', { to: spot(shown).at, seconds: any([0, 0, 0.2]) })]; }
      case 4: case 5: shown = home; return [back()];
      case 6: if (random(3)) return []; home = shown = any([12, 13, 14]); return [block('go_to', { to: { ...spot(home).at, direction: any([2, 4, 6, 8]) } })];
      case 7: return [block('turn', { who: any([...PEOPLE, '*']), look: look() ?? { direction: 2 }, keep: random(3) === 0 })];
      case 8: case 9: return [block('person', { do: 'appear', who: any(DOING), to: any([near(), by(any(PEOPLE), 'front')]), direction: any([0, 2, 4, 6, 8]) }), block('wait', { seconds: 2 })];
      case 10: return [block('person', { do: 'disappear', who: any(DOING) })];
      case 11: return [block('camera', { do: any(['go', 'follow', 'back']), to: any([near(), by(any(PEOPLE))]), seconds: 0 })];
      case 12: return [walk(any(DOING), { kind: 'behind', who: any(PEOPLE.filter((who) => who !== 'player')) }, { wait: false }), block('wait', { seconds: 12 })];
      default: return [walk(any(DOING), any([near(), near(), by(any(PEOPLE)), by(any(PEOPLE), 'front'), { kind: 'steps', direction: any([2, 4, 6, 8]), count: 1 + random(5) }, { kind: 'out' }]), { pace: 'run', look: look() })];
    }
  };
  Array.from({ length: 3 + random(8) }).forEach(() => { const mark = say(); blocks.push(...steady(), block('wait', { seconds: 1 }), mark); marks.push(mark.id); });
  const start = { x: any([12, 14, 18, 27, 28]), y: any([1, 8, 9, 15, 16]) };
  const played = stageMoments(sceneOf(blocks), project, begin(start.x, start.y, with_, 6));
  const seen = marks.map((id) => {
    const now = played.moments.get(id).after;
    return { map: now.map.id, camera: (({ x, y }) => [x, y])(lookedAt(now)), people: everyoneAt(now).filter(({ type }: any) => type !== 'door').map(({ key, x, y, direction }: any) => [key, x, y, direction]).sort((a: any, b: any) => (a[0] < b[0] ? -1 : 1)) };
  });
  return { name: `cut${i}`, start, along: with_, scene: sceneOf([...blocks, say()], { id: i + 10, dbSymbol: `cut${i}` }), seen };
});
expect('random scenes that cut between three maps', scenes.filter(({ seen }) => new Set(seen.map(({ map: id }) => id)).size > 1).length > scenes.length / 2);
if (process.env.VERDIA_EXPORT) {
  const out = `${process.env.VERDIA_EXPORT}-elsewhere`;
  fs.rmSync(out, { recursive: true, force: true });
  const write = (folder: string, name: string, one: unknown) => { fs.mkdirSync(path.join(out, 'Data/Studio', folder), { recursive: true }); fs.writeFileSync(path.join(out, 'Data/Studio', folder, `${name}.json`), JSON.stringify(one)); };
  for (const folder of ['characters', 'characterTypes', 'eventPlacements']) Object.entries(project[folder]).forEach(([name, one]) => write(folder, name, one));
  scenes.forEach(({ scene }) => write('conversations', scene.dbSymbol, scene));
  fs.writeFileSync(path.join(out, 'scenes.json'), JSON.stringify({ grounds: { 12: SQUARE, 13: CELLAR, 14: ROAD }, scenes: scenes.map(({ name, start, along: with_, seen }) => ({ name, start, along: with_, seen })) }));
}
