// Renders World › Memory (H4.2) with 10,000 generated entries in a simulated browser: search, new things, meters, situations,
// the pickers of When and Then, used by, problems, import; checks that everything saved passes the validators used on loading.
import React from 'react';
import { JSDOM } from 'jsdom';
const dom = new JSDOM('<div id="root"></div>', { pretendToBeVisual: true });
(global as any).window = dom.window; (global as any).document = dom.window.document;
(global as any).HTMLElement = dom.window.HTMLElement; (global as any).ResizeObserver = class { observe() {} disconnect() {} };
(global as any).IS_REACT_ACT_ENVIRONMENT = true;
(window as any).confirm = () => true; (window as any).verdiaConfirm = () => true;
(window as any).api = { worldStateImportSources: (_p: any, ok: any) => ok((global as any).worldSources) };
const errors: string[] = [];
console.error = (...a: any[]) => { if (!String(a[0]).includes('ReactDOMTestUtils.act')) errors.push(String(a[0]).slice(0, 300) + ' ' + String(a[1] ?? '').slice(0, 200)); };
window.addEventListener('error', (e: any) => errors.push('window error: ' + e.message));
// eslint-disable-next-line
const { createRoot } = require('react-dom/client'); const { act } = require('react-dom/test-utils');
const { ThemeProvider } = require('styled-components'); const theme = require('../../../src/AppTheme').default;
const { setTestState, getTestState } = require('./world_stub');
const { MemoryRouter } = require('react-router-dom');
const { MemoryPage } = require('../../../src/views/pages/world/Memory.page');
const { ConditionEditor } = require('../../../src/views/components/worldLogic/ConditionEditor');
const { EffectEditor } = require('../../../src/views/components/worldLogic/EffectEditor');
const { WorldShell } = require('../../../src/views/components/worldLogic/WorldShell');
const { useWorldLogicData } = require('../../../src/views/components/worldLogic/worldLogicData');
const { SavingMap, SavingTextMap } = require('../../../src/utils/SavingUtils');
const { buildQuestUsage } = require('../../../src/utils/quests/questUsage');
const { memoryProblems } = require('../../../src/utils/memory/memoryProblems');
const { answerIn, collectFacts, factId, withKnowledge } = require('../../../src/utils/lines/situation');
const { leafOf } = require('../../../src/utils/checkpoints/checkpointFacts');
const { describeCondition, describeEffect } = require('../../../src/views/components/world/event/commands/world/worldCommandSummary');
const { ConversationScriptParser, conversationToScript } = require('../../../src/utils/dialogue/conversationScript');
const { canBe } = require('../../../src/utils/memory/reachable');
const { withSituationIn, situationProblem } = require('../../../src/utils/memory/situations');
const { STATE_GROUP_VALIDATOR, WORLD_STATE_IDS_VALIDATOR } = require('../../../src/models/entities/worldState');
const { importWorldStates } = require('../../../src/utils/worldState/importWorldStates');
const { WorldStateIdAllocator, createWorldStateEntry, buildWorldStateRows, filterWorldStateRows } = require('../../../src/utils/worldState/worldStateUtils');
const { CONDITION_VALIDATOR, EFFECT_LIST_VALIDATOR } = require('../../../src/models/entities/worldLogic');

const expect = (label: string, ok: boolean) => console.log(ok ? 'PASS' : 'FAIL', label);
// ---- 10,000 entries in 200 groups ----
const worldStates: Record<string, any> = {};
let uid = 0, sw = 201, va = 101; // eslint-disable-line prefer-const
for (let g = 0; g < 200; g++) {
  const entries = Array.from({ length: 50 }, (_, i) => {
    uid++;
    if (i % 10 < 6) return { uid, key: `flag_${i}`, type: 'flag', scope: 'global', switchId: sw++, default: false, description: `generated flag ${g}/${i}`, tags: i % 2 ? ['odd'] : [] };
    if (i % 10 < 8) return { uid, key: `count_${i}`, type: 'number', scope: 'global', variableId: va++, default: 0, min: 0, max: 100, description: '', tags: [] };
    if (i % 10 === 8) return { uid, key: `pick_${i}`, type: 'choice', scope: 'global', variableId: va++, choices: ['a', 'b', 'c'], default: 0, description: '', tags: [] };
    return { uid, key: `memory_${i}`, type: 'flag', scope: 'character', default: false, description: '', tags: ['memory'] };
  });
  worldStates[`group_${g}`] = { klass: 'StateGroup', id: g + 1, dbSymbol: `group_${g}`, path: `region_${g % 10}/group_${g}`, description: '', entries };
}
const quest = { klass: 'Quest', id: 1, dbSymbol: 'fix_bridge', objectives: [{}, {}], earnings: [] };
const night = { kind: 'period', periods: ['night'] };
const dark = { all: [night, { kind: 'state', uid: 1, op: 'is', value: true }] };
const speaker = (symbol: string, lines: object[]) => ({ klass: 'Character', id: 1, dbSymbol: symbol, csvFileId: 700000, lines, places: [], behaviours: [], portraits: [], tags: [] });
setTestState({
  projectPath: '/project',
  projectConfig: { language_config: { defaultLanguage: 'en' } }, projectStudio: { languagesTranslation: [{ code: 'en' }, { code: 'fr' }] }, projectText: { 700000: [['en', 'fr'], ['Doran', '']] }, textVersion: 0, savingText: new SavingTextMap(),
  projectData: { characters: { doran: speaker('doran', [{ key: 1, kind: 'talk', text: null, when: dark, then: [], owner: null, scene: null }, { key: 2, kind: 'talk', text: null, when: { all: [{ kind: 'state', uid: 1, op: 'is', value: true }, night] }, then: [{ kind: 'set_state', uid: 1, value: false }], owner: null, scene: null }]) }, conversations: {}, events: {}, characterTypes: {}, eventPlacements: {}, shops: {}, groups: {}, maps: {}, trainers: {}, worldStates, quests: { fix_bridge: quest }, items: { potion: {}, plank: {} }, pokemon: { pikachu: {} } },
  worldStateIds: { nextUid: uid + 1, nextSwitch: 9001, nextVariable: 8000 }, // generated data uses switches up to 6200, variables up to 4100
  savingWorldStateIds: false,
  savingData: new SavingMap(),
  selectedDataIdentifier: { worldState: 'group_0' },
});
// RMXP names (switch 5 is an engine switch, 9500 is named so it is reserved) and a Story events doc (ids 9001, 9002)
const story = JSON.stringify({ values: { met_marek: 9001, rel_lyra_trust: 9002 }, events: { e: [{ t: 'flag', name: 'met_marek' }, { t: 'relate', who: 'Lyra', attr: 'trust' }] } });
const sources = (global as any).worldSources = { switches: [null, 'Gender', '', '', '', 'Shadow'].concat(Array(9494).fill(null), ['Door opened!']), variables: [null, 'Player ID'], storyEvents: story };

const root = () => document.getElementById('root')!;
const text = () => root().textContent ?? '';
const button = (label: string) => [...document.querySelectorAll('button')].find((b) => (b.textContent ?? '').trim().startsWith(label)) as HTMLElement | undefined;
const field = (label: string) => document.querySelector(`[aria-label="${label}"]`) as HTMLInputElement | HTMLSelectElement | null;
const fields = (label: string) => [...document.querySelectorAll(`[aria-label="${label}"]`)] as (HTMLInputElement | HTMLSelectElement)[];
const type = async (el: Element, value: string) => act(async () => {
  const proto = el instanceof window.HTMLSelectElement ? window.HTMLSelectElement.prototype : window.HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, 'value')!.set!.call(el, value);
  el.dispatchEvent(new window.Event(el instanceof window.HTMLSelectElement ? 'change' : 'input', { bubbles: true }));
});
const blur = async (el: Element) => act(async () => { el.dispatchEvent(new window.FocusEvent('focusout', { bubbles: true })); });
const click = async (el: Element | undefined) => act(async () => { (el as HTMLElement).click(); });
const group = (symbol: string) => getTestState().projectData.worldStates[symbol];
const valid = () => Object.values(getTestState().projectData.worldStates).every((g: any) => STATE_GROUP_VALIDATOR.safeParse(g).success) &&
  WORLD_STATE_IDS_VALIDATOR.safeParse(getTestState().worldStateIds).success;


const entries = () => Object.values(getTestState().projectData.worldStates).flatMap((g: any) => g.entries) as any[];
const byName = (label: string) => entries().find((entry) => entry.label === label);
const memoryText = (id: number) => getTestState().projectText[760000]?.[id + 1]?.[0];
const wrap = (node: React.ReactNode) => <ThemeProvider theme={theme}><MemoryRouter>{node}</MemoryRouter></ThemeProvider>;
const commit = async (label: string, value: string, at = 0) => { const el = fields(label)[at]; await type(el, value); await blur(el); };

(async () => {
  const reactRoot = createRoot(root());
  try {
    let t = Date.now();
    await act(async () => { reactRoot.render(wrap(<MemoryPage />)); });
    const opened = Date.now() - t;
    expect(`opens with 10,000 entries (${opened} ms)`, text().includes('Things 10000') && opened < 5000);
    expect('only visible rows are in the DOM', document.querySelectorAll('[role="button"]').length < 80);
    t = Date.now();
    await type(field('Search Memory')!, 'group_77 count_7');
    const searched = Date.now() - t;
    const hit = [...document.querySelectorAll('[role="button"]')].find((d) => (d.textContent ?? '').includes('count_7'));
    expect(`search across 10,000 entries (${searched} ms)`, !!hit && document.querySelectorAll('[role="button"]').length === 1 && searched < 1500);
    await click(hit);
    const number = group('group_77').entries.find((e: any) => e.key === 'count_7');
    expect('a click opens it', (field('Name') as HTMLInputElement).value === 'count_7' && !!document.querySelector(`[data-memory="${number.uid}"]`));
    await type(field('Search Memory')!, '');

    // name, limits, kind
    await commit('Name', 'Coins owed');
    const now = () => entries().find((e) => e.uid === number.uid);
    expect('a new name keeps key, uid and variable', now().label === 'Coins owed' && now().key === 'count_7' && now().variableId === number.variableId);
    expect('the changed group is marked for saving', getTestState().savingData.map.has('worldStates/group_77'));
    await commit('Highest', '5'); await commit('Lowest', '9');
    expect('lowest above highest is corrected, the start follows', now().min === 9 && now().max === 9 && now().default === 9);
    await type(field('Kind')!, 'flag');
    expect('another kind takes an id of its own, none that an old event uses', now().type === 'flag' && now().switchId === 9003 && now().variableId === undefined && getTestState().savingWorldStateIds);
    await type(fields('Kept')[0], 'map');
    expect('kept for each map: no switch', now().scope === 'map' && now().switchId === undefined);
    await click(button('▸ Details'));
    await commit('Folder', 'Oars Rest/debts');
    const moved = Object.values(getTestState().projectData.worldStates).find((g: any) => g.path === 'oars_rest/debts') as any;
    expect('moved to a new folder with its uid', moved?.entries.length === 1 && moved.entries[0].uid === number.uid && !group('group_77').entries.some((e: any) => e.uid === number.uid));

    // a meter
    await click(button('Meters'));
    await type(field('New name')!, 'oars_rest/Debt'); await click(button('＋ meter'));
    const debt = () => byName('Debt');
    expect('a new meter: a number from 0 to 100 in its folder', debt().type === 'number' && debt().max === 100 && !!debt().meter && debt().variableId !== undefined && debt().key === 'debt');
    await commit('Highest', '5000');
    await click(button('＋ Band')); await click(button('＋ Band')); await click(button('＋ Band'));
    expect('bands start apart from each other', new Set(debt().meter.bands.map((b: any) => b.from)).size === 3);
    await commit('From', '1', 1); await commit('From', '500', 2);
    await commit('Name of the band', 'Clear', 0); await commit('Name of the band', 'Owing', 1); await commit('Name of the band', 'Pressed', 2);
    expect('their names are texts to translate, in the file of Memory', debt().meter.bands.map((b: any) => memoryText(b.name)).join() === 'Clear,Owing,Pressed' && debt().meter.bands.map((b: any) => b.from).join() === '0,1,500' && [...getTestState().savingText.map.keys()].map(String).includes('760000'));
    expect('the scale shows them', document.querySelector('[aria-label="Scale"]')!.textContent === 'ClearOwingPressed');
    await type(field('Each day')!, 'up'); await type(field('By')!, '2'); await type(field('Unit')!, 'percent');
    expect('2 % a day', JSON.stringify(debt().meter.daily) === JSON.stringify({ by: 2, unit: 'percent', to: 0, when: null, way: 'up' }));
    expect('hidden from the player unless said otherwise', debt().meter.show.see === 'never');
    await type(field('Player sees it')!, 'always'); await type(field('Shown as')!, 'number');
    await click([...document.querySelectorAll('label')].find((l) => (l.textContent ?? '').includes('short message'))!.querySelector('input')!);
    await commit('Name for the player', 'What you owe');
    expect('shown as a number, with a message and a name of its own', debt().meter.show.message && memoryText(debt().meter.show.title) === 'What you owe' && document.querySelector('[aria-label="Example"]')!.textContent === 'What you owe: 0 (+5)');

    // a situation, with a band in it, made on the page
    await click(button('Situations'));
    await type(field('New name')!, 'The collector is after you'); await click(button('＋ situation'));
    const chased = () => byName('The collector is after you');
    expect('a new situation says that it is always true', !!chased() && text().includes('It has no When'));
    await type(field('Add condition')!, 'state');
    await click(document.querySelector('button[title="Pick from Memory"]')!);
    await type([...fields('Search Memory')].pop()!, 'debt');
    await click([...document.querySelectorAll('[role="option"]')].find((o) => (o.textContent ?? '').includes('Debt')));
    expect('a meter is asked about by its bands', chased().when.all[0].op === 'band_is' && chased().when.all[0].uid === debt().uid);
    await type(field('Comparison')!, 'band_ge'); await type(field('Band')!, 'b3');
    expect('... is at least Pressed', JSON.stringify(chased().when.all[0]) === JSON.stringify({ kind: 'state', uid: debt().uid, op: 'band_ge', value: 'b3' }));
    await click(button('▸ Then'));
    await type(field('Add effect')!, 'set_state');
    await click([...document.querySelectorAll('button[title="Pick from Memory"]')].pop());
    await type([...fields('Search Memory')].pop()!, 'oars_rest/Collector sent');
    await click(button('＋ yes / no'));
    const sent = byName('Collector sent');
    expect('a new yes / no made from the picker, in the folder it names', !!sent && sent.type === 'flag' && sent.switchId !== undefined && chased().then[0].uid === sent.uid && chased().then[0].value === true);
    expect('a switch used by an old event or Story events is never taken', ![9001, 9002, 9500].includes(sent.switchId));
    await click(button('Meters')); await click([...document.querySelectorAll('[role="button"]')].find((d) => (d.textContent ?? '').includes('Debt')));
    expect('the meter knows who reads it; a click goes there', document.querySelector('[aria-label="Read by"]')!.textContent!.includes('The collector is after youDebt is at least Pressed'));

    // problems
    await click([...document.querySelectorAll('button.tab')].find((b) => (b.textContent ?? '').includes('Problems')));
    expect('problems: changed but never asked about', text().includes('Collector sent') && text().includes('nothing asks about it'));
    await click(button('▸ Details'));
    await type(field('Days away')!, '3');
    expect('days away', getTestState().worldStateIds.daysAway === 3);
    await click(button('Import RPG Maker'));
    const imported = group('imported');
    expect('import: names keep their ids, engine ones tagged', !!imported && imported.entries.some((e: any) => e.key === 'gender' && e.switchId === 1 && e.tags.includes('engine')) && imported.entries.some((e: any) => e.key === 'door_opened' && e.switchId === 9500));
    const total = entries().length;
    await click(button('Import RPG Maker'));
    expect('import twice adds nothing', entries().length === total && text().includes('Nothing new'));
    expect('everything Studio would save passes the load validators', valid());

    // delete
    await click(button('Situations')); await click([...document.querySelectorAll('[role="button"]')].find((d) => (d.textContent ?? '').includes('The collector')));
    await click(button('Delete'));
    expect('deleted', !chased());
    await act(async () => reactRoot.unmount());

    // ---- in a When and a Then ----------------------------------------------------------------------------------------------------
    let saved: any = getTestState().projectData.characters.doran.lines[0].when;
    let effects: any[] = [];
    const Editors = () => {
      const data = useWorldLogicData();
      const [when, setWhen] = React.useState(saved);
      const [then, setThen] = React.useState<any[]>([]);
      return <WorldShell><ConditionEditor value={when} data={data} onChange={(next: any) => { saved = next; setWhen(next); const s = getTestState(); const doran = s.projectData.characters.doran; setTestState({ ...s, projectData: { ...s.projectData, characters: { doran: { ...doran, lines: doran.lines.map((l: any, i: number) => (i ? l : { ...l, when: next })) } } } }); }} /><EffectEditor value={then} data={data} onChange={(next: any) => { effects = next; setThen(next); }} /></WorldShell>;
    };
    const second = createRoot(root());
    await act(async () => { second.render(wrap(<Editors />)); });
    await click(button('◆ Save as a situation'));
    await type(field('Name of the situation')!, 'Dark harbour');
    await click(button('Save'));
    const harbour = byName('Dark harbour');
    const lines = getTestState().projectData.characters.doran.lines;
    expect('"Save as a situation": the When becomes one', harbour?.type === 'situation' && JSON.stringify(harbour.when) === JSON.stringify(dark) && JSON.stringify(saved) === JSON.stringify({ all: [{ kind: 'situation', uid: harbour.uid }] }));
    expect('... and the same When elsewhere, in another order, too', JSON.stringify(lines[1].when) === JSON.stringify({ kind: 'situation', uid: harbour.uid }) && getTestState().savingData.map.get('characters/doran') === 'UPDATE');
    await type(field('Add effect')!, 'set_state');
    await click([...document.querySelectorAll('button[title="Pick from Memory"]')].pop());
    await type(field('Search Memory')!, 'debt'); await click([...document.querySelectorAll('[role="option"]')].find((o) => (o.textContent ?? '').startsWith('◐'))!);
    await type(field('Band')!, 'b3');
    expect('a Then sets a meter to where a band begins', effects[0].value === 500 && EFFECT_LIST_VALIDATOR.safeParse(effects).success && CONDITION_VALIDATOR.safeParse(saved).success);
    await act(async () => second.unmount());

    // ---- pure functions ------------------------------------------------------------------------------------------------------------
    const table = new Map(entries().map((entry) => [entry.uid, { entry, name: entry.label ?? entry.key }]));
    const data: any = { row: (id: number) => table.get(id), rows: [...table.values()], bands: (entry: any) => [...(entry.meter?.bands ?? [])].sort((a: any, b: any) => a.from - b.from).map((b: any) => ({ ...b, name: b.key })), questInfo: {}, questName: (q: string) => q, speakerName: (q: string) => q, maps: [], lines: () => [] };
    const owes = (op: string, value: string) => ({ kind: 'state', uid: debt().uid, op, value });
    expect('can it ever be true? bands that exclude each other', canBe({ all: [owes('band_is', 'b1'), owes('band_ge', 'b2')] } as any, data, {})!.possible === false && canBe({ any: [owes('band_is', 'b1'), owes('band_ge', 'b2')] } as any, data, {})!.certain === true);
    expect('... numbers outside the limits', canBe({ kind: 'state', uid: debt().uid, op: 'gt', value: 5000 } as any, data, {})!.possible === false && canBe({ kind: 'chance', percent: 5 } as any, data, {}) === undefined);
    expect('luck and "this character" are not for situations', !!situationProblem({ kind: 'chance', percent: 5 } as any, data) && !!situationProblem({ kind: 'state', uid: 10, op: 'is', value: true } as any, data) && !situationProblem({ kind: 'state', uid: 10, op: 'is', value: true, owner: 'doran' } as any, data));
    expect('things that only look like a condition stay', withSituationIn({ jobs: [{ kind: 'quest', quest: 'a', action: 'start' }], here: { kind: 'quest', quest: 'a', is: 'active' } }, { kind: 'quest', quest: 'a', is: 'active' }, 7)!.count === 1);

    // facts (H4.3)
    const know = (ask: string, who?: string) => ({ kind: 'fact', uid: 70001, ask, ...(who && { who }) }) as any;
    const does = (action: string, who?: string) => ({ kind: 'fact', uid: 70001, do: action, ...(who && { who }) }) as any;
    const camp = STATE_GROUP_VALIDATOR.shape.entries.element.parse({ uid: 70001, key: 'camp', label: 'The camp', type: 'fact', scope: 'global', switchId: 70001, default: false, fact: { knownBy: ['doran'] } });
    table.set(70001, { entry: camp, name: 'The camp' });
    expect('a fact: seen once known, with a message, unless said otherwise', camp.fact.show.see === 'always' && camp.fact.show.message === true && camp.fact.heard === null);
    expect('... it needs its switch, and is not kept for each character', !STATE_GROUP_VALIDATOR.shape.entries.element.safeParse({ ...camp, switchId: undefined }).success && !STATE_GROUP_VALIDATOR.shape.entries.element.safeParse({ ...camp, scope: 'character', switchId: undefined }).success);
    expect('"this person" is not for situations', !!situationProblem(know('told'), data) && !situationProblem(know('told', 'doran'), data) && !situationProblem(know('known'), data));
    expect('can it ever be true? known and unknown, who told', canBe({ all: [know('known'), { not: know('known') }] } as any, data, {})!.possible === false && canBe({ all: [know('confirmed'), know('from', 'doran')] } as any, data, {})!.possible === true);
    const facts = collectFacts([know('from', 'doran'), know('knows'), know('knows', 'doran')], data, {}, 'doran');
    expect('Why?: who told only matters once it is known; who knows it from the start', facts.map((f: any) => [f.id, f.start].join('=')).sort().join() === 'fact:70001:from:doran=false,fact:70001:knows:doran=true,fact:70001:knows:this=true,fact:70001=unknown');
    let moment = withKnowledge({}, 'fact:70001:from:lyra', true);
    expect('told by someone: known, and they know it', moment['fact:70001'] === 'heard' && moment['fact:70001:knows:lyra'] === true && answerIn(moment, facts, data)(know('from', 'lyra')));
    moment = withKnowledge(moment, 'fact:70001:from:doran', true);
    expect('... by one person only; a fact that is confirmed stays so', moment['fact:70001:from:lyra'] === false && withKnowledge({ 'fact:70001': 'confirmed' }, 'fact:70001:from:lyra', true)['fact:70001'] === 'confirmed' && withKnowledge({}, 'fact:70001:from:lyra', true, { 'fact:70001': 'confirmed' })['fact:70001'] === undefined);
    moment = withKnowledge(moment, 'fact:70001', 'unknown');
    expect('... unknown again: nobody told', moment['fact:70001:from:doran'] === false && !answerIn(moment, facts, data)(know('from', 'doran')));
    const ids = ['fact:70001', 'fact:70001:from:doran', 'fact:70001:told:@guard', 'fact:70001:knows:this'];
    expect('a checkpoint reads its facts back', ids.every((id) => factId(leafOf(id)) === id));
    expect('in words', [know('told'), { not: know('told') }, { not: know('known') }, { not: know('knows', 'doran') }].map((c) => describeCondition(c, data)).join('; ') === 'the player told this person “The camp”; the player has not told this person “The camp”; the player does not know “The camp”; doran does not know “The camp”' && describeEffect(does('tell'), data) === 'the player tells this person “The camp”');
    const reports = (uses: object[], patch: object = {}, words = '') => { const entry = { ...camp, ...patch }; const byUid = new Map([[70001, uses.map((what) => ({ source: 'character', name: 'doran', kind: 'do' in what ? 'changes' : 'reads', what }))]]); return memoryProblems({ data: { ...data, rows: [], situations: [], facts: [{ entry, fullName: 'x.camp', name: 'The camp' }], speakers: [{ key: 'doran', name: 'Doran' }] }, groups: {}, quests: {}, usage: { byUid, scripts: [] }, shownInTexts: new Set(), text: () => words } as any).map((p: any) => p.text).join(' | '); };
    expect('problems: nobody teaches it; no words; confirmed by nothing; told to nobody', reports([]).includes('Nobody tells it') && reports([know('known')]).includes('never hears it') && reports([does('hear')]).includes('no words') && reports([does('hear'), know('confirmed'), know('told')], {}, 'x').includes('nothing confirms it') && reports([does('hear'), know('told')], {}, 'x').includes('they never can'));
    expect('... and nothing to say when all is well', reports([does('hear'), know('known'), know('knows')], {}, 'x') === '');
    const usageOfFact = buildQuestUsage({ ...getTestState().projectData, characters: { doran: speaker('doran', [{ key: 1, when: know('known'), then: [does('confirm')] }, { key: 2, when: { kind: 'happened', signal: 'fact.told', subject: '70001', detail: 'doran', window: { days: 3 } }, then: [] }]) } }).byUid.get(70001);
    expect('used by: asked twice, changed once', usageOfFact.filter((u: any) => u.kind === 'reads').length === 2 && usageOfFact.filter((u: any) => u.kind === 'changes').length === 1);
    let texts = 0; const said: string[] = [];
    const parser = new ConversationScriptParser({ characters: [], states: [{ uid: 70001, fullName: 'oars.camp', type: 'fact' }], textId: (t: string) => { said[texts] = t; return texts++; }, blockId: () => `b${texts}` });
    const script = 'What is it?\n> The camp [if: oars.camp] [effects: tell oars.camp]\n  Oh.\n[effects: confirm oars.camp]';
    const blocks = parser.parse(script);
    expect('the script of a conversation says it too, and back', !parser.problems.length && blocks[1].options[0].effects[0].do === 'tell' && conversationToScript(blocks, { text: (id: number) => said[id], characterName: (n: string) => n, stateName: () => 'oars.camp' }) === script);
    const people = Object.fromEntries(Array.from({ length: 1000 }, (_, i) => [`c${i}`, speaker(`c${i}`, Array.from({ length: 10 }, (_l, l) => ({ key: l, when: { all: [{ kind: 'state', uid: 1 + ((i * 10 + l) % 10000), op: 'is', value: true }, night] }, then: [{ kind: 'add_state', uid: 1 + l, amount: 1 }] })))]));
    t = Date.now();
    const usage = buildQuestUsage({ ...getTestState().projectData, characters: people });
    const took = Date.now() - t;
    expect(`used-by index: 10,000 entries, 10,000 lines (${took} ms, < 1000)`, usage.byUid.size >= 10000 && took < 1000);
    const fresh = importWorldStates({}, { nextUid: 1, nextSwitch: 201, nextVariable: 101 }, sources);
    const again = importWorldStates(fresh.changed, fresh.ids, sources);
    expect('importWorldStates is idempotent', Object.keys(again.changed).length === 0 && JSON.stringify(again.ids) === JSON.stringify(fresh.ids));
    expect('counters start above the highest imported id (shared Story events numbers too)', fresh.ids.nextSwitch === 9501 && fresh.ids.nextVariable === 9003);
    const alloc = new WorldStateIdAllocator({ nextUid: 1, nextSwitch: 201, nextVariable: 101 }, { switches: new Set([201, 202]), variables: new Set([101]) });
    const e1 = createWorldStateEntry(alloc, 'a', 'flag');
    const e2 = createWorldStateEntry(alloc, 'b', 'number');
    expect('allocator skips reserved ids and never reuses', e1.switchId === 203 && e2.variableId === 102 && alloc.ids.nextSwitch === 204);
    const rows = buildWorldStateRows(worldStates);
    t = Date.now();
    for (let i = 0; i < 20; i++) filterWorldStateRows(rows, `odd flag_${i % 9}`, 50);
    expect(`picker search over 10,000 entries (${((Date.now() - t) / 20).toFixed(1)} ms each)`, (Date.now() - t) / 20 < 50);
  } catch (e: any) { console.log('THROWN:', e.message, e.stack?.split('\n').slice(0, 5).join(' | ')); }
  console.log('console.error entries:', errors.length); errors.slice(0, 4).forEach((x) => console.log(' -', x));
  process.exit(0);
})();
