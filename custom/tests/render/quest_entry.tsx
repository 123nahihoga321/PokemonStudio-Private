// Milestone 4 in a simulated browser: Database › Quests (tabs, stage graph, side panels, used by, problems, Story events
// import), older quests, references by position, event starts on a stage, scale. Exports the quest it builds for the game.
import React from 'react';
import './i18n_stub';
import { JSDOM } from 'jsdom';
const dom = new JSDOM('<div id="root"></div>', { pretendToBeVisual: true, url: 'http://localhost/' });
(global as any).window = dom.window; (global as any).document = dom.window.document;
(global as any).HTMLElement = dom.window.HTMLElement; (global as any).Element = dom.window.Element; (global as any).SVGElement = dom.window.SVGElement;
for (const name of ['HTMLInputElement', 'HTMLSelectElement', 'HTMLTextAreaElement', 'HTMLFormElement', 'Node', 'MouseEvent', 'KeyboardEvent', 'navigator', 'getComputedStyle', 'localStorage', 'sessionStorage']) (global as any)[name] ??= (dom.window as any)[name];
(global as any).ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
(global as any).DOMMatrixReadOnly = class { m22 = 1; constructor() {} };
(global as any).requestAnimationFrame = (fn: () => void) => setTimeout(fn, 0);
(global as any).IS_REACT_ACT_ENVIRONMENT = true;
(globalThis as any).__SKIP_SELECT_OPTIONS__ = true;
(window as any).confirm = () => true; (window as any).verdiaConfirm = () => true;
const STORY = JSON.stringify({
  values: { bridge_open: 301, rel_lyra_trust: 302, lost: 999 },
  events: { old_talk: [{ t: 'quest', action: 'start', id: 'classic' }, { t: 'if', kind: 'objective', name: 'classic', n: 1, then: [], else: [] }] },
  quests: {
    classic: { start: [{ t: 'flag', name: 'bridge_open', on: 'on' }], finish: [{ t: 'relate', who: 'Lyra', attr: 'trust', n: 5 }, { t: 'item', id: 'potion', n: 2 }], fail: [] },
    waiting: { fail: [{ t: 'value', name: 'lost', n: 1 }] },
  },
});
(window as any).api = {
  isDev: false,
  platform: 'linux',
  worldStateImportSources: (_: unknown, ok: (r: unknown) => void) => (ok({ switches: [], variables: [], storyEvents: STORY }), () => {}),
  shortcut: { on: () => {}, removeListener: () => {} },
  log: { error: () => {}, info: () => {} },
};
const errors: string[] = [];
console.error = (...a: any[]) => { if (!String(a[0]).includes('ReactDOMTestUtils.act')) errors.push(String(a[0]).slice(0, 300) + ' ' + String(a[1] ?? '').slice(0, 200)); };
console.warn = () => {};
// eslint-disable-next-line
const { createRoot } = require('react-dom/client'); const { act } = require('react-dom/test-utils');
const { MemoryRouter } = require('react-router-dom');
const { ThemeProvider } = require('styled-components'); const theme = require('../../../src/AppTheme').default;
const { setTestState, getTestState } = require('./world_stub');
const { SavingMap, SavingTextMap } = require('../../../src/utils/SavingUtils');
require('../../../src/views/components/buttons'); // Studio's component folders import each other: this one goes first, as in the app
const { QuestPage } = require('../../../src/views/pages/database/Quest.page');
const { QuestGraphPage } = require('../../../src/views/pages/database/QuestGraph.page');
const { EventEditor } = require('../../../src/views/components/world/event/EventEditor');
const { QUEST_VALIDATOR } = require('../../../src/models/entities/quest');
const { CHARACTER_VALIDATOR } = require('../../../src/models/entities/character');
const { EVENT_VALIDATOR } = require('../../../src/models/entities/event/event');
const { createQuest, createEvent } = require('../../../src/utils/entityCreation');
const Q = require('../../../src/utils/quests/questDesign');
const { questProblems } = require('../../../src/utils/quests/questProblems');
const { buildQuestUsage } = require('../../../src/utils/quests/questUsage');

const expect = (label: string, ok: boolean) => console.log(ok ? 'PASS' : 'FAIL', label);
const goal = (name: string, args: unknown[]) => ({ objectiveMethodName: `objective_${name}`, objectiveMethodArgs: args, textFormatMethodName: `text_${name}`, hiddenByDefault: false });
const classic = { klass: 'Quest', id: 1, dbSymbol: 'classic', isPrimary: true, resolution: 'default', objectives: [goal('speak_to', [0, 'Marek']), goal('obtain_item', ['plank', 2])], earnings: [] };
const waiting = { ...classic, id: 2, dbSymbol: 'waiting', isPrimary: false, objectives: [goal('see_pokemon', ['eevee', 1])] };
const bridge = { ...createQuest({}, false, 'default'), id: 12, dbSymbol: 'bridge_repair', verdia: Q.newQuestDesign(12, false) };
const entries = [
  { uid: 901, key: 'open', type: 'flag', scope: 'global', switchId: 301, default: false, description: '', tags: [] },
  { uid: 902, key: 'trust', type: 'number', scope: 'global', variableId: 302, default: 0, description: '', tags: [] },
];
const event = {
  ...createEvent({}), dbSymbol: 'lyra_npc', character: 'lyra',
  commands: {
    s1: { type: 'start', trigger: 'signal', priority: 1, state: 'any', signal: 'quest.stage', subject: 'bridge_repair', detail: '', connections: {}, studioData: { x: 0, y: 0, comments: [] } },
    e1: { type: 'effects', effects: [{ kind: 'quest', quest: 'classic', action: 'objective', index: 0 }], connections: {}, studioData: { x: 200, y: 0, comments: [] } },
  },
};
const names = (id: number) => ({ [100045]: ['en', 'Old', 'Classic', 'Waiting', ...Array(9).fill(''), 'Fix the bridge'], [100046]: ['en', 'd', 'About it', 'w', ...Array(9).fill(''), 'Broken bridge'] })[id]!.map((t) => [t]);
setTestState({
  projectPath: '/project',
  projectConfig: { language_config: { defaultLanguage: 'en' }, settings_config: { pokemonMaxLevel: 100 } },
  projectStudio: { languagesTranslation: [{ code: 'en', name: 'English' }] },
  projectData: {
    quests: { classic, waiting, bridge_repair: bridge },
    events: { lyra_npc: event },
    characters: { lyra: CHARACTER_VALIDATOR.parse({ klass: 'Character', id: 1, dbSymbol: 'lyra', csvFileId: 700000 }) },
    conversations: {}, eventPlacements: {},
    worldStates: { v: { klass: 'StateGroup', id: 1, dbSymbol: 'v', path: '', description: '', entries } },
    maps: { verdale: { klass: 'Map', id: 9, dbSymbol: 'verdale' } },
    items: { plank: { klass: 'Item', id: 1, dbSymbol: 'plank' }, potion: { klass: 'Item', id: 2, dbSymbol: 'potion' } },
    pokemon: { eevee: { klass: 'Specie', id: 133, dbSymbol: 'eevee', forms: [] } },
    trainers: { rival: { klass: 'TrainerBattleSetup', id: 4, dbSymbol: 'rival' } }, types: {}, natures: {},
  },
  projectText: { 100045: names(100045), 100046: names(100046) },
  textVersion: 0,
  savingData: new SavingMap(), savingText: new SavingTextMap(),
  selectedDataIdentifier: { quest: 'classic', event: 'lyra_npc' },
  worldStateIds: { nextUid: 903, nextSwitch: 400, nextVariable: 400 },
});

const text = () => document.getElementById('root')!.textContent ?? '';
const buttons = (label: string) => [...document.querySelectorAll('button')].filter((b) => (b.textContent ?? '').trim().startsWith(label)) as HTMLElement[];
const field = (label: string, n = 0) => document.querySelectorAll(`[aria-label="${label}"]`)[n] as HTMLInputElement;
const type = async (el: Element, value: string) => act(async () => {
  const proto = el instanceof window.HTMLSelectElement ? window.HTMLSelectElement.prototype : el instanceof window.HTMLTextAreaElement ? window.HTMLTextAreaElement.prototype : window.HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, 'value')!.set!.call(el, value);
  el.dispatchEvent(new window.Event(el instanceof window.HTMLSelectElement ? 'change' : 'input', { bubbles: true }));
});
const blur = async (el: Element) => act(async () => { el.dispatchEvent(new window.FocusEvent('focusout', { bubbles: true })); });
const fill = async (label: string, value: string, n = 0) => { await type(field(label, n), value); await blur(field(label, n)); };
const click = async (el: Element | undefined) => act(async () => { if (!el) throw new Error('nothing to click'); (el as HTMLElement).dispatchEvent(new window.MouseEvent('click', { bubbles: true })); });
const quest = (symbol = 'bridge_repair') => getTestState().projectData.quests[symbol];
const saved = () => [...getTestState().savingData.map.keys()].map((k: any) => (typeof k === 'string' ? k : JSON.stringify(k))).join(' ');
const pick = async (symbol: string) => act(async () => { setTestState({ ...getTestState(), selectedDataIdentifier: { ...getTestState().selectedDataIdentifier, quest: symbol } }); });

(async () => {
  try {
    const root = createRoot(document.getElementById('root')!);
    await act(async () => { root.render(<MemoryRouter><ThemeProvider theme={theme}><QuestPage /></ThemeProvider></MemoryRouter>); });

    // ---- an older quest ----------------------------------------------------------------------------------------------
    expect('older quest: opens on Studio\'s own page with its goals', text().includes('Classic') && buttons('Stages').length === 1 && text().includes('Marek'));
    expect('older quest: nothing is changed by looking at it', QUEST_VALIDATOR.safeParse(quest('classic')).success && quest('classic').verdia === undefined);
    await click(buttons('Used by')[0]);
    expect('used by: events and Story events, with what they do', text().includes('lyra_npc') && text().includes('completes an objective: objective 1') && text().includes('old_talk') && text().includes('starts it'));
    await click(buttons('Stages')[0]);
    expect('older quest: shown as one stage and one ending', text().includes('no stages yet') && text().includes('stage_1') && text().includes('Finished: finished') && quest('classic').verdia === undefined);
    await click(buttons('Problems')[0] ?? buttons('⚠ Problems')[0]);
    await click(buttons('Import from Story events')[0]);
    expect('Story events import: effects copied, a quest it cannot copy whole is left and explained',
      quest('classic').verdia.outcomes.start[0].uid === 901 && quest('classic').verdia.outcomes.finish[0].effect.amount === 5 && quest('classic').verdia.outcomes.finish[1].effect.item === 'potion' &&
      quest('classic').verdia.stages.length === 0 && quest('waiting').verdia === undefined && text().includes('waiting: not copied') && text().includes('1 quest(s) copied'));
    await click(buttons('Import from Story events')[0]);
    expect('Story events import twice changes nothing', text().includes('0 quest(s) copied') && quest('classic').verdia.outcomes.finish.length === 2);
    await click(buttons('Stages')[0]);
    await fill('Giver', 'lyra');
    const upgraded = quest('classic');
    expect('older quest: the first change gives stages and keys, rewards stay with events', upgraded.verdia.giver === 'lyra' && upgraded.verdia.stages.length === 1 && upgraded.verdia.rewards === 'by_event' &&
      upgraded.objectives.map((o: any) => o.verdia.key).join() === 'speak_to,obtain_item' && upgraded.isPrimary && upgraded.verdia.category === 'main');
    const effect = getTestState().projectData.events.lyra_npc.commands.e1.effects[0];
    expect('... and events that named its objectives by position now use the key', effect.key === 'speak_to' && effect.index === undefined && saved().includes('lyra_npc'));
    expect('... and it still loads', QUEST_VALIDATOR.safeParse(upgraded).success && EVENT_VALIDATOR.safeParse(getTestState().projectData.events.lyra_npc).success);
    await click(buttons('Quest')[0]);
    expect('its goals are now edited in the stages', text().includes('The objectives of this quest are in its stages'));

    // ---- a new quest, built by hand -----------------------------------------------------------------------------------
    await pick('bridge_repair');
    expect('a new quest passes the load check and gives its rewards by itself', QUEST_VALIDATOR.safeParse(quest()).success && quest().verdia.rewards === 'on_finish');
    await click(buttons('Problems')[0] ?? buttons('⚠ Problems')[0]);
    expect('problems: nothing starts it; it has no objective', text().includes('Nothing starts it') && text().includes('has no objective'));
    await click(buttons('Stages')[0]);
    await type(field('New stage or ending'), 'Gather');
    await click(buttons('＋ Stage')[0]);
    expect('a stage takes its key from its name; its name is a text of the quest\'s own file', quest().verdia.stages[1].key === 'gather' && getTestState().projectText[800012][1][0] === 'Gather' && text().includes('Stage: Gather'));
    await type(field('New objective kind'), 'have_item');
    await type(field('New objective text'), 'Find planks');
    await click(buttons('＋ Objective')[0]);
    await type(field('Item'), 'plank');
    await type(field('Count'), '5');
    const planks = quest().objectives[0];
    expect('objective: key from its text, tracks the item, opened for editing', planks.verdia.key === 'find_planks' && planks.verdia.stage === 'gather' && planks.verdia.track.item === 'plank' && planks.verdia.track.count === 5 &&
      planks.objectiveMethodArgs[0] === 'find_planks');
    await click(document.querySelector('[aria-label="Optional"]')!);
    const optional = quest().objectives[0].verdia.optional;
    await click(document.querySelector('[aria-label="Optional"]')!);
    expect('optional on and off', optional === true && quest().objectives[0].verdia.optional === false);
    await type(field('New stage or ending'), 'Deliver');
    await click(buttons('＋ Stage')[0]);
    await type(field('New objective text'), 'Talk to Lyra');
    await click(buttons('＋ Objective')[0]);
    await type(field('Character'), 'lyra');
    for (const word of ['Kind', 'Greedy']) { await type(field('New stage or ending'), word); await click(buttons('＋ Ending')[0]); }
    expect('endings are added by word and opened', quest().verdia.endings.map((e: any) => e.key).join() === 'finished,kind,greedy' && text().includes('Rewards of this ending'));
    const node = (id: string) => document.querySelector(`.react-flow__node[data-id="${id}"]`)!;
    await click(node('stage:gather'));
    expect('clicking a box opens its card', text().includes('Stage: Gather'));
    await type(field('Add a way out'), 'stage:deliver');
    await click(node('stage:deliver'));
    await type(field('Add a way out'), 'ending:greedy');
    await type(field('Add a way out'), 'ending:kind');
    expect('a new way out goes above the otherwise', quest().verdia.stages[2].next.map((r: any) => r.end).join() === 'kind,greedy');
    await click(field('If', 0));
    await type(field('Add condition'), 'state');
    expect('its condition is built with the shared editor', quest().verdia.stages[2].next[0].when.all[0].kind === 'state');
    await act(async () => { setTestState({ ...getTestState() }); });
    await click(node('stage:stage_1'));
    await click(buttons('Delete')[0]);
    await click(node('ending:finished'));
    await click(buttons('Delete')[0]);
    expect('deleted stage and ending: their keys are never handed out again', quest().verdia.stages.map((s: any) => s.key).join() === 'gather,deliver' && Q.uniqueQuestKey(quest(), 'stage_1') === 'stage_1_2' &&
      Q.uniqueQuestKey(quest(), 'finished') === 'finished_2');
    await click(node('ending:kind'));
    await click(buttons('＋ Reward or change')[0]);
    await type(field('Effect kind'), 'give_item');
    await type(field('Item'), 'potion');
    expect('a reward is hidden unless shown', quest().verdia.endings[0].rewards[0].show === false);
    await click(field('Show in the journal'));
    await fill('Reward text (empty = automatic)', 'A potion from Lyra');
    expect('... then shown with its own text', quest().verdia.endings[0].rewards[0].show && getTestState().projectText[800012][quest().verdia.endings[0].rewards[0].label + 1][0] === 'A potion from Lyra');
    await click(node('start'));
    await fill('Giver', 'lyra');
    await type(field('Category'), 'character');
    await click(field('Repeatable'));
    await click(field('Repeatable'));
    await type(field('New value'), 'lies told');
    await click(buttons('＋ Value')[0]);
    const values = getTestState().projectData.worldStates.quests;
    expect('a value of its own: per quest, owned by it, no switch used', values.entries[0].scope === 'quest' && values.entries[0].key === 'lies_told' && values.entries[0].owner.dbSymbol === 'bridge_repair' &&
      values.entries[0].variableId === undefined && getTestState().worldStateIds.nextUid === 904);
    await click(node('fail'));
    await type(field('Days'), '3');
    expect('time limit in days', quest().verdia.timeLimit.days === 3 && text().includes('in-game days from its start'));
    await type(field('Days'), '');
    expect('... and none', quest().verdia.timeLimit === null);
    await click(buttons('⚠ Problems')[0] ?? buttons('Problems')[0]);
    expect('problems left: only that nothing starts it', text().includes('Nothing starts it') && questProblems(quest(), {
      quests: getTestState().projectData.quests, usage: buildQuestUsage(getTestState().projectData), characters: { lyra: getTestState().projectData.characters.lyra }, trainers: {}, items: { plank: {}, potion: {} }, creatures: {}, mapIds: [9],
    }).filter((p: any) => p.level === 'warning').length === 1);
    expect('the finished quest passes the load check, isPrimary in step', QUEST_VALIDATOR.safeParse(quest()).success && quest().isPrimary === false);

    // ---- turn-in stage, broken references -------------------------------------------------------------------------------
    const turnIn = Q.ensureQuestDesign({ ...bridge, verdia: { ...bridge.verdia, turnIn: 'lyra' } });
    Q.addTurnInStage(turnIn);
    expect('"last stage: talk to" sits between the last stage and the ending', turnIn.verdia.stages[0].next[0].to === 'turn_in' && turnIn.verdia.stages[1].next[0].end === 'finished' &&
      turnIn.objectives[0].verdia.key === 'talk_to_lyra' && QUEST_VALIDATOR.safeParse(turnIn).success);
    const broken = Q.ensureQuestDesign(bridge);
    broken.verdia.stages.push(Q.newStage('island'), Q.newStage('dead', [{ when: null, to: 'nowhere' }]));
    broken.objectives.push(Q.newStoryObjective('manual', 'm', 'stage_1'), Q.newStoryObjective('talk_to', 't', 'stage_1'), Q.newStoryObjective('defeat_trainer', 'd', 'stage_1'), Q.newStoryObjective('signal', 's', 'stage_1'));
    broken.verdia.outcomes.start.push({ kind: 'quest', quest: 'classic', action: 'objective', key: 'gone' }, { kind: 'quest', quest: 'deleted', action: 'start' });
    const found = questProblems(broken, { quests: getTestState().projectData.quests, usage: buildQuestUsage({ events: {}, conversations: {}, characters: {}, quests: {} } as any), characters: {}, trainers: {}, items: {}, creatures: {}, mapIds: [] }).map((p: any) => p.text).join('\n');
    expect('problems: unreachable and dead-end stages, objectives nothing completes, missing content',
      ['"island": nothing leads to it', '"island" leads nowhere', '"dead": rule 1 leads nowhere', '"m": nothing completes it', '"t": pick who', '"d": pick a trainer', '"s": pick a signal',
        'objective "gone" of classic', 'quest deleted, which does not exist'].every((part) => found.includes(part)) || (console.log(found), false));
    const layout = Q.questGraphLayout(quest().verdia);
    expect('graph: stages left to right, endings after them', layout.start.x < layout['stage:gather'].x && layout['stage:gather'].x < layout['stage:deliver'].x && layout['stage:deliver'].x < layout['ending:kind'].x);
    const imported = Q.importableObjectives(quest().objectives.concat(quest('classic').objectives));
    expect('importing goals from another quest leaves its story objectives and keys behind', imported.length === 2 && imported.every((o: any) => o.verdia === undefined));

    // ---- quest graph and event editor -----------------------------------------------------------------------------------
    await act(async () => { root.render(<MemoryRouter><ThemeProvider theme={theme}><QuestGraphPage /></ThemeProvider></MemoryRouter>); });
    expect('quest graph: names and a count of problems', text().includes('Fix the bridge') && text().includes('⚠'));
    await act(async () => {
      const s = getTestState();
      const live = s.projectData.events.lyra_npc;
      setTestState({ ...s, projectData: { ...s.projectData, events: { lyra_npc: { ...live, commands: { ...live.commands, e1: { ...live.commands.e1, effects: [{ kind: 'quest', quest: 'bridge_repair', action: 'stage', stage: 'gone' }] } } } } } });
    });
    const Live = () => { const [s] = require('./world_stub').useGlobalState(); return <EventEditor event={s.projectData.events.lyra_npc} />; };
    await act(async () => { root.render(<MemoryRouter><ThemeProvider theme={theme}><Live /></ThemeProvider></MemoryRouter>); });
    const detail = field('Detail') as unknown as HTMLSelectElement;
    expect('event start on "quest.stage" offers the quest\'s stages', [...detail.options].map((o) => o.value).join() === ',gather,deliver');
    await type(detail, 'deliver');
    expect('... and keeps the one picked', getTestState().projectData.events.lyra_npc.commands.s1.detail === 'deliver' && EVENT_VALIDATOR.safeParse(getTestState().projectData.events.lyra_npc).success);
    expect('the event lists its quests', text().includes('Quests of this event') && text().includes('starts on quest.stage: deliver'));
    expect('a deleted stage shows in the event\'s problems', buttons('⚠ Problems').length === 1);

    // ---- scale -----------------------------------------------------------------------------------------------------------
    const many: Record<string, any> = {};
    for (let i = 0; i < 1000; i++) {
      const q = Q.ensureQuestDesign({ ...createQuest({}, false, 'default'), id: i, dbSymbol: `q${i}` });
      for (let s = 0; s < 5; s++) q.verdia.stages.push(Q.newStage(`s${s}`, [{ when: null, end: 'finished' }]));
      for (let o = 0; o < 30; o++) q.objectives.push(Q.newStoryObjective('manual', `o${o}`, `s${o % 5}`));
      many[q.dbSymbol] = q;
    }
    const events: Record<string, any> = {};
    for (let i = 0; i < 5000; i++) events[`e${i}`] = { dbSymbol: `e${i}`, character: '', states: [{ condition: { all: [{ kind: 'quest', quest: `q${i % 1000}`, is: 'active' }] } }], commands: Object.fromEntries(Array.from({ length: 12 }, (_, n) => [`c${n}`, { type: 'effects', effects: [{ kind: 'quest', quest: `q${(i + n) % 1000}`, action: 'objective', key: `o${n}` }], connections: {}, studioData: {} }])) };
    let began = performance.now();
    const usage = buildQuestUsage({ events, conversations: {}, characters: {}, quests: many } as any);
    const usageTime = performance.now() - began;
    began = performance.now();
    const context = { quests: many, usage, characters: {}, trainers: {}, items: {}, creatures: {}, mapIds: [] };
    Object.values(many).forEach((q) => questProblems(q, context));
    const problemTime = performance.now() - began;
    console.log(`INFO used by, 1,000 quests and 5,000 events: ${usageTime.toFixed(0)} ms; problems of every quest: ${problemTime.toFixed(0)} ms`);
    expect('used by + problems under 300 ms', usageTime + problemTime < 300);

    if (process.env.VERDIA_EXPORT) {
      const fs = require('fs');
      const dir = process.env.VERDIA_EXPORT;
      for (const sub of ['Studio/quests', 'Studio/worldStates', 'Studio/characters', 'Text/Dialogs']) fs.mkdirSync(`${dir}/Data/${sub}`, { recursive: true });
      const s = getTestState();
      fs.writeFileSync(`${dir}/Data/Studio/quests/bridge_repair.json`, JSON.stringify(QUEST_VALIDATOR.parse(s.projectData.quests.bridge_repair)));
      fs.writeFileSync(`${dir}/Data/Studio/worldStates/v.json`, JSON.stringify({ ...s.projectData.worldStates.v, id: 90 }));
      const { stringify } = require('csv-stringify/sync');
      fs.writeFileSync(`${dir}/Data/Text/Dialogs/800012.csv`, stringify(s.projectText[800012]));
    }
  } catch (e: any) { console.log('THROWN:', e.message, e.stack?.split('\n').slice(0, 6).join(' | ')); }
  console.log('console.error entries:', errors.length); errors.slice(0, 4).forEach((x) => console.log(' -', x));
})();
