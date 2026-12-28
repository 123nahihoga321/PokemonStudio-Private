// "Play this scene" without a browser (Habitat H4.5b): who a scene is about, what earlier steps left, a battle without a party, someone
// who is not there at that moment. The button itself: custom/tests/scenes/run.mjs; what the game makes of it: world/scene_play_checks.rb.
import './i18n_stub';
import { JSDOM } from 'jsdom';
(global as any).window = new JSDOM('').window; (window as any).api = { platform: 'linux' }; (global as any).document = window.document;
const { firstOf, hasBattle, hasParty, isAround, leftBefore, peopleOf, peopleOfScene } = require('../../../src/utils/dialogue/scenePlay');
const { CHECKPOINT_VALIDATOR } = require('../../../src/models/entities/checkpoint');
const { CHARACTER_VALIDATOR } = require('../../../src/models/entities/character');
const { EVENT_PLACEMENTS_VALIDATOR } = require('../../../src/models/entities/eventPlacements');
const { buildQuestUsage } = require('../../../src/utils/quests/questUsage');
const expect = (label: string, ok: boolean, got?: unknown) => console.log(ok ? 'PASS' : 'FAIL', label, ok || got === undefined ? '' : JSON.stringify(got));

const say = (id: string) => ({ id, kind: 'line', speaker: { type: 'narrator' }, emotion: '', text: 0, side: '', effects: [] });
const screen = (id: string, to: string) => ({ id, kind: 'screen', do: to, seconds: 0.5, wait: true });
const goTo = (id: string, map: number | null) => ({ id, kind: 'go_to', to: map ? { map, x: 1, y: 1, direction: 0, door: 0, spot: '' } : null });
const picture = (id: string, to: string, file = '') => ({ id, kind: 'picture', do: to, file, seconds: 0 });
const sound = (id: string, to: string, channel: string, file = '') => ({ id, kind: 'sound', do: to, channel, file, volume: 100, pitch: 100, seconds: 1, creature: '' });
const choice = (id: string, ...paths: any[][]) => ({ id, kind: 'choice', options: paths.map((blocks) => ({ text: 0, effects: [], blocks })) });
const play = (id: string, scene: string) => ({ id, kind: 'scene', scene });
const battle = (id: string) => ({ id, kind: 'battle', with: 'trainer', trainer: 'joe', creature: '', level: 5, canLose: false, canFlee: true, win: [], lose: [], flee: [] });
const scene = (dbSymbol: string, blocks: any[], character = '') => ({ klass: 'Conversation', id: 1, dbSymbol, csvFileId: 600000, path: '', tags: [], character, notes: '', blocks, nextTextId: 1, nextBlockId: 99 });
/** { goTo: 3, screen: 'b1' } */
const short = ({ goTo: to, ...rest }: any) => JSON.stringify({ ...(to && { goTo: to.map }), ...Object.fromEntries(Object.entries(rest).map(([key, block]: any) => [key, block.file === '' ? 'silence' : block.id])) });
const left = (blocks: any[], id: string, others = {}) => short(leftBefore(blocks, id, others));

const night = [screen('b1', 'dark'), goTo('b2', 3), choice('b3', [picture('b4', 'show', 'letter'), say('b5'), goTo('b6', 4), say('b7')], [say('b8')]), screen('b9', 'normal'), say('b10')];
expect('from the first step nothing is left', left(night, 'b1') === '{}');
expect('the colour of the screen and the place, also for a step inside an answer', left(night, 'b3') === '{"goTo":3,"screen":"b1"}' && left(night, 'b8') === '{"goTo":3,"screen":"b1"}', left(night, 'b8'));
expect('what the same answer did before it wins', left(night, 'b5') === '{"goTo":3,"screen":"b1","picture":"b4"}' && left(night, 'b7') === '{"goTo":4,"screen":"b1","picture":"b4"}');
expect('back to normal; an answer above is a way that was not taken', left(night, 'b10') === '{"goTo":3}', left(night, 'b10'));
const loud = [sound('b1', 'play', 'bgm', 'sad'), sound('b2', 'play', 'se', 'knock'), picture('b3', 'show', 'a'), goTo('b4', null), say('b5'), sound('b6', 'stop', 'bgm'), picture('b7', 'hide'), say('b8'), sound('b9', 'map_music', 'se'), say('b10')];
expect('music, not sounds; a place that is not chosen yet does not count', left(loud, 'b5') === '{"music":"b1","picture":"b3"}', left(loud, 'b5'));
expect('silence stays silence, the music of the map comes back', left(loud, 'b8') === '{"music":"silence"}' && left(loud, 'b10') === '{}');
const others = { inn: scene('inn', [goTo('x1', 7), screen('x2', 'tone'), play('x3', 'inn')]) };
expect('a scene inside the scene leaves things too; a circle ends', left([play('b1', 'inn'), say('b2')], 'b2', others) === '{"goTo":7,"screen":"x2"}');
expect('from here: the first chosen step, or the first behind the answer', firstOf(night, { ids: ['b1', 'b2'] }) === 'b1' && firstOf(night, { ids: ['b3'], path: 1 }) === 'b8' && firstOf([choice('b1', [])], { ids: ['b1'], path: 0 }) === undefined);

expect('a battle: in an answer, or in a scene that is played', hasBattle([choice('b1', [battle('b2')])], {}) && hasBattle([play('b1', 'a')], { a: scene('a', [play('b1', 'b')]), b: scene('b', [play('b1', 'a'), battle('b2')]) }) && !hasBattle([play('b1', 'inn')], others));
const checkpoint = (more: object) => CHECKPOINT_VALIDATOR.parse({ klass: 'Checkpoint', dbSymbol: 'one', ...more });
const eevee = { specie: 'eevee', form: 0, shinySetup: { kind: 'automatic', rate: -1 }, levelSetup: { kind: 'fixed', level: 5 }, randomEncounterChance: 1, expandPokemonSetup: [] };
const kept = { save: 'one', taken: { party: [{ specie: 'eevee', form: 0, level: 5 }] } };
expect('a party: of the checkpoint, of the kept moment, or a Pokémon that is said to be there', !hasParty(undefined) && !hasParty(checkpoint({})) && hasParty(checkpoint({ party: [eevee] })) && hasParty(checkpoint(kept)) && !hasParty(checkpoint({ ...kept, party: [] })) && hasParty(undefined, { 'pokemon:eevee:': true }));

const place = (key: string, map: number, when: object | null = null) => ({ key, map, x: 1, y: 2, direction: 2, when });
const character = (id: number, dbSymbol: string, more = {}) => CHARACTER_VALIDATOR.parse({ klass: 'Character', id, dbSymbol, csvFileId: 700000 + id, ...more });
const line = (key: number, conversation: string) => ({ key, kind: 'talk', text: 0, scene: { conversation } });
const at = { kind: 'period', periods: ['night'] };
const projectData: any = {
  maps: { map012: { id: 12, dbSymbol: 'map012' } }, quests: {}, events: {}, characterTypes: { sailor: { klass: 'CharacterType', dbSymbol: 'sailor', lines: [line(1, 'crowd')] } }, worldStates: {},
  characters: { lyra: character(1, 'lyra', { places: [place('p1', 12)], lines: [line(1, 'quay')] }), doran: character(2, 'doran', { places: [place('p1', 12, at)] }), ghost: character(3, 'ghost', { lines: [line(1, 'quay')] }), lucky: character(4, 'lucky', { places: [place('p1', 12, { kind: 'chance', percent: 50 })] }) },
  conversations: { quay: scene('quay', [], 'doran'), inner: scene('inner', []), outer: scene('outer', [play('b1', 'inner')]), crowd: scene('crowd', []), alone: scene('alone', []) },
  eventPlacements: { map012: EVENT_PLACEMENTS_VALIDATOR.parse({ klass: 'EventPlacements', id: 12, dbSymbol: 'map012', mapId: 12, nextUid: 5, placements: [{ uid: 1, x: 3, y: 4, who: '@sailor' }, { uid: 2, x: 5, y: 6, who: '@sailor', here: at, lines: [line(1, 'outer')] }, { uid: 3, x: 9, y: 9, behaviours: [{ kind: 'sign' }] }] }) },
};
const names: any = { mapName: () => 'Harbour', speakerName: (key: string) => key.replace('@', '').replace(/^./, (c) => c.toUpperCase()), row: () => undefined, speakers: [], questName: (x: string) => x, bands: () => [] };
const { byScene } = buildQuestUsage(projectData);
const who = (name: string) => peopleOfScene(projectData, names, name, byScene).map((one: any) => one.who).join();
expect('who plays it, then its main character; someone on no map is not offered', who('quay') === 'lyra,doran', who('quay'));
expect('through the scene around it; the one person of the crowd whose line it is', who('inner') === 'map012#2', who('inner'));
expect('a line of a background type: each of them, told apart by where they stand', who('crowd') === 'map012#1,map012#2' && peopleOf(projectData, names, '@sailor')[0].label === 'Sailor, Harbour (3, 4)', peopleOf(projectData, names, '@sailor'));
expect('nobody', who('alone') === '' && peopleOf(projectData, names, 'ghost').length === 0 && peopleOf(projectData, names, 'map012#9').length === 0);
const around = (name: string, ...more: any[]) => isAround(projectData, names, name, ...more);
expect('is someone there at that moment: by day, at night, as if', around('lyra') === true && around('doran') === false && around('doran', checkpoint({ facts: { period: 'night' } })) === true && around('doran', undefined, { period: 'night' }) === true && around('map012#2') === false && around('map012#1') === true);
expect('luck and scripts: nobody knows', around('lucky') === undefined);
