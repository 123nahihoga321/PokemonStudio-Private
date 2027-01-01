// The player's own Pokémon in a scene (P2) without a browser: what steps are called, as text and back; who stands where on the stage; what the author is told; the example evening
// at a fire. Exported (own.json): 200 random scenes with the party, which the game plays as well (custom/tests/world/own_studio.rb), and the evening (camp_checks.rb).
// The tiles they take: scene_ways.tsx. With the mouse: custom/tests/scenes/own.mjs.
import './i18n_stub';
import fs from 'fs';
import path from 'path';
import { YARD, block, at, by, walk, say, OUT, sceneOf, begin, where, expect, project, data as plain, moment, cast } from './yard';
const { callOf, everyoneAt, lookedAt, stageMoments } = require('../../../src/utils/dialogue/stageMoments');
const { ownOnStage } = require('../../../src/utils/dialogue/stageStart');
const { stageTimeline } = require('../../../src/utils/dialogue/stageTimeline');
const { readCommand, writeCommand } = require('../../../src/utils/dialogue/sceneScript');
const { conversationToScript, ConversationScriptParser } = require('../../../src/utils/dialogue/conversationScript');
const { conversationProblems } = require('../../../src/utils/dialogue/conversationProblems');
const { chipOf, directedEntries, findEntries, namedEntries, personName, STEP_MENU } = require('../../../src/utils/dialogue/stepLabels');
const { ConversationIds, createBlock } = require('../../../src/utils/dialogue/blockTree');
const { eveningBlocks } = require('../../../src/utils/dialogue/eveningScene');
const { leftBefore } = require('../../../src/utils/dialogue/scenePlay');
const { buildQuestUsage } = require('../../../src/utils/quests/questUsage');
const { memoryReferenceProblems } = require('../../../src/utils/lines/lineProblems');
const { soundFrames } = require('../../../src/utils/dialogue/soundLengths');
const { CONVERSATION_VALIDATOR, CONVERSATION_BLOCK_VALIDATOR, walkConversationBlocks } = require('../../../src/models/entities/conversation');
const { ownStarts } = require('../../../src/utils/memory/sceneStarts');

const is_ = (got: unknown, wanted: unknown) => JSON.stringify(got) === JSON.stringify(wanted);
const C = 'pokemon:chosen', F = 'pokemon:first', PARTY = 'pokemon:party', DOG = 'pokemon:named:7', AWAY = 'pokemon:named:8';
const entry = (uid: number, key: string, label: string) => ({ uid, key, type: 'named', scope: 'global', default: false, label, tags: [], description: '' });
const rows = [entry(7, 'growlithe', 'Growlithe'), entry(8, 'ember', 'Ember')].map((one) => ({ entry: one, name: `camp/${one.label}` }));
const data: any = { ...plain, named: rows, row: (uid: number) => rows.find((one) => one.entry.uid === uid), speakers: [{ key: 'doran', name: 'Doran' }], trainerOptions: [], conversations: [], creatures: ['miltank'] };
const names: any = { data, place: () => 'the gate', extras: cast };
const chip = (one: any) => chipOf({ ids: [one.id], block: one }, names).text;
const gather = (around: any = at(6, 12), more = {}) => block('gather', { around, ...more });
const appear = (who: string, to: any, more = {}) => block('person', { do: 'appear', who, to, ...more });
const gone = (who: string) => block('person', { do: 'disappear', who });

// ---- words --------------------------------------------------------------------------------------------------------------------------------------------------
expect('what steps are called', is_([gather(by('this')), gather(at(1, 1), { fallen: false }), appear(C, at(1, 1)), gone(PARTY), walk(DOG, by('player')), block('sound', { do: 'cry', who: C })].map(chip), ['the party gathers around this person', 'the party gathers at 1, 1, without the fallen', 'the chosen Pokémon appears', 'everybody in the party is gone', 'Growlithe → player', 'cry of the chosen Pokémon']), [gather(by('this')), gather(at(1, 1), { fallen: false }), appear(C, at(1, 1)), gone(PARTY), walk(DOG, by('player')), block('sound', { do: 'cry', who: C })].map(chip));
expect('... played by a fire, "this person" is that', personName('this', { ...names, self: 'the place to rest' }) === 'the place to rest');
const found = (query: string) => findEntries(query, [...STEP_MENU, ...directedEntries(query, names), ...namedEntries(names, {}, [])]).map(({ name }: any) => name);
expect('found in the menu', found('gathers')[0] === 'The party gathers' && found('chosen walks').some((name: string) => name.startsWith('The chosen Pokémon walks')) && found('growlithe hops')[0] === 'Growlithe hops' && found('cry chosen')[0] === 'Cry of the chosen Pokémon' && found('bubble everybody love').length > 0, [found('gathers'), found('chosen walks'), found('growlithe hops'), found('cry chosen')]);
expect('... nobody lets the chosen one "come along" like a person', !found('chosen comes').some((name: string) => /comes along/.test(name)));
const texts = [gather(at(12, 7)), gather(by('this'), { fallen: false }), appear(C, by('player')), gone(PARTY), block('sound', { do: 'cry', who: DOG }), walk(F, { kind: 'behind', who: 'player' }), block('bubble', { who: PARTY, emotion: 'love' })].map(writeCommand);
expect('as text, and back', texts.every((line: string) => !line.startsWith('[block')) && is_(texts.slice(0, 5), ['[gather around 12 12 7]', '[gather around this, not the fallen]', '[appear pokemon:chosen next to player]', '[gone pokemon:party]', '[cry pokemon:named:7]']) && is_(texts.map((line: string) => writeCommand({ ...readCommand(line).block, id: 'x' })), texts), texts);
const lines = [block('line', { speaker: { type: 'pokemon', pokemon: 'chosen' }, text: 1 }), block('line', { speaker: { type: 'pokemon', pokemon: 'named:7' }, text: 2 })];
const script = conversationToScript(lines, { text: (id: number) => ['', 'Woof.', 'Grr: no.'][id], characterName: (symbol: string) => symbol, stateName: () => undefined });
const back: string[] = [];
let blockId = 0;
const read = new ConversationScriptParser({ characters: [], textId: (words: string) => back.push(words) - 1, blockId: () => `r${blockId++}`, states: [] }).parse(script);
expect('what one of them says, as text and back', script === '{chosen}: Woof.\n{named:7}: Grr: no.' && is_(read.map((one: any) => one.speaker), lines.map((one: any) => one.speaker)) && is_(back, ['Woof.', 'Grr: no.']), [script, read, back]);
const fresh = createBlock('gather', new ConversationIds(sceneOf([])), '');
expect('a new one gathers round whoever the scene is about, the fallen too', CONVERSATION_BLOCK_VALIDATOR.safeParse(fresh).success && fresh.around.who === 'this' && fresh.fallen);
expect('a scene saved before P2 is read as it was', !('who' in block('sound', { do: 'cry', creature: 'miltank' })) && !('pokemon' in say().speaker));
expect('how long a cry of one’s own is heard: as the game counts', soundFrames(block('sound', { do: 'cry', who: C })) === 60);

// ---- on the stage ---------------------------------------------------------------------------------------------------------------------------------------------
const mon = (i: number, more = {}) => ({ key: `own:${i}`, name: `P${i}`, sprite: `p${i}`, fallen: false, names: [], party: true, ...more });
const TEAM = [mon(1), mon(2, { fallen: true }), mon(3, { names: [7] }), mon(4), mon(5, { names: [8], party: false })];
const start = (own: any[] = TEAM, chooses: any = () => 'own:3', along: string[] = []) => ({ ...begin(6, 13, along), own, chooses, nameOf: (who: string) => (who.startsWith('pokemon:') ? personName(who, names) : who) });
const play = (steps: any[], from: any = start()) => stageMoments(sceneOf(steps), project, from);
const own = (snap: any) => everyoneAt(snap).filter((one: any) => one.own).map(({ key, x, y }: any) => [key, x, y]);
let steps: any[] = [gather(), appear(C, at(20, 12)), gone(PARTY)];
let told = play(steps);
const after = (i: number) => told.moments.get(steps[i].id).after;
expect('the party gathers: a ring, in the party’s order; one who is away is not among them', is_(own(after(0)), [['own:1', 5, 12], ['own:2', 7, 12], ['own:3', 6, 10], ['own:4', 5, 14]]), own(after(0)));
expect('... they look at the middle', is_(where(after(0), 'own:1'), [5, 12, 6]) && is_(where(after(0), 'own:2'), [7, 12, 4]), [where(after(0), 'own:1'), where(after(0), 'own:2')]);
expect('before anybody was chosen the first stands for the chosen one; then all are gone at once', is_(where(after(1), 'own:1'), [20, 12, 2]) && own(after(2)).length === 0);
const choose = block('choose_pokemon', { fallen: true });
steps = [gather(), choose, walk(C, by('player')), appear(DOG, at(20, 12)), say()];
told = play(steps);
expect('the chosen one and the one with a name are the same body', after(2).chosen === 'own:3' && told.moments.get(steps[2].id).who === 'own:3' && is_(where(after(3), 'own:3')?.slice(0, 2), [20, 12]) && own(after(3)).length === 4, [own(after(3))]);
expect('what a click on one of them means', callOf(after(3), 'own:3', 'doran') === C && callOf(after(3), 'own:1', 'doran') === F && callOf(after(3), 'own:4', 'doran') === undefined && callOf(after(0), 'own:3', 'doran') === DOG);
steps = [walk(C, at(1, 1)), gone(PARTY), appear(PARTY, at(2, 12)), gather(at(2, 2, 13)), appear(AWAY, at(8, 12)), appear('pokemon:named:9', at(9, 12)), gather(at(26, 2))];
told = play(steps);
const problem = (i: number) => told.moments.get(steps[i].id).problem ?? '';
expect('said on the stage: not brought in, nobody there, the whole party on one tile, another map, no room', /not in the picture/.test(problem(0)) && /Nobody of the party/.test(problem(1)) && /party gathers/.test(problem(2)) && /not on the map/.test(problem(3)) && !problem(4) && /room for nobody/.test(problem(6)), [0, 1, 2, 3, 4, 5, 6].map(problem));
expect('one who is away can be shown; a name nobody knows of stands there by its name', is_(own(after(5)).map(([key]: any) => key), ['own:5', 'own:name9']));
steps = [gather(), block('turn', { who: PARTY, look: { direction: 8 } }), block('go_to', { to: at(5, 5, 13).at }), gather(at(5, 5, 13)), say()];
told = play(steps);
expect('all of them look up; on another map they gather again', own(after(1)).every(([key]: any) => where(after(1), key)?.[2] === 8) && own(after(2)).length === 0 && own(after(3)).length === 4);
told = play([steps[0], steps[4]]);
const film = stageTimeline(told, () => 'Words.');
expect('four come out in as many moments as in the game', Math.abs(film.entries[0].until - film.entries[0].at - (8 * 3 + 12) / 60) < 0.001, film.entries[0]);
const known = (specie: string, more = {}) => ({ specie, form: 0, level: 5, moves: [], item: '', health: 'unhurt', friendship: 70, met: { how: '' }, lived: [], counts: {}, values: {}, names: [], where: 'party', ...more });
const staged = ownOnStage(project, [known('miltank', { health: 'fallen', names: [7] }), known('miltank', { where: 'away', names: [8] })], (specie: string) => specie.toUpperCase());
expect('the party of a checkpoint with its pictures; without one six numbers', staged[0].sprite === '241' && staged[0].fallen && staged[0].name === 'MILTANK' && !staged[1].party && is_(ownOnStage(project, undefined, String).map(({ name }: any) => name), ['1', '2', '3', '4', '5', '6']));
steps = [gather(), walk(F, at(1, 12)), say()];
expect('"Play from here" brings them in first', is_(leftBefore(steps, steps[2].id, {}).stage.map(({ kind }: any) => kind), ['gather', 'walk']));

// ---- what the author is told ------------------------------------------------------------------------------------------------------------------------------------
const world = { camp: { klass: 'StateGroup', id: 1, dbSymbol: 'camp', path: 'camp', description: '', entries: rows.map((row) => row.entry) } };
const said = (blocks: any[], more: any = {}, around: any = {}) => conversationProblems(sceneOf(blocks, { cast: undefined, ...more }), project.characters, (id: number) => (id === 2 ? 'Hello, {chosen}.' : 'Words.'), { ...project, worldStates: world, nameOf: (who: string) => personName(who, names), ...around }).map(({ text }: any) => text);
expect('nothing brought it in', said([walk(F, at(1, 12))]).some((text: string) => /“appears” or “The party gathers”/.test(text)) && !said([gather(), walk(F, at(1, 12))]).length && !said([appear(F, at(1, 12)), walk(DOG, at(1, 12))]).length, said([gather(), walk(F, at(1, 12))]));
expect('... nor after all of them left', said([gather(), gone(PARTY), block('hop', { who: PARTY })]).length === 1);
expect('the whole party cannot walk; a place has to be picked; little room', said([gather(), walk(PARTY, at(1, 12))]).some((text: string) => /whole party/.test(text)) && said([gather(null)]).includes('Choose where the party gathers.') && /only 3/.test(said([gather(at(4, 5))]).join()) && said([gather(at(26, 2))]).some((text: string) => /Nobody can stand around/.test(text)), [said([gather(at(26, 2))])]);
expect('a name that does not exist', said([appear('pokemon:named:99', at(1, 12))]).some((text: string) => /does not exist/.test(text)) && memoryReferenceProblems([appear('pokemon:named:99', at(1, 12))], { ...data, speakers: [], maps: [], places: [] }).length === 1);
const ask = (around: any) => said([gather(), walk(C, by('player'))], { dbSymbol: 'morning' }, around).some((text: string) => /chosen Pokémon, but nothing/.test(text));
const resting = (before: string) => ({ map012: { ...project.eventPlacements.map012, placements: [{ uid: 1, x: 1, y: 1, behaviours: [{ kind: 'rest', before, after: 'morning' }] }] } });
const morning = { morning: sceneOf([]), evening: sceneOf([choose], { dbSymbol: 'evening' }), dull: sceneOf([say()], { dbSymbol: 'dull' }) };
expect('about the chosen one, and nothing chooses one: told. After a night with a scene in which one was chosen: not', ask({ conversations: morning }) && ask({ conversations: morning, eventPlacements: resting('dull') }) && !ask({ conversations: morning, eventPlacements: resting('evening') }));
const usage = buildQuestUsage({ events: {}, conversations: { ab: sceneOf([appear(DOG, at(1, 12)), lines[1]], { dbSymbol: 'ab' }) }, characters: {}, quests: {} });
expect('a name knows the scenes that show it, and is asked about by nobody for that', usage.byUid.get(7)?.length === 2 && usage.byUid.get(7).every((use: any) => use.shown && use.what === undefined));
const begins = (uid: number, scene: string, more = {}) => ({ uid, key: `s${uid}`, type: 'situation', scene, when: { all: [] }, then: [], ...more });
const groups: any = { scene_starts: { dbSymbol: 'scene_starts', path: 'scene_starts', entries: [begins(1, 'a'), begins(2, 'b'), begins(3, 'a', { then: [{ kind: 'money', amount: 1 }] }), begins(4, 'a')] }, other: { dbSymbol: 'other', path: 'other', entries: [begins(5, 'a')] } };
expect('what only starts a scene goes along with it, nothing else', is_(ownStarts(groups, ['a'], (uid: number) => uid === 4), [1]));

// ---- an evening at the fire -------------------------------------------------------------------------------------------------------------------------------------------
const ids = new ConversationIds(CONVERSATION_VALIDATOR.parse({ klass: 'Conversation', id: 1, dbSymbol: 'evening_at_the_fire', csvFileId: 600000 }));
const evening = eveningBlocks(ids, 31);
const whole = { ...ids.conversation, blocks: evening };
const seen: string[] = [];
walkConversationBlocks(evening, (one: any) => seen.push(one.kind));
expect('the example evening is an ordinary scene', CONVERSATION_VALIDATOR.safeParse(whole).success && is_(seen.slice(0, 5), ['effects', 'gather', 'line', 'choice', 'choose_pokemon']) && new Set(seen).size === 8, seen);
const all = new Map<number, string>(ids.texts);
const wrong = conversationProblems(whole, {}, (id: number) => all.get(id) ?? '', { ...project, conversations: { evening_at_the_fire: whole }, worldStates: world });
expect('... with nothing wrong', wrong.length === 0, wrong);

// ---- the same as the game -----------------------------------------------------------------------------------------------------------------------------------------
let seed = Number(process.env.SEED ?? 2027);
const random = (count: number) => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor((seed / 2147483648) * count); };
const any = <T,>(list: T[]) => list[random(list.length)];
const OWN = [C, F, DOG, AWAY], PEOPLE = ['doran', 'lyra', 'player', '@sailor', '+guard'];
const anywhere = () => at(random(25), 11 + random(5));
const somebody = () => any([...OWN, ...OWN, ...PEOPLE]);
const step = (): any[] => {
  switch (random(13)) {
    case 0: case 1: case 2: return [gather(any([anywhere(), anywhere(), at(random(30), random(16)), by(any(PEOPLE)), by(any(OWN))]), { fallen: random(3) > 0 }), block('wait', { seconds: 1 })];
    case 3: case 4: return [appear(any(OWN), any([anywhere(), by(any(PEOPLE)), by(any(OWN), 'front')]), { direction: any([0, 2, 4, 6, 8]) })];
    case 5: return [gone(any([...OWN, PARTY]))];
    case 6: return [block('turn', { who: any([...OWN, PARTY, '*']), look: any([{ direction: any([2, 4, 6, 8]) }, { who: somebody(), away: random(2) === 0 }]), keep: random(2) === 0 })];
    case 7: return [block('camera', { do: any(['go', 'follow']), to: by(any(OWN)), seconds: 0 })];
    case 8: return [walk(any(OWN), { kind: 'behind', who: somebody() }, { wait: false }), block('wait', { seconds: 12 })];
    case 9: return [block('go_to', { to: { ...anywhere().at, direction: any([0, 2, 4]) } })];
    case 10: return [block('choose_pokemon', { fallen: true })];
    case 11: return [walk(any(PEOPLE), any([anywhere(), by(any(OWN))]))];
    default: return [walk(any(OWN), any([anywhere(), by(somebody()), by(somebody(), 'front'), { kind: 'steps', direction: any([2, 4, 6, 8]), count: 1 + random(4) }, OUT]), { pace: any(['walk', 'run']) })];
  }
};
const scenes = Array.from({ length: 200 }, (_, i) => {
  const blocks: any[] = [];
  const marks: string[] = [];
  Array.from({ length: 2 + random(6) }).forEach(() => { const mark = say(); blocks.push(...step(), block('wait', { seconds: 1 }), mark); marks.push(mark.id); });
  blocks.unshift(block('choose_pokemon', { fallen: true })); // (until somebody is chosen Studio shows the first one; the game leaves such a step out)
  const choices = new Map<string, string>();
  blocks.forEach((one) => one.kind === 'choose_pokemon' && choices.set(one.id, any(['own:1', 'own:2', 'own:3', 'own:4'])));
  const story = play(blocks, { ...start(TEAM, (one: any) => choices.get(one.id)), ...begin(12, 12), own: TEAM, chooses: (one: any) => choices.get(one.id) });
  const shown = marks.map((id) => {
    const snap = story.moments.get(id).after;
    return { camera: (({ x, y }) => [x, y])(lookedAt(snap)), people: everyoneAt(snap).map(({ key, x, y, direction }: any) => [key, x, y, direction]).sort((a: any, b: any) => (a[0] < b[0] ? -1 : 1)) };
  });
  return { name: `own${i}`, blocks: [...blocks, say()], choices: [...choices.values()], seen: shown };
});
const withThem = scenes.filter(({ seen: all_ }) => all_.some(({ people }: any) => people.some(([key]: any) => key.startsWith('own:')))).length;
expect('200 random scenes with the party, most show somebody of it', withThem > 120, withThem);
if (process.env.VERDIA_EXPORT) {
  fs.mkdirSync(process.env.VERDIA_EXPORT, { recursive: true });
  fs.writeFileSync(path.join(process.env.VERDIA_EXPORT, 'own.json'), JSON.stringify({ cast, scenes, ground: YARD, team: TEAM, evening: whole, eveningTexts: ids.texts }));
}
