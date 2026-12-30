// Habitat H1 in a simulated browser: background types, lines and their cards, inline scenes, Why?, quest-owned lines with
// undo, the memory sentence, the "Say a line" node and the problems. Exports what Studio saves (the H1 playtest) and random
// situations with the lines Why? would choose; custom/tests/world/world_lines_studio_test.rb plays both in the game's code.
import React from 'react';
import './i18n_stub';
import { JSDOM } from 'jsdom';
const dom = new JSDOM('<div id="root"></div><div id="dialogs"></div>', { pretendToBeVisual: true, url: 'http://localhost/' });
(global as any).window = dom.window; (global as any).document = dom.window.document;
(global as any).HTMLElement = dom.window.HTMLElement; (global as any).Element = dom.window.Element;
for (const name of ['HTMLInputElement', 'HTMLSelectElement', 'HTMLTextAreaElement', 'HTMLFormElement', 'Node', 'MouseEvent', 'KeyboardEvent', 'navigator', 'getComputedStyle', 'SVGElement', 'DocumentFragment']) (global as any)[name] ??= (dom.window as any)[name];
(global as any).ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
(global as any).DOMMatrixReadOnly = class { m22 = 1; constructor() {} };
(global as any).requestAnimationFrame = (fn: () => void) => setTimeout(fn, 0);
(global as any).IS_REACT_ACT_ENVIRONMENT = true;
(globalThis as any).__SKIP_SELECT_OPTIONS__ = true;
(window as any).confirm = () => true; (window as any).verdiaConfirm = () => true;
(window as any).api = {
  checkpoints: (_input: any, done: any) => done({ files: [], saves: [] }),
  isDev: false, platform: 'linux', shortcut: { on: () => {}, removeListener: () => {} },
  fileExists: (_: unknown, ok: (r: { result: boolean }) => void) => (ok({ result: true }), () => {}),
  chooseFile: (_: unknown, ok: (r: { path: string }) => void) => (ok({ path: '/project/graphics/characters/old_a.png' }), () => {}),
  copyFile: (p: { destFile: string }, ok: (r: { destFile: string }) => void) => (ok({ destFile: p.destFile }), () => {}),
  worldStateImportSources: (_: unknown, done: (r: never) => void) => (done({ switches: [], variables: [] } as never), () => {}),
  log: { error: () => {}, info: () => {} },
};
const errors: string[] = [];
console.error = (...a: any[]) => { if (!/ReactDOMTestUtils.act|not wrapped in act/.test(String(a[0]))) errors.push(String(a[0]).slice(0, 300) + ' ' + String(a[1] ?? '').slice(0, 200)); };
console.warn = () => {};
/* eslint-disable @typescript-eslint/no-require-imports */
const { createRoot } = require('react-dom/client'); const { act } = require('react-dom/test-utils');
const { MemoryRouter } = require('react-router-dom');
const { ThemeProvider } = require('styled-components'); const theme = require('../../../src/AppTheme').default;
const { setTestState, getTestState, useGlobalState } = require('./world_stub');
const { SavingConfigMap, SavingMap, SavingTextMap } = require('../../../src/utils/SavingUtils');
const { CharactersPage } = require('../../../src/views/pages/database/Characters.page');
const { QuestDesigner } = require('../../../src/views/components/database/quest/design/QuestDesigner');
const { QuestProblems } = require('../../../src/views/components/database/quest/design/QuestReports');
const { useGraphHistory, useCompanions } = require('../../../src/hooks/useGraphHistory');
const { ConditionEditor, conditionProblems } = require('../../../src/views/components/worldLogic/ConditionEditor');
const { useWorldLogicData, buildMemoryNames } = require('../../../src/views/components/worldLogic/worldLogicData');
const { WorldShell } = require('../../../src/views/components/worldLogic/WorldShell');
const { EventWorldPanel } = require('../../../src/views/components/world/event/world/EventWorldPanel');
const { EventProvider } = require('../../../src/views/components/world/event/common/EventContext');
const { describeCondition, worldCommandOutputs } = require('../../../src/views/components/world/event/commands/world/worldCommandSummary');
const { CHARACTER_VALIDATOR } = require('../../../src/models/entities/character');
const { CHARACTER_TYPE_VALIDATOR } = require('../../../src/models/entities/characterType');
const { CONVERSATION_VALIDATOR } = require('../../../src/models/entities/conversation');
const { LINE_VALIDATOR } = require('../../../src/models/entities/line');
const { CONDITION_VALIDATOR } = require('../../../src/models/entities/worldLogic');
const { STATE_GROUP_VALIDATOR } = require('../../../src/models/entities/worldState');
const { EVENT_VALIDATOR } = require('../../../src/models/entities/event/event');
const { QUEST_VALIDATOR } = require('../../../src/models/entities/quest');
const { worldEventProblems } = require('../../../src/utils/events/worldEventProblems');
const { lineProblems } = require('../../../src/utils/lines/lineProblems');
const { chooseFrom, lineCondition, lineFacts } = require('../../../src/utils/lines/chooseLine');
const { answerIn, collectFacts, withKnowledge } = require('../../../src/utils/lines/situation');
const { duplicateLine, updateLine, withBarkLines } = require('../../../src/utils/lines/lineEdits');
const { questProblems } = require('../../../src/utils/quests/questProblems');
const { buildQuestUsage } = require('../../../src/utils/quests/questUsage');
const { newQuestDesign, newStage } = require('../../../src/utils/quests/questDesign');
const { createQuest, createEvent } = require('../../../src/utils/entityCreation');

const expect = (label: string, ok: boolean) => console.log(ok ? 'PASS' : 'FAIL', label);
// a meter and situations (H4.2), only asked about in the random situations: inside each other, one in a circle
const named = (uid: number, key: string, when: object) => ({ uid, key, type: 'situation', scope: 'global', default: false, when, then: [], repeat: 'once' });
const parity = STATE_GROUP_VALIDATOR.parse({ klass: 'StateGroup', id: 9, dbSymbol: 'zz_parity', path: '', description: '', entries: [
  { uid: 60, key: 'debt', type: 'number', scope: 'global', variableId: 160, default: 0, min: 0, max: 3, meter: { bands: [{ key: 'b3', from: 3 }, { key: 'b1', from: 0 }, { key: 'b2', from: 1 }], nextBand: 4 } },
  named(61, 'owing', { all: [{ kind: 'state', uid: 60, op: 'band_ge', value: 'b2' }, { kind: 'state', uid: 1, op: 'is', value: true }] }),
  named(62, 'dark', { any: [{ kind: 'situation', uid: 61 }, { all: [{ kind: 'period', periods: ['night'] }, { kind: 'state', uid: 60, op: 'eq', value: 0 }] }] }),
  named(63, 'neither', { not: { kind: 'situation', uid: 62 } }),
  named(64, 'circle', { any: [{ kind: 'situation', uid: 65 }, { kind: 'money', op: 'ge', value: 100 }] }),
  named(65, 'circle_back', { all: [{ kind: 'situation', uid: 64 }, { kind: 'item', item: 'potion', count: 1 }] }),
  // facts (H4.3): what the player makes of them, who told, who knows, whom they told
  { uid: 66, key: 'camp', type: 'fact', scope: 'global', switchId: 166, default: false, then: [], fact: { knownBy: ['someone'] } },
  { uid: 67, key: 'lamp', type: 'fact', scope: 'global', switchId: 167, default: false, then: [], fact: {} },
  named(68, 'told_all', { all: [{ kind: 'fact', uid: 66, ask: 'known' }, { not: { kind: 'fact', uid: 67, ask: 'told', who: 'lyra' } }] }),
] });
const verdale = {
  klass: 'StateGroup', id: 1, dbSymbol: 'verdale', path: '', description: '',
  entries: [
    { uid: 1, key: 'bridge_repaired', type: 'flag', scope: 'global', switchId: 101, default: false, description: '', tags: [] },
    { uid: 2, key: 'gifts', type: 'number', scope: 'character', default: 0, description: '', tags: [] },
    { uid: 3, key: 'mood', type: 'choice', scope: 'global', variableId: 101, default: 'calm', choices: ['calm', 'tense', 'party'], description: '', tags: [] },
    { uid: 4, key: 'coins', type: 'number', scope: 'global', variableId: 102, default: 0, description: '', tags: [] },
  ],
};
const design = { ...newQuestDesign(1, false), giver: 'tomas', stages: [newStage('ask', [{ when: null, to: 'find' }]), newStage('find', [{ when: null, end: 'returned' }])], endings: [{ key: 'returned', journal: null, rewards: [] }] };
const oldRod = { ...createQuest({}, false, 'default'), id: 1, dbSymbol: 'old_rod', verdia: design };
const questNames: string[][] = [['en'], ['None'], ['The Old Rod']];
setTestState({
  projectPath: '/project',
  projectConfig: { language_config: { defaultLanguage: 'en' } },
  projectStudio: { languagesTranslation: [{ code: 'en', name: 'English' }, { code: 'fr', name: 'Français' }] },
  projectData: {
    events: {}, worldStates: { verdale, parity }, eventPlacements: {}, conversations: {},
    characters: {
      tomas: CHARACTER_VALIDATOR.parse({ klass: 'Character', id: 1, dbSymbol: 'tomas', csvFileId: 700001, barks: [{ text: 2, weight: 3, cooldown: 20 }], nextTextId: 3 }),
    },
    characterTypes: {},
    maps: { verdale_map: { klass: 'Map', id: 3, dbSymbol: 'verdale_map' }, beach: { klass: 'Map', id: 4, dbSymbol: 'beach' } },
    trainers: { coral: { klass: 'TrainerBattleSetup', id: 1, dbSymbol: 'coral' } },
    quests: { old_rod: oldRod }, items: { potion: {} }, pokemon: { pikachu: {} },
  },
  projectText: { 700001: [['en', 'fr'], ['Tomas', 'Tomas'], ['', ''], ['Nice catch, eh?', 'Belle prise !']], 100045: questNames },
  textVersion: 0,
  savingData: new SavingMap(), savingText: new SavingTextMap(), savingConfig: new SavingConfigMap(),
  selectedDataIdentifier: { character: 'tomas', conversation: '__undef__', event: '__undef__', quest: 'old_rod' },
  worldStateIds: { nextUid: 10, nextSwitch: 201, nextVariable: 201 },
});

const root = () => document.getElementById('root')!;
const text = () => root().textContent ?? '';
const button = (label: string, scope: ParentNode = document) => [...scope.querySelectorAll('button')].find((b) => (b.textContent ?? '').trim().startsWith(label)) as HTMLElement | undefined;
const field = (label: string, scope: ParentNode = document) => scope.querySelector(`[aria-label="${label}"]`) as HTMLInputElement | null;
const need = <T,>(value: T | null | undefined, what: string): T => { if (!value) throw new Error(`not on screen: ${what}`); return value; };
const type = async (el: Element | null, value: string, what = 'field') => act(async () => {
  need(el, what);
  const proto = el instanceof window.HTMLSelectElement ? window.HTMLSelectElement.prototype : el instanceof window.HTMLTextAreaElement ? window.HTMLTextAreaElement.prototype : window.HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, 'value')!.set!.call(el, value);
  el!.dispatchEvent(new window.Event(el instanceof window.HTMLSelectElement ? 'change' : 'input', { bubbles: true }));
});
const blur = async (el: Element) => act(async () => { el.dispatchEvent(new window.FocusEvent('focusout', { bubbles: true })); });
const click = async (el: Element | null | undefined, what = 'button') => act(async () => { (need(el, what) as HTMLElement).click(); });
const write = async (el: Element | null, value: string) => { await act(async () => (el as HTMLElement | null)?.focus()); await type(el, value, 'text'); await blur(el!); };
const speaker = (key: string) => (key.startsWith('@') ? getTestState().projectData.characterTypes[key.slice(1)] : getTestState().projectData.characters[key]);
const words = (key: string, line: number, column = 0) => { const s = speaker(key); return getTestState().projectText[s.csvFileId][s.lines.find((l: any) => l.key === line).text + 1][column]; };
const lastLine = (key: string) => speaker(key).lines.slice(-1)[0];
const card = (line: number) => need(document.querySelector(`[data-line="${line}"]`), `line ${line}`);
const pickIn = (scope: ParentNode, label: string) => need(field(label, scope), label);
const said = () => root().querySelector('[aria-label="They said"]')?.textContent ?? '';
const why = (kind: string) => root().querySelector(`[data-why="${kind}"]`)?.textContent ?? '';

const sorted = (value: object) => JSON.stringify(Object.entries(value).filter(([, v]) => v !== undefined).sort());

/** Adds a line of the open kind and writes it; returns its key */
const addLine = async (key: string, kind: string, value: string) => {
  await click(button(kind), kind); // tab
  await click(button(`＋ ${{ Talk: 'Talk', Greetings: 'Greeting', Barks: 'Bark' }[kind]}`), `add ${kind}`);
  const line = lastLine(key).key;
  await write(card(line).querySelector('[aria-label="Line text"]'), value);
  return line as number;
};
/** A question with answers at the end of the scene in a line */
const addChoice = async (scope: Element) => {
  await click([...scope.querySelectorAll('[data-scene] > .writing > .steps > .row > .plus')].pop(), '＋ in the scene');
  await click([...scope.querySelectorAll('[role="option"]')].find((x) => x.textContent!.includes('Question with answers')), 'Question with answers');
};
/** Starts the When of an open line with one question */
const question = async (line: number, kind: string) => {
  await click(field('When', card(line)), 'add a When');
  await type(field('Add condition', card(line)), kind);
};

(async () => {
  try {
    const reactRoot = createRoot(root());
    const Live = () => { const [state] = useGlobalState(); void state; return <CharactersPage />; };
    const wrap = (node: React.ReactNode) => <ThemeProvider theme={theme}><MemoryRouter>{node}</MemoryRouter></ThemeProvider>;
    await act(async () => { reactRoot.render(wrap(<Live />)); });

    // ---- background type (playtest step 1) ---------------------------------------------------------------------------
    await type(field('New character id'), 'old_villager');
    await click(button('＋ Background type'));
    expect('a new background type: file from 720000, selected as @type, its own heading', speaker('@old_villager')?.csvFileId === 720000 &&
      getTestState().selectedDataIdentifier.character === '@old_villager' && getTestState().savingData.map.has('characterTypes/old_villager') && text().includes('Background types (1)'));
    await click(button('＋ Sprite')); await click(field('Sprite 1'), 'sprite file');
    expect('sprites are a list', speaker('@old_villager').sprites.join() === 'old_a');
    await click(button('Lines'));
    const weather = await addLine('@old_villager', 'Talk', 'Nice weather.');
    const broken = await addLine('@old_villager', 'Talk', 'That bridge has been broken for weeks.\n\nSad, really.');
    await question(broken, 'state');
    await type(pickIn(card(broken), 'Value'), 'off');
    const fixed = await addLine('@old_villager', 'Talk', 'Thanks to you the bridge is fixed!');
    await question(fixed, 'state');
    const morning = await addLine('@old_villager', 'Greetings', 'Morning!');
    await question(morning, 'period');
    await click(field('night', card(morning)), 'night'); await click(field('morning', card(morning)), 'morning');
    await addLine('@old_villager', 'Barks', 'Hm, that bridge...');
    const villager = speaker('@old_villager');
    expect('lines get stable keys and texts in the type\'s own file', villager.lines.map((l: any) => l.key).join() === '1,2,3,4,5' && villager.nextLineKey === 6 && words('@old_villager', 2).includes('Sad, really.'));
    expect('kinds, priorities and When are stored as the game reads them', villager.lines[0].priority === 'turns' && villager.lines[2].priority === 'turns' &&
      villager.lines[1].when.all[0].value === false && villager.lines[3].kind === 'greeting' && villager.lines[3].when.all[0].periods.join() === 'morning' && villager.lines[4].kind === 'bark');
    expect('the page counts them', text().includes('Lines 5') && !!button('Talk 3') && !!button('Greetings 1') && !!button('Barks 1'));

    // ---- Why? ----------------------------------------------------------------------------------------------------------
    expect('Why? lists only the facts the lines read', !!field('verdale.bridge_repaired') && !!field('time of day') && !field('weather'));
    expect('Why?: never heard comes first, the one with the more precise When before the other; the reason for the rest', !why('talk').includes('at random') &&
      why('talk').startsWith('Talk● “That bridge') && why('talk').includes('one never heard comes first') === false && why('talk').includes('a more specific line fits') && why('talk').includes('not true: verdale.bridge_repaired is on'));
    await click(button('Talk to them')); const first = said(); const afterOne = why('talk'); await click(button('Talk to them'));
    expect('Why?: then the other one, and they take turns', [first, said()].some((s) => s.includes('Nice weather')) && [first, said()].some((s) => s.includes('That bridge')) &&
      afterOne.includes('one never heard comes first') && afterOne.includes('One of these') === false);
    await click(button('Start over'));
    await click(field('verdale.bridge_repaired'), 'bridge flag');
    expect('Why?: what has just become true comes first by itself (it was "News" before H4.4)', why('talk').startsWith('Talk● “Thanks to you') && why('talk').includes('a more specific line fits'));
    await type(field('time of day'), 'morning');
    await click(button('Talk to them'));
    expect('Why?: a talk is the greeting, then the talk line', said().includes('Morning!') && said().includes('Thanks to you') && said().indexOf('Morning!') < said().indexOf('Thanks to you'));
    await click(button('Talk to them'));
    expect('Why?: no second greeting in the same visit; the news was heard, now the other takes its turn', !said().includes('Morning!') && said().includes('Nice weather'));
    await click(button('Come back later')); await click(button('Talk to them'));
    expect('Why?: they greet again after coming back', said().includes('Morning!'));
    await click(button('Start over'));
    // several wordings (H4.4)
    await click(button('Talk 3'));
    if (card(weather).querySelector('[aria-expanded="false"]')) await click(card(weather).querySelector('[aria-expanded="false"]'), 'the weather line');
    await click(button('＋ Another wording', card(weather)));
    await write(card(weather).querySelectorAll('[aria-label="Line text"]')[1], 'Not a cloud today.');
    const twoWays = speaker('@old_villager').lines[0];
    expect('another wording is a text of its own in the same line', twoWays.wordings.length === 1 && twoWays.text === 2 && getTestState().projectText[speaker('@old_villager').csvFileId][twoWays.wordings[0].text + 1][0] === 'Not a cloud today.' && text().includes('(2 wordings)'));
    const heardWords: string[] = [];
    for (let i = 0; i < 4; i++) { await click(button('Talk to them')); heardWords.push(said()); }
    expect('Why?: the line is said in other words when its turn comes again', heardWords.filter((x) => x.includes('Nice weather')).length === 1 && heardWords.filter((x) => x.includes('Not a cloud')).length === 1);
    const before = JSON.stringify(getTestState().projectData);
    await click(button('Start over'));
    expect('Why? never changes the project', JSON.stringify(getTestState().projectData) === before && !said());

    // ---- character: old barks, memory lines (step 2) --------------------------------------------------------------------
    await click([...document.querySelectorAll('[role="button"]')].find((row) => row.textContent?.startsWith('Tomas')), 'Tomas in the list');
    expect('barks of milestone 3 show as bark lines and the file is not touched by looking', !!button('Barks 1') && speaker('tomas').barks.length === 1 && !speaker('tomas').lines.length);
    const fish = await addLine('tomas', 'Talk', "Fish aren't biting today.");
    expect('the first change saves the barks as lines (same words, weight and pause)', speaker('tomas').barks.length === 0 && speaker('tomas').lines[0].kind === 'bark' && speaker('tomas').lines[0].text === 2 &&
      speaker('tomas').lines[0].weight === 3 && speaker('tomas').lines[0].cooldown === 20 && words('tomas', 1, 1) === 'Belle prise !' && fish === 2);
    const coral = await addLine('tomas', 'Talk', 'You beat Coral? Impressive.');
    await question(coral, 'happened');
    await type(field('What happened', card(coral)), 'battle.won');
    await type(field('Who or what', card(coral)), 'coral');
    await type(field('Repeat', card(coral)), 'once');
    const again = await addLine('tomas', 'Talk', 'You again? Must like fishing.');
    await question(again, 'happened');
    await type(field('Who or what', card(again)), 'tomas');
    await type(field('Times', card(again)), '3');
    await type(field('When', card(again).querySelector('[aria-label="How often"]')!.parentElement!), 'today');
    expect('the memory sentence writes the game\'s question', sorted(lastLine('tomas').when.all[0]) === sorted({ kind: 'happened', signal: 'character.talked', subject: 'tomas', count: 3, window: { days: 0 } }));
    expect('and reads as words', card(again).textContent!.includes('when talked to Tomas at least 3 times today') && card(coral).textContent!.includes('when beat coral'));
    for (let i = 0; i < 3; i++) await click(button('Talk to them'));
    expect('Why?: talking counts talks; the third-time line needs three finished talks', said().includes("Fish aren't biting"));
    await click(button('Talk to them'));
    expect('Why?: ... and comes at the fourth', said().includes('You again?'));
    await click(button('Next day')); await click(button('Talk to them'));
    expect('Why?: "today" starts again the next day', said().includes("Fish aren't biting"));
    await click(button('Start over'));

    // ---- inline scene, make reusable, duplicate --------------------------------------------------------------------------
    const story = await addLine('tomas', 'Talk', 'Want to hear a story?');
    await type(field('Then play', card(story)), 'inline');
    expect('a scene written in the line starts with one line of theirs', lastLine('tomas').scene.blocks.length === 1 && lastLine('tomas').scene.blocks[0].speaker.character === 'tomas');
    await addChoice(card(story));
    const scene = lastLine('tomas').scene;
    const optionText = scene.blocks[1].options[0].text;
    expect('its choice has texts in the speaker\'s file, ids never shared', getTestState().projectText[700001][optionText + 1][0] === 'Yes' && speaker('tomas').nextTextId === optionText + 2 && scene.nextBlockId === 3);
    await write(card(story).querySelectorAll('[aria-label="Line text"]')[1], 'It was a giant Magikarp...');
    const copy = duplicateLine(speaker('tomas'), story, (id: number) => getTestState().projectText[700001][id + 1]?.[0] ?? '');
    expect('a copy has its own texts', copy.key === speaker('tomas').nextLineKey && copy.texts.length === 4 && copy.texts.some(([, t]: [number, string]) => t.includes('Magikarp')));
    await act(async () => setTestState({ ...getTestState(), projectText: { ...getTestState().projectText, 700001: getTestState().projectText[700001].map((row: string[], i: number) => (i === optionText + 1 ? ['Yes', 'Oui'] : row)) } }));
    await click(button('Make reusable', card(story)));
    await write(field('Name of the scene', card(story)), 'tomas_story');
    await click(button('Move it there', card(story)));
    const moved = getTestState().projectData.conversations.tomas_story;
    expect('Make reusable: the line plays the new conversation by name', lastLine('tomas').scene.conversation === 'tomas_story' && moved.csvFileId === 600000 && moved.character === 'tomas' && moved.blocks.length === 2);
    expect('... with its texts in every language', getTestState().projectText[600000][moved.blocks[0].text + 1][0].includes('Magikarp') && getTestState().projectText[600000][moved.blocks[1].options[0].text + 1][1] === 'Oui' &&
      CONVERSATION_VALIDATOR.safeParse(moved).success && getTestState().savingText.map.has('600000'));
    (window as any).verdiaConfirm = undefined;
    await click(button('Delete', card(story)));
    const box = need(document.querySelector('[role="alertdialog"]'), 'the in-window confirm box');
    expect('deleting asks inside the window, and focus is on its button', box.textContent!.includes('Delete this line?') && document.activeElement === button('Delete', box));
    await click(button('Delete', box));
    (window as any).verdiaConfirm = () => true;
    expect('deleting a line; its key is not given again', !speaker('tomas').lines.some((l: any) => l.key === story) && speaker('tomas').nextLineKey === story + 1);
    await act(async () => reactRoot.unmount());

    // ---- quest page: lines owned by stages (step 3) ------------------------------------------------------------------------
    const root2 = createRoot(root());
    const history: { current: any } = { current: undefined };
    let node = 'stage:ask';
    let show: (n: string) => void = () => {};
    const Quest = () => {
      const [state] = useGlobalState();
      const [selected, setSelected] = React.useState(node);
      show = (n) => { node = n; setSelected(n); };
      const quest = state.projectData.quests.old_rod;
      // the page's own history lives in its graph; this one has the same settings and can be driven from here
      history.current = useGraphHistory({ collection: 'quests', entities: React.useMemo(() => ({ old_rod: quest }), [quest]), scope: 'old_rod', textFile: quest.verdia.textFile, also: useCompanions() });
      return <WorldShell><QuestDesigner quest={quest} problems={[]} selected={selected} onSelect={setSelected} onEditGoal={() => {}} /></WorldShell>;
    };
    await act(async () => { root2.render(wrap(<Quest />)); });
    expect('a stage card has its lines, the giver offered first', text().includes('Lines during this stage (0)') && field('Who says it')?.value === 'tomas');
    await click(button('＋ Line'));
    const ask = lastLine('tomas').key;
    expect('a line of a stage is kept with its speaker, important, owned by the stage', JSON.stringify(lastLine('tomas').owner) === JSON.stringify({ quest: 'old_rod', stage: 'ask' }) && lastLine('tomas').priority === 'first' && lastLine('tomas').repeat === 'visit');
    await write(card(ask).querySelector('[aria-label="Line text"]'), 'I lost my old rod...');
    await new Promise((r) => setTimeout(r, 300));
    await write(card(ask).querySelector('[aria-label="Line text"]'), 'Lost my old rod.');
    await act(async () => history.current.undo());
    expect('undo on the quest page brings back a line\'s words', words('tomas', ask) === 'I lost my old rod...');
    await act(async () => history.current.redo());
    expect('... and redo', words('tomas', ask) === 'Lost my old rod.');
    await new Promise((r) => setTimeout(r, 300));
    await type(field('Then play', card(ask)), 'inline');
    await write(card(ask).querySelectorAll('[aria-label="Line text"]')[1], 'Will you look for it?');
    await addChoice(card(ask));
    await click(card(ask).querySelector('.path-head .gear') as HTMLElement);
    const answer = need(card(ask).querySelector('[aria-label="Settings of the step"]'), 'the settings of the answer');
    await click(button('▸ Then', answer));
    await type(field('Add effect', card(ask)) ?? [...card(ask).querySelectorAll('select')].find((s) => (s.textContent ?? '').includes('Add effect')) ?? null, 'quest');
    await type(field('Quest', card(ask)), 'old_rod');
    await type(field('Action', card(ask)) ?? [...card(ask).querySelectorAll('select')].find((s) => [...s.options].some((o) => o.value === 'reveal')) ?? null, 'stage');
    await type(field('Stage', card(ask)), 'find');
    const effect = lastLine('tomas').scene.blocks[1].options[0].effects[0];
    expect('Yes moves the quest on, from the scene inside the line', effect?.kind === 'quest' && effect.action === 'stage' && effect.stage === 'find');
    await act(async () => show('stage:find'));
    expect('another stage shows only its own lines', text().includes('Lines during this stage (0)'));
    await click(button('＋ Line'));
    await write(card(lastLine('tomas').key).querySelector('[aria-label="Line text"]'), 'Did you find my rod?');
    await act(async () => show('ending:returned'));
    await click(button('＋ Line'));
    await write(card(lastLine('tomas').key).querySelector('[aria-label="Line text"]'), "How's the old rod?");
    expect('an ending owns lines too', JSON.stringify(lastLine('tomas').owner) === JSON.stringify({ quest: 'old_rod', ending: 'returned' }) && text().includes('Lines after this ending (1)'));
    await act(async () => root2.unmount());

    // ---- both windows show the same line -----------------------------------------------------------------------------------
    await act(async () => { getTestState().selectedDataIdentifier.character = 'tomas'; });
    const root3 = createRoot(root());
    await act(async () => { root3.render(wrap(<Live />)); });
    await click(button('Lines'));
    expect('the character page groups them by stage, with quest names', text().includes('From The Old Rod › ask') && text().includes('From The Old Rod › find') && text().includes('From The Old Rod › ending returned'));
    await type(field('The Old Rod'), 'stage:find');
    expect('Why? (step 4): at stage "find" the quest line is said', why('talk').startsWith('Talk●') && why('talk').indexOf('Did you find my rod?') < why('talk').indexOf('Fish'));
    await type(field('The Old Rod'), 'rewarded:returned');
    expect('Why?: after the ending', why('talk').indexOf("How's the old rod?") < why('talk').indexOf('Did you find'));
    await click(button('Used by'));
    expect('Used by lists the quest', text().includes('Quests they are part of') && !!button('old_rod'));
    await act(async () => root3.unmount());

    // ---- lost lines ----------------------------------------------------------------------------------------------------------
    const saved = getTestState();
    const without = { ...oldRod, verdia: { ...design, stages: design.stages.filter((s: any) => s.key !== 'find') } };
    await act(async () => setTestState({ ...saved, projectData: { ...saved.projectData, quests: { old_rod: without } } }));
    const s1 = getTestState().projectData;
    const usage = buildQuestUsage(s1);
    const context = { quests: s1.quests, usage, characters: s1.characters, characterTypes: s1.characterTypes, trainers: s1.trainers, items: s1.items, creatures: {}, mapIds: [3, 4] };
    expect('deleting a stage: the quest reports the lines left behind', questProblems(without, context).some((p: any) => p.text.includes('1 line of tomas belongs to a deleted stage')));
    const root4 = createRoot(root());
    const Reports = () => { useGlobalState(); return <WorldShell><QuestProblems quest="old_rod" problems={[]} onOpen={() => {}} /></WorldShell>; };
    await act(async () => { root4.render(wrap(<Reports />)); });
    expect('they are listed with their fixes', text().includes('Lines without a place') && text().includes('Did you find my rod?'));
    await click(button("Make it Tomas's own"));
    expect('one click gives a lost line to its speaker', speaker('tomas').lines.find((l: any) => words('tomas', l.key) === 'Did you find my rod?').owner === null && !text().includes('Lines without a place'));
    await act(async () => root4.unmount());
    await act(async () => setTestState(saved));

    // ---- memory sentence in any condition editor -------------------------------------------------------------------------------
    let condition: any = { all: [{ kind: 'happened', signal: 'quest.finished', subject: 'old_rod', count: 1 }] };
    const root5 = createRoot(root());
    let logic: any;
    const Editor = () => { const data = useWorldLogicData(); logic = data; const [value, setValue] = React.useState(condition); return <WorldShell><ConditionEditor value={value} data={data} onChange={(v: any) => { condition = v; setValue(v); }} /></WorldShell>; };
    await act(async () => { root5.render(wrap(<Editor />)); });
    const leaf = () => condition.all[0];
    await type(field('Detail'), 'returned');
    expect('details follow the subject (endings of the quest)', leaf().detail === 'returned' && describeCondition(condition, logic) === 'finished quest The Old Rod with ending returned');
    await type(field('What happened'), 'map.entered');
    expect('another thing drops what does not fit it', leaf().subject === undefined && leaf().detail === undefined);
    await type(field('Who or what'), '4'); await type(field('Detail'), 'night'); await type(field('How often'), 'first');
    expect('a map at night for the first time, in words', describeCondition(condition, logic) === 'this is the first time the player visited map 4 — beach at night');
    await type(field('What happened'), 'battle.won');
    expect('"first time" is dropped and not offered for what is not happening now', leaf().op === undefined && ![...(field('How often') as any).options].some((o: any) => o.value === 'first') &&
      conditionProblems({ kind: 'happened', signal: 'battle.won', subject: 'coral', op: 'first' }).some((p: string) => p.includes('only fits talks and visits')));
    await type(field('What happened'), 'map.entered'); await type(field('Who or what'), '4'); await type(field('Detail'), 'night');
    await type(field('How often'), 'ge'); await type(field('When'), 'days');
    expect('over several days only "at least once" and "never" are offered', [...(field('How often') as any).options].map((o: any) => o.value).join() === 'ge,never' && !field('Times') && leaf().window.days === 7);
    await type(field('When'), 'since'); await type(field('Since: What happened'), 'battle.won'); await type(field('Since: Who or what'), 'coral');
    await type(field('How often'), 'ge'); await type(field('Times'), '2');
    expect('since another memory, with a count', describeCondition(condition, logic) === 'visited map 4 — beach at night at least 2 times since the player beat coral' && CONDITION_VALIDATOR.safeParse(condition).success && !conditionProblems(condition).length);
    await type(field('What happened'), 'line.heard'); await type(field('Who said it'), 'tomas');
    expect('heard line: a line must be picked', conditionProblems(condition).some((p: string) => p.includes('pick a line')));
    await type(field('Line'), '2');
    expect('heard line, in words', describeCondition({ ...leaf(), window: undefined, count: undefined }, logic) === "heard Tomas say “Fish aren't biting today.”");
    await type(field('What happened'), 'choice.made');
    expect('scenes with choices: conversations and scenes written in lines', [...(field('Who or what') as any).options].map((o: any) => o.textContent).join('|') === 'any|tomas_story|Tomas: Lost my old rod.');
    await type(field('Who or what'), `tomas.${ask}`);
    expect('its options are offered by their words', [...(field('Detail') as any).options].map((o: any) => o.textContent).join() === 'any option,Yes,No');
    await type(field('Condition kind'), 'weather'); await click(field('fog'), 'fog');
    expect('weather', describeCondition(condition, logic) === 'the weather is rain or fog');
    await type(field('Condition kind'), 'map'); await type(field('Add a map'), '3'); await type(field('Add a map'), '4');
    expect('the map the player is on', leaf().maps.join() === '3,4' && describeCondition(condition, logic) === 'on map 3 — verdale_map or 4 — beach');
    await act(async () => root5.unmount());
    expect('questions of older projects load unchanged', JSON.stringify(CONDITION_VALIDATOR.parse({ kind: 'happened', signal: 'custom.bell', subject: 'x', count: 2 })) === '{"kind":"happened","signal":"custom.bell","subject":"x","count":2}');

    // ---- events -----------------------------------------------------------------------------------------------------------------
    const events = { tomas_npc: { ...createEvent({}), id: 1, dbSymbol: 'tomas_npc' }, villager_npc: { ...createEvent({}), id: 2, dbSymbol: 'villager_npc' } };
    await act(async () => setTestState({ ...getTestState(), projectData: { ...getTestState().projectData, events } }));
    const panel = async (name: string, who: string) => {
      const r = createRoot(root());
      const Panel = () => { const [state] = useGlobalState(); const event = state.projectData.events[name]; return <EventProvider event={event}><EventWorldPanel event={event} /></EventProvider>; };
      await act(async () => { r.render(wrap(<Panel />)); });
      const empty = text();
      await type(field('This event is'), who);
      const result = [empty, text()];
      await act(async () => r.unmount());
      return result;
    };
    const [nobody, isTomas] = await panel('tomas_npc', 'tomas');
    expect('an event that is a character with lines needs no graph', nobody.includes('⚠ Problems') && !isTomas.includes('⚠ Problems') && isTomas.includes('no graph is needed') && getTestState().projectData.events.tomas_npc.character === 'tomas');
    const [, isVillager] = await panel('villager_npc', '@old_villager');
    expect('an event can be a background person', getTestState().projectData.events.villager_npc.characterType === 'old_villager' && getTestState().projectData.events.villager_npc.character === '' && isVillager.includes('Old Villager'));
    const say = { type: 'say_line', kind: 'greeting', connections: {}, studioData: { x: 0, y: 0, comments: [] } };
    const nodeEvent = (extra: object) => ({ ...createEvent({}), dbSymbol: 'sign', commands: { s: { type: 'start', trigger: 'called', priority: 1, state: 'any', signal: '', subject: '', connections: { c: { sourceHandle: 'Sright_default', target: 'n', targetHandle: 'Tleft_default' } }, studioData: { x: 0, y: 0, comments: [] } }, n: say }, ...extra });
    const dialogue = { characters: getTestState().projectData.characters, characterTypes: getTestState().projectData.characterTypes, conversations: {}, quests: {} };
    expect('Say a line: outputs, and problems when nobody or no such line', worldCommandOutputs(say)!.join() === 'said,nothing to say' && EVENT_VALIDATOR.safeParse(nodeEvent({})).success &&
      worldEventProblems(nodeEvent({}), [], [], dialogue).some((p: any) => p.text.includes('needs to know who speaks')) &&
      worldEventProblems(nodeEvent({ character: 'tomas' }), [], [], dialogue).some((p: any) => p.text.includes('tomas has no greeting')) &&
      !worldEventProblems(nodeEvent({ characterType: 'old_villager' }), [], [], dialogue).length);
    expect('events saved before H1 load', EVENT_VALIDATOR.safeParse({ ...createEvent({}), characterType: undefined }).data?.characterType === '');

    // ---- problems -----------------------------------------------------------------------------------------------------------------
    const line = (extra: object) => LINE_VALIDATOR.parse({ key: 1, kind: 'talk', text: 0, ...extra });
    const check = (lines: any[], extra = {}) => {
      const s = CHARACTER_VALIDATOR.parse({ klass: 'Character', id: 9, dbSymbol: 'someone', csvFileId: 1, ...extra, lines });
      return lineProblems(s, { data: logic, quests: getTestState().projectData.quests, characters: {}, conversations: {}, text: (id: number) => (id === 0 ? 'Hi' : '') }).map((p: any) => p.text).join('\n');
    };
    expect('problems: empty line, line under an always possible one, When against its stage', check([line({ text: 5 })]).includes('Nothing is said') &&
      check([line({ role: 'must' }), line({ key: 2 })]).includes('Never said: “Hi” is always first') && check([line({}), line({ key: 2, priority: 'last' })]).includes('Never said: “Hi” always fits') && check([line({ wordings: [{ text: 5 }] })]).includes('Wording 2 has no text') &&
      check([line({ owner: { quest: 'old_rod', stage: 'ask' }, when: { kind: 'quest', quest: 'old_rod', is: 'finished' } })]).includes('never be true'));
    expect('problems: missing stage, conversation, trainer; nothing always possible', check([line({ owner: { quest: 'old_rod', stage: 'gone' } })]).includes('stage "gone" of old_rod') &&
      check([line({ scene: { conversation: 'nope' } })]).includes('plays nope') && check([line({ when: { kind: 'happened', signal: 'battle.won', subject: 'nobody' } })]).includes('trainer nobody') &&
      check([line({ repeat: 'once' })]).includes('Sometimes nothing is said') && check([line({})]) === '');
    expect('everything saved passes the load validators', CHARACTER_VALIDATOR.safeParse(speaker('tomas')).success && CHARACTER_TYPE_VALIDATOR.safeParse(speaker('@old_villager')).success);
    expect('lines saved before H4.4: important takes turns, or is always first once per visit for a quest; filler is last; roles become priorities',
      LINE_VALIDATOR.parse({ key: 1, kind: 'talk', importance: 'important' }).priority === 'turns' && LINE_VALIDATOR.parse({ key: 1, kind: 'talk', importance: 'filler' }).priority === 'last' && LINE_VALIDATOR.parse({ key: 1, kind: 'talk', role: 'must' }).priority === 'first' && !('role' in LINE_VALIDATOR.parse({ key: 1, kind: 'talk', role: 'must' })) &&
      LINE_VALIDATOR.parse({ key: 1, kind: 'talk', importance: 'important', owner: { quest: 'q', stage: 's' } }).repeat === 'visit' && !('importance' in LINE_VALIDATOR.parse({ key: 1, kind: 'talk', importance: 'normal' })));
    const wasNews = LINE_VALIDATOR.parse({ key: 1, kind: 'talk', text: 0, role: 'news' });
    expect('News without a When is mentioned until its priority is chosen again', wasNews.wasNews && check([wasNews]).includes('It was “News”') && !LINE_VALIDATOR.parse({ key: 1, kind: 'talk', role: 'news', when: { kind: 'money', op: 'ge', value: 1 } }).wasNews &&
      !updateLine(CHARACTER_VALIDATOR.parse({ klass: 'Character', id: 9, dbSymbol: 'someone', csvFileId: 1, nextLineKey: 2, lines: [wasNews] }), 1, { priority: 'turns' }).lines[0].wasNews);
    expect('files from before H1 load with no lines', CHARACTER_VALIDATOR.parse({ klass: 'Character', id: 3, dbSymbol: 'old', csvFileId: 700001 }).lines.length === 0);

    // ---- scale ---------------------------------------------------------------------------------------------------------------------
    const many = CHARACTER_VALIDATOR.parse({ klass: 'Character', id: 9, dbSymbol: 'chatty', csvFileId: 700009, lines: Array.from({ length: 300 }, (_, i) => ({ key: i + 1, kind: 'talk', text: i + 2, when: i % 3 ? { all: [{ kind: 'happened', signal: 'map.entered', subject: String(i % 40), count: 1 }, { kind: 'state', uid: 4, op: 'ge', value: i }] } : null })), nextLineKey: 301, nextTextId: 302 });
    const base = getTestState();
    await act(async () => setTestState({ ...base, projectData: { ...base.projectData, characters: { ...base.projectData.characters, chatty: many } }, projectText: { ...base.projectText, 700009: [['en'], ...Array.from({ length: 302 }, (_, i) => [`Line ${i}`])] }, selectedDataIdentifier: { ...base.selectedDataIdentifier, character: 'chatty' } }));
    const root6 = createRoot(root());
    await act(async () => { root6.render(wrap(<Live />)); });
    let t = performance.now(); await click(button('Lines')); const opened = performance.now() - t;
    t = performance.now(); await click(button('Talk to them')); const talked = performance.now() - t;
    expect(`300 lines with Why?: open ${opened.toFixed(0)} ms, talk ${talked.toFixed(0)} ms (simulated browser)`, document.querySelectorAll('[data-line]').length === 300 && opened < 3000 && talked < 1500);
    await act(async () => root6.unmount());
    const people = Object.fromEntries(Array.from({ length: 2000 }, (_, i) => [`c${i}`, { ...many, dbSymbol: `c${i}`, lines: many.lines.slice(0, 25) }]));
    t = performance.now();
    buildMemoryNames({ characters: people, quests: base.projectData.quests }, base.projectText, 'en');
    const names = performance.now() - t; t = performance.now();
    buildQuestUsage({ events: {}, conversations: {}, characters: people, quests: base.projectData.quests });
    expect(`2,000 characters: names ${names.toFixed(0)} ms, quest usage of 50,000 lines ${(performance.now() - t).toFixed(0)} ms`, names < 300 && performance.now() - t < 2500);
    await act(async () => setTestState(base));

    if (process.env.VERDIA_EXPORT) {
      const fs = require('fs');
      const { stringify } = require('csv-stringify/sync');
      const dir = `${process.env.VERDIA_EXPORT}-lines`;
      fs.rmSync(dir, { recursive: true, force: true });
      const s = getTestState();
      const put = (folder: string, validator: any, entities: Record<string, any>) => {
        fs.mkdirSync(`${dir}/Data/Studio/${folder}`, { recursive: true });
        Object.values(entities).forEach((entity) => fs.writeFileSync(`${dir}/Data/Studio/${folder}/${entity.dbSymbol}.json`, JSON.stringify(validator ? validator.parse(entity) : entity)));
      };
      put('characters', CHARACTER_VALIDATOR, s.projectData.characters); put('characterTypes', CHARACTER_TYPE_VALIDATOR, s.projectData.characterTypes);
      put('conversations', CONVERSATION_VALIDATOR, s.projectData.conversations); put('events', EVENT_VALIDATOR, { ...s.projectData.events, sign: nodeEvent({ characterType: 'old_villager' }) });
      put('quests', QUEST_VALIDATOR, s.projectData.quests); put('worldStates', null, s.projectData.worldStates);
      put('eventPlacements', null, { m3: { klass: 'EventPlacements', id: 3, dbSymbol: 'verdale_map', mapId: 3, nextUid: 4, placements: [
        { uid: 1, event: 'tomas_npc', x: 5, y: 5, z: 0, direction: 2, alias: '', appearance: null }, { uid: 2, event: 'villager_npc', x: 8, y: 5, z: 0, direction: 2, alias: '', appearance: null }, { uid: 3, event: 'villager_npc', x: 9, y: 5, z: 0, direction: 2, alias: '', appearance: null }] } });
      fs.mkdirSync(`${dir}/Data/Text/Dialogs`, { recursive: true });
      for (const id of [600000, 700001, 720000]) fs.writeFileSync(`${dir}/Data/Text/Dialogs/${id}.csv`, stringify(s.projectText[id]));
      fs.writeFileSync(`${dir}/parity.json`, JSON.stringify(randomSituations(400, logic, s.projectData.quests)));
    }
  } catch (e: any) { console.log('THROWN:', e.message, e.stack?.split('\n').slice(0, 5).join(' | ')); }
  console.log('console.error entries:', errors.length); errors.slice(0, 4).forEach((x) => console.log(' -', x));
  process.exit(0);
})();

/** Random speakers in random situations, with the lines Why? leaves to pick from (same seed every run) */
function randomSituations(count: number, data: any, quests: any) {
  let seed = 20261226;
  const random = (n: number) => { seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff; return (seed >> 8) % n; };
  const pick = <T,>(list: readonly T[]): T => list[random(list.length)];
  const some = <T,>(list: readonly T[]): T[] => { const got = list.filter(() => random(2)); return got.length ? got : [pick(list)]; };
  const leaves = [
    () => ({ kind: 'state', uid: 1, op: 'is', value: !!random(2) }),
    () => ({ kind: 'state', uid: 2, op: pick(['eq', 'ne', 'gt', 'ge', 'lt', 'le']), value: random(4) }),
    () => ({ kind: 'state', uid: 3, ...(random(2) ? { op: pick(['eq', 'ne']), value: pick(['calm', 'tense', 'party']) } : { op: 'in', value: some(['calm', 'tense', 'party']) }) }),
    () => ({ kind: 'state', uid: 4, op: pick(['eq', 'ne', 'gt', 'ge', 'lt', 'le']), value: random(4) }),
    () => { const is = pick(['not_started', 'available', 'active', 'at_stage', 'finished', 'ended_with', 'unrewarded', 'rewarded', 'failed']); return { kind: 'quest', quest: 'old_rod', is, ...(is === 'at_stage' ? { stage: pick(['ask', 'find']) } : is === 'ended_with' ? { ending: pick(['returned', 'other']) } : {}) }; },
    () => ({ kind: 'state', uid: 60, op: pick(['band_is', 'band_ge', 'band_le']), value: pick(['b1', 'b2', 'b3', 'b3', 'gone']) }),
    () => ({ kind: 'situation', uid: pick([61, 62, 63, 64, 65, 68, 99]) }),
    () => ({ kind: 'fact', uid: pick([66, 66, 67]), ask: pick(['known', 'heard', 'confirmed', 'false', 'from', 'told', 'knows']), who: pick([undefined, 'this', 'lyra']) }),
    () => ({ kind: 'item', item: 'potion', count: random(3), op: pick([undefined, 'eq', 'ne', 'gt', 'ge', 'lt', 'le']) }),
    () => ({ kind: 'pokemon', pokemon: 'pikachu' }),
    () => ({ kind: 'money', op: pick(['ge', 'lt', 'eq']), value: random(3) * 100 }),
    () => ({ kind: 'time', range: pick(['06:00-12:00', '18:00-06:00', '09:30-21:15']) }),
    () => ({ kind: 'weekday', days: some([0, 1, 2, 3, 4, 5, 6]) }),
    () => ({ kind: 'period', periods: some(['morning', 'day', 'evening', 'night']) }),
    () => ({ kind: 'weather', weathers: some(['rain', 'sun', 'fog']) }),
    () => ({ kind: 'map', maps: some([3, 4]) }),
    () => { const op = pick([undefined, 'ge', 'eq', 'lt', 'never', 'first']); return { kind: 'happened', ...pick([{ signal: 'character.talked', subject: 'tomas' }, { signal: 'battle.won', subject: 'coral' }, { signal: 'map.entered', subject: '4', detail: 'night' }, { signal: 'custom.bell' }]), op, count: op === 'never' || op === 'first' ? undefined : 1 + random(3), window: random(3) ? undefined : { days: 0 } }; },
  ];
  const condition = (depth: number): any => {
    const roll = random(depth > 1 ? 6 : 10);
    if (roll < 6) return pick(leaves)();
    if (roll === 6) return { not: condition(depth + 1) };
    const list = Array.from({ length: random(4) }, () => condition(depth + 1));
    return roll < 9 ? { all: list } : { any: list };
  };
  const someLines = () => Array.from({ length: 1 + random(9) }, (_, i) =>
    LINE_VALIDATOR.parse(JSON.parse(JSON.stringify({
      key: i + 1, kind: 'talk', text: random(12) ? 2 : null, when: random(4) ? condition(0) : null, repeat: pick(['always', 'always', 'once', 'daily', 'visit']), priority: pick(['first', 'turns', 'turns', 'turns', 'turns', 'turns', 'last']),
      owner: random(4) ? null : random(2) ? { quest: 'old_rod', stage: pick(['ask', 'find']) } : { quest: 'old_rod', ending: 'returned' },
    }))));
  const someMarks = (keys: number[]) => {
    const heard: Record<number, 'before' | 'today'> = {};
    keys.forEach((key) => { const roll = random(3); if (roll) heard[key] = roll === 1 ? 'before' : 'today'; });
    return { heard, visit: keys.filter(() => !random(3)), round: keys.filter(() => random(2)) };
  };
  return Array.from({ length: count }, (_, number) => {
    // every second one is a person with words of their own, who also says what everyone of their type says (H2)
    const files = Array.from({ length: 1 + (number % 2) }, someLines);
    const facts = collectFacts(files.flat().map(lineCondition), data, quests, 'someone');
    const situation: Record<string, any> = Object.fromEntries(facts.map((fact: any) => [fact.id,
      fact.control.type === 'yes_no' ? !!random(2) : fact.control.type === 'number' ? (fact.id === 'money' ? random(3) * 100 : random(4)) : fact.control.type === 'clock' ? pick(['05:59', '06:00', '12:00', '21:15', '23:30']) : pick(fact.control.options as [string, string][])[0]]));
    // a day's count is never above the count ever
    Object.keys(situation).filter((id) => id.endsWith('|0 days')).forEach((id) => { const ever = id.replace('|0 days', ''); if (ever in situation) situation[ever] = Math.max(situation[ever] as number, situation[id] as number); });
    // one after the other, as an author sets them: each brings what follows from it
    let known: Record<string, any> = {};
    Object.keys(situation).filter((id) => id.startsWith('fact:')).forEach((id) => { if (random(5)) known = withKnowledge(known, id, situation[id]); delete situation[id]; });
    Object.assign(situation, known);
    const holds = answerIn(situation, facts, data);
    const sources = files.map((lines) => ({ lines, marks: someMarks(lines.map((line: any) => line.key)), holds: (line: any) => holds(lineCondition(line)), facts: (line: any) => lineFacts(line, data) }));
    const from = random(files.length);
    const last = random(2) ? { from, key: 1 + random(files[from].length) } : undefined;
    const choice = chooseFrom(sources, last);
    return { situation, last, sources: sources.map(({ lines, marks }) => ({ lines, ...marks })), from: choice.from, best: choice.best.map((line: any) => line.key), newRound: choice.newRound };
  });
}
void withBarkLines;
