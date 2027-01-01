// Asking about a Pokémon (P1.2) in a simulated browser: the question in a When, "the chosen one", values kept for each Pokémon, the party of a checkpoint with a story,
// problems, used by, "As if". 400 random questions are answered here and exported (asking.json): custom/tests/world/world_asking_test.rb asks the game the same.
import React from 'react';
import fs from 'fs';
import { JSDOM } from 'jsdom';
const dom = new JSDOM('<div id="root"></div>', { pretendToBeVisual: true });
(global as any).window = dom.window; (global as any).document = dom.window.document;
(global as any).HTMLElement = dom.window.HTMLElement; (global as any).ResizeObserver = class { observe() {} disconnect() {} };
(global as any).IS_REACT_ACT_ENVIRONMENT = true;
(window as any).confirm = () => true; (window as any).verdiaConfirm = () => true;
(window as any).api = {};
const errors: string[] = [];
console.error = (...a: any[]) => { if (!String(a[0]).includes('ReactDOMTestUtils.act')) errors.push(String(a[0]).slice(0, 300) + ' ' + String(a[1] ?? '').slice(0, 200)); };
// eslint-disable-next-line
const { createRoot } = require('react-dom/client'); const { act } = require('react-dom/test-utils');
const { ThemeProvider } = require('styled-components'); const theme = require('../../../src/AppTheme').default;
const { setTestState, getTestState } = require('./world_stub');
const { MemoryRouter } = require('react-router-dom');
const { MemoryPage } = require('../../../src/views/pages/world/Memory.page');
const { ConditionEditor, conditionProblems } = require('../../../src/views/components/worldLogic/ConditionEditor');
const { EffectEditor } = require('../../../src/views/components/worldLogic/EffectEditor');
const { NobodyChosen } = require('../../../src/views/components/worldLogic/PokemonQuestion');
const { PartyEditor } = require('../../../src/views/components/checkpoints/PartyEditor');
const { WorldShell } = require('../../../src/views/components/worldLogic/WorldShell');
const { useWorldLogicData, buildLists, buildMemoryNames } = require('../../../src/views/components/worldLogic/worldLogicData');
const { SavingMap, SavingTextMap } = require('../../../src/utils/SavingUtils');
const { buildQuestUsage } = require('../../../src/utils/quests/questUsage');
const { memoryProblems } = require('../../../src/utils/memory/memoryProblems');
const { lineProblems, memoryReferenceProblems } = require('../../../src/utils/lines/lineProblems');
const { conversationProblems } = require('../../../src/utils/dialogue/conversationProblems');
const { describeCondition, describeEffect } = require('../../../src/views/components/world/event/commands/world/worldCommandSummary');
const { answerIn, collectFacts, factId } = require('../../../src/utils/lines/situation');
const { canBeSet, describeFacts, leafOf, settledFacts, situationFor, startOf } = require('../../../src/utils/checkpoints/checkpointFacts');
const { sameCondition, situationProblem } = require('../../../src/utils/memory/situations');
const { CONDITION_VALIDATOR, EFFECT_LIST_VALIDATOR } = require('../../../src/models/entities/worldLogic');
const { STATE_GROUP_VALIDATOR } = require('../../../src/models/entities/worldState');
const { CHECKPOINT_VALIDATOR, newPartyMember } = require('../../../src/models/entities/checkpoint');
const { CONVERSATION_BLOCK_VALIDATOR } = require('../../../src/models/entities/conversation');
const { LINE_VALIDATOR } = require('../../../src/models/entities/line');
const A = require('../../../src/models/entities/pokemonAsk');

const expect = (label: string, ok: boolean) => console.log(ok ? 'PASS' : 'FAIL', label);
const speaker = (id: number, symbol: string, lines: object[] = []) => ({ klass: 'Character', id, dbSymbol: symbol, csvFileId: 700000 + id, lines, places: [], behaviours: [], portraits: [], tags: [] });
const species = (id: number, dbSymbol: string, type1: string, evolutions: string[], moves: string[]) => ({
  klass: 'Specie', id, dbSymbol, forms: [{ form: 0, type1, type2: '__undef__', baseLoyalty: 70, evolutions: evolutions.map((one) => ({ dbSymbol: one, form: 0, conditions: [] })), moveSet: moves.map((move) => ({ klass: 'LevelLearnableMove', move, level: 1 })) }],
});
const named = (names: string[]) => Object.fromEntries(names.map((name, id) => [name, { id, dbSymbol: name }]));
// as in a real project: the name of a type is not at its id (fire: id 2, text 1)
const TYPES = Object.fromEntries(['normal', 'fire', 'water'].map((name, i) => [name, { klass: 'Type', id: i + 1, dbSymbol: name, textId: i }]));
const words = (...rows: string[]) => [['en'], ...rows.map((row) => [row])];
const own = (uid: number, key: string, type: string, start: unknown, more = {}) => ({ uid, key, type, scope: 'pokemon', default: start, description: '', tags: [], label: key, ...more });
const TEXTS = ['Hemlock', '', '', '', '', '', '', '', '', '', 'That {chosen} of yours. I heard you carried it home half dead.', 'Hello.'];
setTestState({
  projectPath: '/project',
  projectConfig: { language_config: { defaultLanguage: 'en' } }, projectStudio: { languagesTranslation: [{ code: 'en' }] },
  projectText: { 700001: words(...TEXTS), 700002: words('Vex'), 700003: words('Maren'), 700004: words('Doran'), 760000: words('Trusts people', 'Wary of people'), 100000: words('?', 'Magikarp', 'Gyarados', 'Machop', 'Machoke', 'Machamp', 'Growlithe'), 100003: words('Normal', 'Fire', 'Water'), 100010: words('Oars-Rest', 'The camp') },
  textVersion: 0, savingText: new SavingTextMap(),
  projectData: {
    characters: { hemlock: speaker(1, 'hemlock'), vex: speaker(2, 'vex'), maren: speaker(3, 'maren'), doran: speaker(4, 'doran') }, characterTypes: {}, conversations: {}, quests: {}, events: {}, eventPlacements: {}, shops: {}, items: named(['oran_berry', 'poke_ball']), maps: {}, trainers: {},
    moves: named(['tackle', 'splash', 'strength']), types: TYPES, zones: named(['zone_0', 'zone_1']),
    pokemon: {
      magikarp: species(1, 'magikarp', 'water', ['gyarados'], ['tackle', 'splash']), gyarados: species(2, 'gyarados', 'water', [], ['tackle']), machop: species(3, 'machop', 'normal', ['machoke'], ['tackle']),
      machoke: species(4, 'machoke', 'normal', ['machamp'], ['tackle']), machamp: species(5, 'machamp', 'normal', [], ['tackle']), growlithe: species(6, 'growlithe', 'fire', [], ['tackle']),
    },
    worldStates: {
      mem: {
        klass: 'StateGroup', id: 1, dbSymbol: 'mem', path: '', description: '',
        entries: [
          { uid: 1, key: 'burned', type: 'moment', scope: 'global', default: false, description: '', tags: [], label: 'The night the camp burned', moment: { text: null, see: true } },
          own(3, 'fed', 'flag', false), own(4, 'mood', 'choice', 0, { choices: ['calm', 'angry', 'sad'] }),
          { uid: 7, key: 'paid', type: 'flag', scope: 'global', switchId: 300, default: false, description: '', tags: [], label: 'Paid' },
        ],
      },
    },
  },
  worldStateIds: { nextUid: 20, nextSwitch: 301, nextVariable: 101, nextText: 2 },
  savingWorldStateIds: false, savingData: new SavingMap(), selectedDataIdentifier: {},
});
const root$ = () => document.getElementById('root')!;
const button = (label: string, at = 0) => [...document.querySelectorAll('button')].filter((b) => (b.textContent ?? '').trim().startsWith(label))[at] as HTMLElement | undefined;
const fields = (label: string) => [...document.querySelectorAll(`[aria-label="${label}"]`)] as (HTMLInputElement | HTMLSelectElement)[];
const field = (label: string, at = 0) => fields(label)[at] ?? null;
const text = () => root$().textContent ?? '';
const click = async (el: Element | null | undefined) => act(async () => { (el as HTMLElement).dispatchEvent(new window.MouseEvent('click', { bubbles: true })); });
const type = async (el: Element | null, value: string, leave = true) => act(async () => {
  const proto = el instanceof window.HTMLSelectElement ? window.HTMLSelectElement.prototype : window.HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, 'value')!.set!.call(el, value);
  el!.dispatchEvent(new window.Event(el instanceof window.HTMLSelectElement ? 'change' : 'input', { bubbles: true }));
  if (leave && !(el instanceof window.HTMLSelectElement)) el!.dispatchEvent(new window.FocusEvent('focusout', { bubbles: true }));
});
const pickMemory = async (name: string) => click([...document.querySelectorAll('[role="option"]')].find((el) => el.textContent?.includes(name)));
const entries = () => Object.values(getTestState().projectData.worldStates).flatMap((group: any) => group.entries) as any[];

let when: any;
const When = ({ start, nobody }: { start: any; nobody?: boolean }) => {
  const [value, setValue] = React.useState(start);
  when = value;
  const editor = <ConditionEditor value={value} onChange={setValue} data={useWorldLogicData()} />;
  return nobody ? <NobodyChosen.Provider value>{editor}</NobodyChosen.Provider> : editor;
};
let effects: any[] = [];
const Then = ({ start }: { start: any[] }) => {
  const [value, setValue] = React.useState(start);
  effects = value;
  return <EffectEditor value={value} onChange={setValue} data={useWorldLogicData()} />;
};
let party: any[] = [];
const Party = ({ start }: { start: any[] }) => {
  const [value, setValue] = React.useState(start);
  party = value;
  return <PartyEditor party={value} onChange={setValue} data={useWorldLogicData()} />;
};

// a steady kind of chance: the same questions every time
let seed = 11;
const rnd = (n: number) => ((seed = (seed * 1103515245 + 12345) % 2147483648), Math.floor((seed / 2147483648) * n));
const one = <T,>(list: readonly T[]): T => list[rnd(list.length)];
const SPECIES = ['magikarp', 'gyarados', 'machop', 'machoke', 'machamp', 'growlithe'];
const PEOPLE = ['vex', 'maren', 'doran'];

(async () => {
  try {
    const root = createRoot(root$());
    const show = async (node: React.ReactNode) => act(async () => root.render(<ThemeProvider theme={theme}><MemoryRouter>{node}</MemoryRouter></ThemeProvider>));
    const read = () => {
      const { projectData, projectText, worldStateIds } = getTestState();
      return { ...buildLists(projectData), ...buildMemoryNames(projectData, projectText, 'en'), notNoted: worldStateIds.moments?.off };
    };

    // ---- values each Pokémon has for itself: World › Memory › Pokémon ---------------------------------------------------------------------------------------
    await show(<MemoryPage />);
    await click(button('Pokémon'));
    expect('the folder Pokémon lists moments and what is kept for each', text().includes('The night the camp burned') && text().includes('mood') && text().includes('fed'));
    await type(field('New name'), 'Wary', false);
    expect('a moment or a value can be made there', !!button('＋ moment') && !!button('＋ meter') && !!button('＋ yes / no'));
    await click(button('＋ meter'));
    const wary = entries().find(({ label }) => label === 'Wary');
    expect('a meter kept for each Pokémon: no switch, no variable, still under Pokémon', wary?.scope === 'pokemon' && !!wary.meter && wary.variableId === undefined && (field('Kept') as HTMLSelectElement)?.value === 'pokemon' && !!field('New name'));
    expect('no change per day is offered', !field('Each day') && !text().includes('it goes up'));
    await click(button('＋ Band'));
    await click(button('＋ Band'));
    await type(field('Name of the band', 0), 'Trusts people');
    await type(field('Name of the band', 1), 'Wary of people');
    await type(field('Kept'), 'global');
    expect('kept once for the game: it goes over to the meters, and a day can change it', entries().find(({ uid }) => uid === wary.uid).variableId !== undefined && !!field('Each day') && (button('Meters') as HTMLButtonElement).disabled);
    await type(field('Each day'), 'up');
    await type(field('Kept'), 'pokemon');
    const kept = entries().find(({ uid }) => uid === wary.uid);
    expect('and back: the change per day goes', kept.meter.daily === null && kept.variableId === undefined && (button('Pokémon') as HTMLButtonElement).disabled && STATE_GROUP_VALIDATOR.array().safeParse(Object.values(getTestState().projectData.worldStates)).success);
    const [low, high] = [...kept.meter.bands].sort((a: any, b: any) => a.from - b.from);

    // ---- the question -------------------------------------------------------------------------------------------------------------------------------------------
    await show(<WorldShell><When start={{ all: [] }} /></WorldShell>);
    await type(field('Add condition'), 'pokemon');
    expect('a new question: one in the party, of a species that is not picked yet', when.all[0].who === 'one' && when.all[0].asks[0].ask === 'species' && text().includes('pick a Pokémon'));
    await type(field('Pokémon'), 'magikarp');
    await click(document.querySelector('[aria-label="What is asked about it"] input[type="checkbox"]'));
    await type(field('Ask more about it'), 'met_state');
    await type(field('How hurt'), 'barely');
    const karp = when;
    expect('Magikarp or what it evolves into, barely alive when caught', JSON.stringify(karp.all[0].asks) === JSON.stringify([{ ask: 'species', pokemon: 'magikarp', family: true }, { ask: 'met_state', is: 'barely' }]) && !conditionProblems(karp).length);
    expect(`in words: ${describeCondition(karp, read())}`, describeCondition(karp, read()) === 'one in the party is Magikarp or what it evolves into and was barely alive when it was caught');
    expect('the chosen one is explained and offered', text().includes('{chosen} in texts is its name') && [...(field('Which Pokémon') as HTMLSelectElement).options].some(({ value }) => value === 'chosen'));
    for (const kind of ['type', 'level', 'move', 'item', 'health', 'friendship', 'met', 'met_at', 'met_from', 'lived', 'used', 'days', 'state']) await type(field('Ask more about it'), kind);
    expect('every kind of row can be added', document.querySelectorAll('[data-ask]').length === 15 && CONDITION_VALIDATOR.safeParse(when).success);
    expect('what is missing in them is told', ['pick a type', 'pick a move', 'pick where', 'pick from whom', 'pick what is kept'].every((problem) => conditionProblems(when).some((one: string) => one.includes(problem))));
    const row = (kind: string) => document.querySelector(`[data-ask="${kind}"]`)!;
    const inRow = (kind: string, label: string) => row(kind).querySelector(`[aria-label="${label}"]`);
    await type(inRow('move', 'Move'), 'strength');
    await type(inRow('move', 'Is it so'), 'no');
    await type(inRow('lived', 'Which moment'), 'own');
    await click([...row('lived').querySelectorAll('button')].find((b) => b.textContent?.includes('pick from Memory')));
    await pickMemory('The night the camp burned');
    await click([...row('state').querySelectorAll('button')].find((b) => b.textContent?.includes('ick from Memory')));
    expect('a value of its own: only what is kept for each Pokémon', [...document.querySelectorAll('[role="option"]')].map((el) => el.textContent).join().includes('mood') && ![...document.querySelectorAll('[role="option"]')].some((el) => el.textContent?.includes('Paid')));
    await pickMemory('Wary');
    await type(inRow('state', 'Comparison'), 'band_ge');
    await type(inRow('state', 'Band'), high.key);
    const asks = when.all[0].asks;
    expect('a move it does not know, a moment of the author\'s, a band', asks.find((ask: any) => ask.ask === 'move').no === true && asks.find((ask: any) => ask.ask === 'lived').moment === 1 && JSON.stringify(asks.find((ask: any) => ask.ask === 'state')) === JSON.stringify({ ask: 'state', uid: wary.uid, op: 'band_ge', value: high.key }));
    await type(inRow('lived', 'Which moment'), 'fell');
    await type(inRow('lived', 'Whom it fought'), 'vex');
    expect('fell to Vex', describeCondition(when, read()).includes('fell to Vex') && describeCondition(when, read()).includes('does not know strength') && describeCondition(when, read()).includes('“Wary” is at least Wary of people'));
    await click(row('type').querySelector('[title="Do not ask this"]'));
    expect('a row can be taken away', !document.querySelector('[data-ask="type"]') && when.all[0].asks.length === 14);
    await show(<WorldShell><When key="s" nobody start={{ all: [karp.all[0]] }} /></WorldShell>);
    expect('in a situation the chosen one is not offered', ![...(field('Which Pokémon') as HTMLSelectElement).options].some(({ value }) => value === 'chosen'));
    const chosen = (...rows: any[]) => ({ kind: 'pokemon', who: 'chosen', asks: rows });
    expect('... and told when it is there', !!situationProblem(chosen({ ask: 'health', is: 'hurt' }), read()) && !situationProblem(karp, read()));

    // ---- questions of before --------------------------------------------------------------------------------------------------------------------------------------
    const old = { kind: 'pokemon', pokemon: 'magikarp' };
    const same = { kind: 'pokemon', who: 'one', asks: [{ ask: 'species', pokemon: 'magikarp' }] };
    expect('"in the party" as it was saved before is the same question', CONDITION_VALIDATOR.safeParse(old).success && factId(old) === 'pokemon:magikarp:' && factId(same) === factId(old) && sameCondition(old, same) && describeCondition(same, read()) === 'has magikarp');
    await show(<WorldShell><When key="o" start={old} /></WorldShell>);
    expect('it opens in the new form and is not changed by looking', (field('Pokémon') as HTMLSelectElement).value === 'magikarp' && when === old);
    await type(field('Is it so'), 'no');
    expect('changed: saved the new way', when.asks[0].no === true && when.pokemon === undefined && factId(when).startsWith('asked:'));
    expect('NOT in words', describeCondition({ not: karp.all[0] }, read()).startsWith('nobody in the party is Magikarp'));
    const problems = (...rows: any[]) => conditionProblems({ kind: 'pokemon', who: 'one', asks: rows }).length;
    expect('what no Pokémon can be is told', problems({ ask: 'species', pokemon: 'machop' }, { ask: 'species', pokemon: 'magikarp' }) === 1 && problems({ ask: 'met', how: 'caught' }, { ask: 'met', how: 'given' }) === 1 && problems({ ask: 'health', is: 'fallen' }, { ask: 'health', is: 'hurt' }) === 1 && !problems({ ask: 'health', is: 'badly' }, { ask: 'health', is: 'hurt' }));

    // ---- the chosen one -------------------------------------------------------------------------------------------------------------------------------------------------
    await show(<WorldShell><Then start={[]} /></WorldShell>);
    await type(field('Add effect'), 'moment');
    await type(field('Who remembers it'), 'chosen');
    await click(button('⚠ pick from Memory'));
    await pickMemory('The night the camp burned');
    await type(field('Add effect'), 'add_state');
    await click(document.querySelectorAll('[title="Pick from Memory"]')[1]);
    await pickMemory('Wary');
    await type(field('Amount (negative removes)'), '5');
    expect('a change of a value: of the chosen one, unless said otherwise', effects[1].owner === undefined && [...(field('Owner') as HTMLSelectElement).options].map(({ textContent }) => textContent).join() === 'the chosen one,everybody in the party,the first in the party');
    const then = JSON.parse(JSON.stringify(effects));
    expect(`in words: ${then.map((effect: any) => describeEffect(effect, read())).join('; ')}`, then.map((effect: any) => describeEffect(effect, read())).join('; ') === 'the chosen one will remember “The night the camp burned”; Wary of the chosen one + 5' && EFFECT_LIST_VALIDATOR.safeParse(then).success);
    await type(field('Owner'), 'party');
    expect('everybody', effects[1].owner === 'party' && describeEffect(effects[1], read()) === 'Wary of everybody in the party + 5');
    const line = (more: object) => LINE_VALIDATOR.parse({ key: 1, kind: 'talk', text: 10, emotion: '', when: karp, then, owner: null, scene: null, repeat: 'always', priority: 'first', wordings: [], ...more });
    const about = (one: any, conversations = {}) => {
      const { projectData, projectText } = getTestState();
      return lineProblems(speaker(1, 'hemlock', [one]), { data: read(), quests: {}, characters: projectData.characters, conversations, text: (id: number) => projectText[700001][id + 1]?.[0] ?? '' }).filter(({ key, level }: any) => key && level === 'warning').map(({ text: words }: any) => words);
    };
    expect(`a line that asks for one: nothing wrong ${about(line({})).join('|')}`, !about(line({})).length);
    expect('{chosen} without a question that finds one', about(line({ when: null, then: [] }))[0]?.startsWith('It says {chosen}'));
    expect('NOT and "everybody" find nobody', about(line({ when: { not: karp }, then: [] })).length === 1 && about(line({ when: { kind: 'pokemon', who: 'all', asks: [] }, then: [] })).length === 1);
    expect('one of several ways finds none: told as well', about(line({ when: { any: [karp, { kind: 'state', uid: 7, op: 'is', value: true }] }, then: [] })).length === 1 && !about(line({ when: { any: [karp, same] }, then: [] })).length);
    expect('a Then about nobody', about(line({ text: 11, when: null }))[0]?.startsWith('Its Then is about the chosen Pokémon'));
    expect('a When that asks for the chosen one only', about(line({ text: 11, then: [], when: chosen() }))[0]?.startsWith('Never said'));
    const said = CONVERSATION_BLOCK_VALIDATOR.parse({ id: 'a', kind: 'line', speaker: { type: 'narrator' }, text: 10, effects: [] });
    const scene = { klass: 'Conversation', id: 1, dbSymbol: 'home', csvFileId: 700001, tags: [], character: null, blocks: [said], cast: [] };
    const inScene = (characters: object, conversations = { home: scene }) => conversationProblems(scene, characters, (id: number) => TEXTS[id], { conversations, worldStates: getTestState().projectData.worldStates }).filter(({ text: words }: any) => words.includes('chosen Pokémon')).length;
    expect('a scene about the chosen one: told while nothing that plays it asks for one', inScene({}) === 1 && inScene({ hemlock: speaker(1, 'hemlock', [line({ scene: { conversation: 'home' } })]) }) === 0 && inScene({ hemlock: speaker(1, 'hemlock', [line({ when: null, scene: { conversation: 'home' } })]) }) === 1);

    // ---- used by, problems of Memory, what is gone -----------------------------------------------------------------------------------------------------------------------------
    const lived = { kind: 'pokemon', who: 'one', asks: [{ ask: 'lived', moment: 1 }, { ask: 'state', uid: wary.uid, op: 'band_ge', value: high.key }] };
    const usageOf = (...lines: any[]) => buildQuestUsage({ ...getTestState().projectData, characters: { hemlock: speaker(1, 'hemlock', lines) } });
    const both = usageOf(line({ when: lived }));
    expect('used by: what a question about a Pokémon reads', both.byUid.get(1)!.map(({ kind }: any) => kind).sort().join() === 'changes,reads' && describeCondition(both.byUid.get(wary.uid)!.find(({ kind }: any) => kind === 'reads').what, read()) === 'Wary is at least Wary of people');
    const report = (usage: any, uid: number) => memoryProblems({ data: read(), groups: getTestState().projectData.worldStates, quests: {}, usage, shownInTexts: new Set(), text: () => '' }).filter((problem: any) => problem.uid === uid);
    expect('a moment that is asked for but never given is a warning', report(usageOf(line({ when: lived, then: [] })), 1).some(({ level, text: words }: any) => level === 'warning' && words.startsWith('Something asks for it')) && !report(both, 1).length);
    expect('a band nobody asks about is still pointed out', report(both, wary.uid).some(({ text: words }: any) => words.includes('Nothing reacts to Trusts people')));
    const gone = memoryReferenceProblems([{ kind: 'pokemon', who: 'one', asks: [{ ask: 'species', pokemon: 'missingno' }, { ask: 'lived', moment: 99 }, { ask: 'state', uid: 99, op: 'is', value: true }, { ask: 'met_from', who: 'ghost' }, { ask: 'move', move: 'gone' }, { ask: 'met_at', place: 'atlantis' }, { ask: 'state', uid: 7, op: 'is', value: true }] }], read());
    expect(`what is gone is told (${gone.length})`, gone.length === 7);
    expect('a kind the game does not note any more', memoryReferenceProblems([{ kind: 'pokemon', asks: [{ ask: 'lived', moment: 'beat' }] }], { ...read(), notNoted: ['person'] })[0]?.includes('does not note it'));
    expect('a value kept for each Pokémon, asked without one', memoryReferenceProblems([{ kind: 'state', uid: wary.uid, op: 'eq', value: 1 }], read())[0]?.includes('ask “A Pokémon…” about it'));

    // ---- "As if", checkpoints ---------------------------------------------------------------------------------------------------------------------------------------------------------
    const data = read();
    const facts = collectFacts([karp, lived], data, {});
    expect('each question is one line to switch', facts.length === 2 && facts.every(({ control }: any) => control.type === 'yes_no') && facts.some(({ label }: any) => label.includes('barely alive')));
    expect('switched on, the When holds', !answerIn({}, facts, data)(karp) && answerIn({ [factId(karp.all[0])]: true }, facts, data)(karp));
    expect('its id is the question itself', JSON.stringify(leafOf(factId(karp.all[0]))) === JSON.stringify({ kind: 'pokemon', who: 'one', asks: karp.all[0].asks }) && describeFacts([factId(karp.all[0])], data, {})[0].label === facts.find(({ id }: any) => id === factId(karp.all[0])).label);
    expect('the chosen one cannot be set', !canBeSet(factId(chosen({ ask: 'health', is: 'hurt' }))) && canBeSet(factId(karp.all[0])) && leafOf('asked:{broken') === undefined);
    await show(<WorldShell><Party start={[newPartyMember('magikarp', 12)]} /></WorldShell>);
    await click(button('＋ its story'));
    await type(field('Say something of it'), 'met_state');
    await type(field('How hurt'), 'barely');
    await type(field('Say something of it'), 'used');
    await type(field('How many'), '3');
    expect('a story is said, not asked: no comparison, no "not"', !field('Comparison') && !field('Is it so') && JSON.stringify(party[0].story) === JSON.stringify([{ ask: 'met_state', is: 'barely' }, { ask: 'used', count: 'fell', op: 'eq', value: 3 }]));
    await type(field('Nickname'), 'Splash');
    await type(field('Say something of it'), 'state');
    await click(document.querySelector('[data-ask="state"] button'));
    await pickMemory('Wary');
    expect('a value in its story: a band', party[0].story[2].op === 'band_is' && [...(document.querySelector('[data-ask="state"] [aria-label="Comparison"]') as HTMLSelectElement).options].length === 1);
    await type(document.querySelector('[data-ask="state"] [aria-label="Band"]'), low.key);
    const story = JSON.parse(JSON.stringify(party));
    const checkpoint = CHECKPOINT_VALIDATOR.parse({ klass: 'Checkpoint', dbSymbol: 'c', party: story });
    expect('a checkpoint keeps it', checkpoint.party[0].story.length === 3 && startOf(checkpoint).party[0].story.length === 3);
    expect('"As if" answers with the party', situationFor(checkpoint, facts, () => [], data)[factId(karp.all[0])] === true && situationFor(checkpoint, facts, () => [], data)[factId(lived)] === false);
    expect('what is said by hand comes first', situationFor({ ...checkpoint, facts: { [factId(karp.all[0])]: false } }, facts, () => [], data)[factId(karp.all[0])] === false);
    const taken = (story?: unknown) => CHECKPOINT_VALIDATOR.parse({ klass: 'Checkpoint', dbSymbol: 'k', save: 'k', taken: { party: [{ specie: 'gyarados', form: 0, level: 30, story }] } });
    expect('a moment kept with F9 says it too; a row that cannot be read is left out', situationFor(taken([{ ask: 'met_state', is: 'barely' }, { ask: 'new_one' }]), facts, () => [], data)[factId(karp.all[0])] === true && taken([{ ask: 'new_one' }]).taken.party[0].story.length === 0);
    expect('one kept before P1.2 still opens', situationFor(taken(), facts, () => [], data)[factId(karp.all[0])] === false);
    expect('nobody but the party is asked without a checkpoint', situationFor(undefined, facts, () => [], data)[factId(karp.all[0])] === undefined);

    // ---- the same questions for the game -----------------------------------------------------------------------------------------------------------------------------------------
    const COMPARE = A.COMPARE_OPS as readonly string[];
    const values = [() => ({ uid: 3, op: 'is', value: !!rnd(2) }), () => ({ uid: 4, op: one(['eq', 'ne']), value: one(['calm', 'angry', 'sad']) }), () => ({ uid: wary.uid, op: one(COMPARE), value: rnd(100) }), () => ({ uid: wary.uid, op: one(['band_is', 'band_ge', 'band_le']), value: one([low.key, high.key]) })];
    const exact = (ask: any) => ({ ...ask, op: ask.op.startsWith('band') ? 'band_is' : ask.op === 'is' ? 'is' : 'eq' });
    const makers: Record<string, () => any> = {
      species: () => ({ ask: 'species', pokemon: one(SPECIES), ...(rnd(2) && { family: true }) }), type: () => ({ ask: 'type', type: one(['normal', 'fire', 'water']) }), level: () => ({ ask: 'level', op: one(COMPARE), value: 5 + rnd(20) }),
      move: () => ({ ask: 'move', move: one(['tackle', 'splash', 'strength']) }), item: () => ({ ask: 'item', item: one(['oran_berry', '', 'poke_ball']) }), health: () => ({ ask: 'health', is: one(A.POKEMON_HEALTH) }),
      friendship: () => ({ ask: 'friendship', op: one(COMPARE), value: one([0, 70, 71, 120, 255]) }), met: () => ({ ask: 'met', how: one(A.MET_WAYS) }), met_at: () => ({ ask: 'met_at', place: one(['zone_0', 'zone_1']) }), met_from: () => ({ ask: 'met_from', who: one(PEOPLE) }),
      met_state: () => ({ ask: 'met_state', is: one(A.MET_STATES) }), days: () => ({ ask: 'days', op: one(COMPARE), value: rnd(5) }), used: () => ({ ask: 'used', count: one(A.POKEMON_COUNTS), op: one(COMPARE), value: rnd(4) }),
      lived: () => { const moment = one([...A.LIVED_KINDS, 1]) as any; return { ask: 'lived', moment, ...((moment === 'beat' || moment === 'fell') && { who: one(PEOPLE) }) }; },
      state: () => ({ ask: 'state', ...one(values)() }),
    };
    const kinds = Object.keys(makers);
    const cases = Array.from({ length: 50 }, () => {
      const members = Array.from({ length: 1 + rnd(4) }, () => {
        const member = newPartyMember(one(SPECIES), 5 + rnd(20));
        member.shinySetup = { kind: 'rate', rate: 0 };
        member.expandPokemonSetup = [{ type: 'itemHeld', value: one(['__undef__', 'oran_berry', 'poke_ball']) }, ...(rnd(3) ? [] : [{ type: 'loyalty', value: one([0, 120, 255]) }]), ...(rnd(3) ? [] : [{ type: 'moves', value: ['strength', '__undef__', '__undef__', '__undef__'] }])];
        const rows = Array.from({ length: rnd(8) }, () => makers[one(A.STORY_KINDS as string[])]());
        return { ...member, story: [{ ask: 'met_at', place: one(['zone_0', 'zone_1']) }, ...rows.map((ask) => ('op' in ask ? exact(ask) : ask))] };
      });
      const known = CHECKPOINT_VALIDATOR.parse({ klass: 'Checkpoint', dbSymbol: 'x', party: members });
      const questions = Array.from({ length: 8 }, () => {
        const asks = Array.from({ length: 1 + rnd(3) }, () => { const ask = makers[one(kinds)](); return A.canBeNot(ask) && !rnd(4) ? { ...ask, no: true } : ask; });
        // somebody who is asked about without a name: anybody who matters
        asks.forEach((ask) => ask.ask === 'lived' && !rnd(3) && delete ask.who);
        const leaf = CONDITION_VALIDATOR.parse({ kind: 'pokemon', who: one(['one', 'one', 'first', 'all']), asks });
        const facts = collectFacts([leaf], data, {});
        const id = factId(leaf);
        return [leaf, answerIn(situationFor({ ...known, facts: {} }, facts, () => [], data), facts, data)(leaf)];
      });
      return { party: members, questions };
    });
    expect('every type has its own name in the list and in words', data.typeOptions.map(({ id, label }: any) => `${id}=${label}`).sort().join() === 'fire=Fire,normal=Normal,water=Water'
      && describeCondition({ kind: 'pokemon', who: 'one', asks: [{ ask: 'type', type: 'fire' }] }, data).includes('of the type Fire'));
    const yes = cases.flatMap(({ questions }) => questions).filter(([, answer]) => answer).length;
    expect(`400 questions are answered here (${yes} yes)`, cases.flatMap(({ questions }) => questions).length === 400 && yes > 40);
    if (process.env.VERDIA_EXPORT) {
      const hurt = { kind: 'pokemon', who: 'one', asks: [{ ask: 'species', pokemon: 'growlithe' }, { ask: 'health', is: 'badly' }, { ask: 'state', uid: wary.uid, op: 'band_is', value: high.key }] };
      const changes = settledFacts({ [factId(hurt)]: true, 'pokemon:machop:': true }, () => []);
      fs.writeFileSync(`${process.env.VERDIA_EXPORT}/asking.json`, JSON.stringify({ groups: Object.values(getTestState().projectData.worldStates), cases, party: story, facts: changes, hemlock: speaker(1, 'hemlock', [line({})]), texts: TEXTS, said: TEXTS[10].replace('{chosen}', 'Splash'), about: 'Splash', wary: wary.uid, moment: 1 }));
    }
  } catch (e: any) { console.log('THROWN:', e.message, e.stack?.split('\n').slice(0, 5).join(' | ')); }
  if (errors.length) console.log('FAIL console errors:', errors.slice(0, 4).join('\n'));
  process.exit(0);
})();
