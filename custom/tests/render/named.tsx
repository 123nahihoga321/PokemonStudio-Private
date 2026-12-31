// Choosing, changing and naming a Pokémon (P1.3) in a simulated browser: names in Memory, "Change a Pokémon" and "Give Pokémon" in a Then, a named one in a When, the party of a
// checkpoint, the step of a scene (its paths, as text, played from the middle), problems and used by. What is made here is exported (named.json) and played by
// custom/tests/world/world_named_test.rb, with questions about names that both answer.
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

const { conversationToScript, ConversationScriptParser } = require('../../../src/utils/dialogue/conversationScript');
const { pathsOf } = require('../../../src/utils/dialogue/sceneRows');
const { leftBefore } = require('../../../src/utils/dialogue/scenePlay');
const { chipOf, STEP_MENU } = require('../../../src/utils/dialogue/stepLabels');
const { mapSceneTexts } = require('../../../src/utils/lines/lineEdits');
const { announces, canBePart, innerLists, sendsChosenAway } = require('../../../src/models/entities/conversation');
const { partyAnswers, knownParty } = require('../../../src/utils/checkpoints/partyAnswers');

const expect = (label: string, ok: boolean) => console.log(ok ? 'PASS' : 'FAIL', label);
const words = (...rows: string[]) => [['en'], ...rows.map((row) => [row])];
const named = (names: string[]) => Object.fromEntries(names.map((name, id) => [name, { id, dbSymbol: name }]));
const species = (id: number, dbSymbol: string, moves: string[]) => ({ klass: 'Specie', id, dbSymbol, forms: [{ form: 0, type1: 'normal', type2: '__undef__', baseLoyalty: 70, evolutions: [], moveSet: moves.map((move) => ({ klass: 'LevelLearnableMove', move, level: 1 })) }] });
const speaker = (id: number, symbol: string, lines: object[] = []) => ({ klass: 'Character', id, dbSymbol: symbol, csvFileId: 700000 + id, lines, places: [], behaviours: [], portraits: [], tags: [] });
setTestState({
  projectPath: '/project',
  projectConfig: { language_config: { defaultLanguage: 'en' } }, projectStudio: { languagesTranslation: [{ code: 'en' }] },
  projectText: { 700001: words('Hemlock'), 760000: words(), 100000: words('?', 'Machop', 'Growlithe'), 100006: words('Tackle', 'Strength', 'Fly') },
  textVersion: 0, savingText: new SavingTextMap(),
  projectData: {
    characters: { hemlock: speaker(1, 'hemlock') }, characterTypes: {}, conversations: {}, quests: {}, events: {}, eventPlacements: {}, shops: {}, items: named(['oran_berry', 'amulet']), maps: {}, trainers: {}, moves: named(['tackle', 'strength', 'fly']), types: named(['normal']), zones: named(['zone_0']),
    pokemon: { machop: species(1, 'machop', ['tackle']), growlithe: species(2, 'growlithe', ['tackle']) },
    worldStates: { camp: { klass: 'StateGroup', id: 1, dbSymbol: 'camp', path: 'camp', description: '', entries: [{ uid: 1, key: 'burned', type: 'moment', scope: 'global', default: false, description: '', tags: [], label: 'The night', moment: { text: null, see: true } }] } },
  },
  worldStateIds: { nextUid: 20, nextSwitch: 301, nextVariable: 101, nextText: 0 },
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

let seed = 5;
const rnd = (n: number) => ((seed = (seed * 1103515245 + 12345) % 2147483648), Math.floor((seed / 2147483648) * n));
const one = <T,>(list: readonly T[]): T => list[rnd(list.length)];

(async () => {
  try {
    const root = createRoot(root$());
    const show = async (node: React.ReactNode) => act(async () => root.render(<ThemeProvider theme={theme}><MemoryRouter>{node}</MemoryRouter></ThemeProvider>));
    const read = () => { const { projectData, projectText, worldStateIds } = getTestState(); return { ...buildLists(projectData), ...buildMemoryNames(projectData, projectText, 'en'), notNoted: worldStateIds.moments?.off }; };
    const options = (label: string) => [...(field(label) as HTMLSelectElement).options].map(({ value }) => value);

    // ---- a name in Memory ------------------------------------------------------------------------------------------------------------------------------------------
    await show(<MemoryPage />);
    await click(button('Pokémon'));
    await type(field('New name'), 'camp/Growlithe', false);
    await click(button('＋ name of a Pokémon'));
    const growlithe = entries().find(({ type: kind }) => kind === 'named');
    expect('a name is made under Memory › Pokémon', growlithe?.label === 'Growlithe' && growlithe.scope === 'global' && growlithe.named.free === false && growlithe.switchId === undefined && STATE_GROUP_VALIDATOR.array().safeParse(Object.values(getTestState().projectData.worldStates)).success);
    expect('its page says what it is for', text().includes('{named:growlithe}') && !!field('May the player let it go') && !field('Kind') && !field('Kept'));
    await type(field('May the player let it go'), 'yes');
    expect('the player may let it go, when the author says so', entries().find(({ uid }) => uid === growlithe.uid).named.free === true);
    await type(field('May the player let it go'), 'no');
    expect('a name is nothing to ask about as a value', !read().rows.some(({ entry }: any) => entry.type === 'named') && read().named.length === 1);

    // ---- a Then -------------------------------------------------------------------------------------------------------------------------------------------------------
    await show(<WorldShell><Then start={[]} /></WorldShell>);
    await type(field('Add effect'), 'change_pokemon');
    expect('a change begins with the chosen one', JSON.stringify(effects) === JSON.stringify([{ kind: 'change_pokemon', who: 'chosen', do: 'heal' }]) && options('Which Pokémon changes').join() === 'chosen,party,first,named');
    await type(field('Which Pokémon changes'), 'party');
    await type(field('What happens to it'), 'hurt');
    expect('everybody can be hurt', effects[0].who === 'party' && effects[0].percent === 25 && !!field('Percent of its health'));
    await type(field('What happens to it'), 'learn');
    expect('not everybody can learn a move', effects[0].who === 'chosen' && options('Which Pokémon changes').join() === 'chosen,first,named' && text().includes('pick a move') && effects[0].percent === undefined);
    await type(field('What happens to it'), 'away');
    expect('only one with a name can go away and come back', effects[0].who === `named:${growlithe.uid}` && options('Which Pokémon changes').join() === 'named');
    await type(field('What happens to it'), 'exp');
    await type(field('How much'), '3');
    expect('levels, or experience', effects[0].amount === 3 && effects[0].unit === 'level' && describeEffect(effects[0], read()) === '“Growlithe” gains 3 levels');
    await type(field('What happens to it'), 'nickname');
    await type(field('Its nickname'), ' Rusty ');
    expect('a nickname', effects[0].text === 'Rusty');
    await type(field('What happens to it'), 'name');
    expect('a name that is not picked yet is a problem', text().includes('pick a name in the story'));
    await click(button('⚠ pick from Memory'));
    await type(field('Search Memory'), 'The carrier', false);
    await click(button('＋ name of a Pokémon'));
    const carrier = entries().find(({ label }) => label === 'The carrier');
    expect('it can be made on the spot', carrier?.type === 'named' && effects[0].name === carrier.uid && !text().includes('⚠'));
    expect('all of it can be saved', EFFECT_LIST_VALIDATOR.safeParse(effects).success && ['heal', 'hurt', 'friendship', 'exp', 'learn', 'forget', 'get_item', 'give_item', 'nickname', 'name', 'away', 'back', 'leave'].every((change) => describeEffect({ kind: 'change_pokemon', who: 'chosen', do: change }, read()).startsWith('the chosen one ')));
    await type(field('Add effect'), 'moment');
    await type(field('Who remembers it'), 'named');
    expect('a moment for the one with a name', effects[1].who === `named:${growlithe.uid}` || effects[1].who === `named:${carrier.uid}`);
    await type(field('Add effect'), 'give_pokemon');
    await click(button('＋ nickname, name, past'));
    await click(field('It has a name in the story'));
    expect('a Pokémon is given with a name', effects[2].name === 999999999);
    await click([...document.querySelectorAll('button')].filter((b) => b.textContent?.includes('⚠ pick from Memory…')).pop());
    await pickMemory('Growlithe');
    expect('... that is picked', effects[2].name === growlithe.uid && EFFECT_LIST_VALIDATOR.safeParse(effects).success);

    // ---- a When ---------------------------------------------------------------------------------------------------------------------------------------------------------
    await show(<WorldShell><When start={{ kind: 'pokemon', who: 'one', asks: [{ ask: 'species', pokemon: '' }] }} /></WorldShell>);
    expect('where one is, is asked only of a named one', !options('Ask more about it').includes('where'));
    await type(field('Which Pokémon'), 'named');
    expect('the one with a name: where it is', JSON.stringify(when.asks) === '[{"ask":"where","is":"party"}]' && /^named:\d+$/.test(when.who) && options('Ask more about it').includes('where'));
    await type(field('Where it is'), 'away');
    const away = JSON.parse(JSON.stringify(when));
    expect('in words', describeCondition(away, read()).endsWith('is away') && CONDITION_VALIDATOR.safeParse(away).success);
    await type(field('Which Pokémon'), 'first');
    expect('of another one it is not asked any more', JSON.stringify(when) === '{"kind":"pokemon","who":"first","asks":[{"ask":"species","pokemon":""}]}');
    const about = (who: string, ...asks: object[]) => ({ kind: 'pokemon', who, asks });
    const G = `named:${growlithe.uid}`;
    expect('questions that exclude each other', conditionProblems(about(G, { ask: 'where', is: 'box' }, { ask: 'where', is: 'party' }), 'w')[0].includes('two places') && conditionProblems(about(G, { ask: 'where', is: 'nobody' }, { ask: 'level', op: 'ge', value: 3 }), 'w')[0].includes('nobody has the name') && conditionProblems(about('named:999999999', { ask: 'where', is: 'box' }), 'w')[0].includes('pick a name'));
    expect('a situation can ask for it: it is the same for everyone', situationProblem(about(G, { ask: 'where', is: 'away' }), read()) === undefined);

    // ---- the step of a scene -----------------------------------------------------------------------------------------------------------------------------------------------
    const said = ['', 'You need somebody strong.', '{chosen} is not strong enough.', '{chosen} it is.', 'Then not.', 'Nobody can.', 'See you, {named:growlithe}.'];
    const say = (id: string, n: number) => ({ id, kind: 'line', speaker: { type: 'narrator' }, emotion: '', text: n, side: '', effects: [] });
    const does = (id: string, ...list: object[]) => ({ id, kind: 'effects', effects: list });
    const change = (what: string, more = {}, who = 'chosen') => ({ kind: 'change_pokemon', who, do: what, ...more });
    const blocks = [
      say('b1', 1),
      { id: 'b2', kind: 'choose_pokemon', asks: [{ ask: 'move', move: 'strength' }], refuse: 2, canCancel: true, fallen: false, chosen: [say('b3', 3), does('b4', change('name', { name: growlithe.uid }), change('hurt', { percent: 20 }), change('nickname', { text: 'Rusty' }), change('away', {}, G))], cancelled: [say('b5', 4)], nobody: [say('b6', 5)] },
      say('b7', 6),
    ].map((block) => CONVERSATION_BLOCK_VALIDATOR.parse(block)) as any[];
    expect('its three ways', pathsOf(blocks[1]).map(({ title }: any) => title).join() === 'Has chosen,Changed their mind,Nobody fits' && pathsOf({ ...blocks[1], canCancel: false }).map(({ path }: any) => path).join() === '0,2' && innerLists(blocks[1]).length === 3);
    expect('it knows by itself when the chosen one is sent away', sendsChosenAway(blocks) && !sendsChosenAway([does('x', change('away', {}, G))] as any) && sendsChosenAway([does('x', change('leave'))] as any));
    expect('as a chip', chipOf({ ids: ['b2'], block: blocks[1] }, { data: read() }).text === 'the player chooses a Pokémon that knows Strength');
    expect('the menu has it, and what can happen to one', ['choose_pokemon', 'change_pokemon', 'pokemon_away', 'pokemon_name'].every((id) => STEP_MENU.some((entry: any) => entry.id === id)));
    const script = conversationToScript(blocks, { text: (id: number) => said[id], characterName: (id: string) => id, stateName: () => undefined });
    const again: string[] = [];
    let ids = 0;
    const parser = new ConversationScriptParser({ characters: [], states: [], textId: (line: string) => again.push(line) - 1, blockId: () => `n${++ids}` });
    const back = parser.parse(script);
    const bare = (list: any[], texts: string[]): any => JSON.parse(JSON.stringify(list, (key, value) => (key === 'id' || key === 'start' ? undefined : (key === 'text' || key === 'refuse') && typeof value === 'number' ? texts[value] : value)));
    expect(`as text and back${parser.problems.length ? `: ${JSON.stringify(parser.problems)}` : ''}`, JSON.stringify(bare(back, again)) === JSON.stringify(bare(blocks, said)));
    const wrong = new ConversationScriptParser({ characters: [], states: [], textId: () => 0, blockId: () => 'x' });
    wrong.parse('[choose pokemon {broken]\nhas chosen');
    expect('text that cannot be read is told', wrong.problems.length === 1);
    const copied = mapSceneTexts(blocks, (id: number) => id + 100) as any[];
    expect('a copy has words of its own', copied[1].refuse === 102 && copied[1].chosen[0].text === 103);
    const before = (id: string) => leftBefore(blocks, id, {}).chosen?.id;
    expect('played from the middle: somebody was chosen, but not in the other ways', before('b4') === 'b2' && before('b7') === 'b2' && before('b5') === undefined && before('b1') === undefined);
    expect('it cannot be one of several things at once; what opens a screen takes its turn', !canBePart(blocks[1]) && announces(does('x', change('learn', { move: 'fly' })) as any) && announces(does('x', change('nickname')) as any) && !announces(does('x', change('nickname', { text: 'A' })) as any) && !announces(does('x', change('heal')) as any));
    const scene = (list: any[]) => ({ klass: 'Conversation', id: 1, dbSymbol: 'home', csvFileId: 700001, tags: [], character: '', blocks: list, cast: [] });
    const problems = (list: any[]) => conversationProblems(scene(list), {}, (id: number) => said[id] ?? 'x', { conversations: { home: scene(list) }, worldStates: getTestState().projectData.worldStates }).map(({ text: line }: any) => line);
    expect(`no problem in it (${problems(blocks)})`, problems(blocks).length === 0);
    expect('without the step {chosen} is nobody', problems([say('a', 3)]).some((line: string) => line.includes('chosen Pokémon')));
    const with2 = (patch: object, ...more: object[]) => problems([{ ...blocks[1], ...patch }, ...more]);
    expect('what is missing or cannot be', with2({ asks: [{ ask: 'move', move: '' }] })[0]?.includes('pick a move') && with2({ notLast: false }, does('x', change('leave')))[0]?.includes('last one') && with2({ canCancel: false })[0]?.includes('never happens'));
    const inLine = (when: any, blocksOf: any[]) => lineProblems(speaker(1, 'hemlock', [LINE_VALIDATOR.parse({ key: 1, kind: 'talk', text: 0, emotion: '', when, then: [], scene: { blocks: blocksOf }, repeat: 'always', priority: 'turns' })]), { data: read(), quests: {}, characters: getTestState().projectData.characters, conversations: {}, text: (id: number) => said[id] || 'Hi' }).map(({ text: line }: any) => line);
    expect('a scene in a line that lets the player choose', !inLine(null, blocks).some((line: string) => line.includes('chosen')) && inLine(null, [does('x', change('heal'))]).some((line: string) => line.includes('chosen')));

    // ---- used by and problems of a name ------------------------------------------------------------------------------------------------------------------------------------------
    const usageOf = (...list: any[]) => buildQuestUsage({ ...getTestState().projectData, conversations: { home: scene(list) } });
    const report = (uid: number, texts: string[], ...list: any[]) => memoryProblems({ data: read(), groups: getTestState().projectData.worldStates, quests: {}, usage: usageOf(...list), shownInTexts: new Set(texts), text: () => '' }).filter((problem: any) => problem.uid === uid).map(({ level, text: line }: any) => `${level}: ${line}`);
    expect('given, sent away: nothing to say; the name stands in "used by"', report(growlithe.uid, [], ...blocks).length === 0 && usageOf(...blocks).byUid.get(growlithe.uid)!.map(({ kind }: any) => kind).join() === 'changes,changes');
    expect('asked for, but never given', report(growlithe.uid, [], { id: 'x', kind: 'branch', condition: about(G, { ask: 'where', is: 'party' }), then: [], else: [] })[0]?.startsWith('warning: Something is about it') && report(growlithe.uid, ['named:growlithe'])[0]?.startsWith('warning'));
    expect('comes back, but never goes away', report(growlithe.uid, [], does('x', change('name', { name: growlithe.uid }), change('back', {}, G)))[0]?.includes('nothing lets it go away'));
    expect('nobody uses it', report(carrier.uid, [], ...blocks)[0]?.startsWith('info: No Pokémon'));
    expect('a name that is gone, a move that is gone', memoryReferenceProblems([change('learn', { move: 'gone' }, 'named:77')], read()).length === 2 && memoryReferenceProblems(blocks, read()).length === 0);

    // ---- checkpoints -----------------------------------------------------------------------------------------------------------------------------------------------------------------
    await show(<WorldShell><Party start={[newPartyMember('growlithe', 12)]} /></WorldShell>);
    await click(button('＋ its story'));
    await click(field('It has a name in the story'));
    expect('a Pokémon of a checkpoint has a name', typeof party[0].named === 'number' && CHECKPOINT_VALIDATOR.parse({ klass: 'Checkpoint', dbSymbol: 'c', party }).party[0].named === party[0].named);
    const data = read();
    const asks = (json: any, checkpoint: any) => { const list = collectFacts([json], data, {}); return answerIn(situationFor(checkpoint, list, () => [], data), list, data)(json); };
    const nobody = about(G, { ask: 'where', is: 'nobody' });
    expect('in a new game nobody has the name', asks(nobody, undefined) === true && asks(about(G, { ask: 'where', is: 'party' }), undefined) === false);
    const kept = CHECKPOINT_VALIDATOR.parse({ klass: 'Checkpoint', dbSymbol: 'k', save: 'k', taken: { party: [{ specie: 'machop', form: 0, level: 30, story: [], names: [carrier.uid] }], others: [{ specie: 'growlithe', form: 0, level: 9, story: [{ ask: 'health', is: 'hurt' }], names: [growlithe.uid], where: 'away' }] } });
    expect('a moment kept with F9 knows who is away', asks(about(G, { ask: 'where', is: 'away' }, { ask: 'health', is: 'hurt' }), kept) && !asks(about('one', { ask: 'species', pokemon: 'growlithe' }), kept) && asks(about(`named:${carrier.uid}`, { ask: 'where', is: 'party' }), kept));

    // ---- the same questions for the game ------------------------------------------------------------------------------------------------------------------------------------------------
    const cases = Array.from({ length: 40 }, () => {
      const members = Array.from({ length: 1 + rnd(3) }, () => ({ ...newPartyMember(one(['machop', 'growlithe']), 5 + rnd(9)), shinySetup: { kind: 'rate', rate: 0 }, ...(rnd(3) && { named: one([growlithe.uid, carrier.uid]) }) }));
      const known = CHECKPOINT_VALIDATOR.parse({ klass: 'Checkpoint', dbSymbol: 'x', party: members });
      const questions = Array.from({ length: 5 }, () => {
        const rows = Array.from({ length: 1 + rnd(2) }, () => one<() => object>([() => ({ ask: 'where', is: one(A.POKEMON_PLACES) }), () => ({ ask: 'species', pokemon: one(['machop', 'growlithe']) }), () => ({ ask: 'level', op: one(A.COMPARE_OPS), value: 5 + rnd(9) })])());
        const leaf = CONDITION_VALIDATOR.parse({ kind: 'pokemon', who: `named:${one([growlithe.uid, carrier.uid])}`, asks: rows.map((ask: any) => (ask.ask !== 'level' && !rnd(3) ? { ...ask, no: true } : ask)) });
        return [leaf, partyAnswers({ who: leaf.who, asks: leaf.asks }, knownParty(known, data)!, data)];
      });
      return { party: members, questions };
    });
    const yes = cases.flatMap(({ questions }) => questions).filter(([, answer]) => answer).length;
    expect(`200 questions about names are answered here (${yes} yes)`, yes > 30 && yes < 170);
    if (process.env.VERDIA_EXPORT)
      fs.writeFileSync(`${process.env.VERDIA_EXPORT}/named.json`, JSON.stringify({ group: getTestState().projectData.worldStates[Object.keys(getTestState().projectData.worldStates).find((key) => getTestState().projectData.worldStates[key].entries.some((entry: any) => entry.uid === growlithe.uid))!], groups: Object.values(getTestState().projectData.worldStates), scene: scene(blocks), texts: said, said: [said[1], 'Growlithe it is.', 'See you, Rusty.'], refused: 'Machop is not strong enough.', cases }));
  } catch (e: any) { console.log('THROWN:', e.message, e.stack?.split('\n').slice(0, 5).join(' | ')); }
  if (errors.length) console.log('FAIL console errors:', errors.slice(0, 4).join('\n'));
  process.exit(0);
})();
