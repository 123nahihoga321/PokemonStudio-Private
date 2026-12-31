// Pokémon memory (P1.1) in a simulated browser: World › Memory › Pokémon, "it will remember this", a Pokémon with a past, problems, used by, the script of a scene.
// What was made here is exported (moments/), so that the game's code reads it and its sentences can be compared: custom/tests/world/world_lives_test.rb.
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
const { EffectEditor } = require('../../../src/views/components/worldLogic/EffectEditor');
const { BattleForm } = require('../../../src/views/components/dialogue/SceneBlocks');
const { WorldShell } = require('../../../src/views/components/worldLogic/WorldShell');
const { useWorldLogicData, buildLists, buildMemoryNames } = require('../../../src/views/components/worldLogic/worldLogicData');
const { SavingMap, SavingTextMap } = require('../../../src/utils/SavingUtils');
const { buildQuestUsage } = require('../../../src/utils/quests/questUsage');
const { memoryProblems } = require('../../../src/utils/memory/memoryProblems');
const { describeEffect } = require('../../../src/views/components/world/event/commands/world/worldCommandSummary');
const { conversationToScript, ConversationScriptParser } = require('../../../src/utils/dialogue/conversationScript');
const { STATE_GROUP_VALIDATOR, WORLD_STATE_IDS_VALIDATOR, computeWorldStateIds } = require('../../../src/models/entities/worldState');
const { EFFECT_LIST_VALIDATOR } = require('../../../src/models/entities/worldLogic');
const { newJob } = require('../../../src/models/entities/job');
const { CONVERSATION_BLOCK_VALIDATOR } = require('../../../src/models/entities/conversation');
const P = require('../../../src/utils/memory/pokemonMoments');

const expect = (label: string, ok: boolean) => console.log(ok ? 'PASS' : 'FAIL', label);
const speaker = (id: number, symbol: string, lines: object[] = [], behaviours: object[] = []) => ({ klass: 'Character', id, dbSymbol: symbol, csvFileId: 700000 + id, lines, places: [], behaviours, portraits: [], tags: [] });
setTestState({
  projectPath: '/project',
  projectConfig: { language_config: { defaultLanguage: 'en' } }, projectStudio: { languagesTranslation: [{ code: 'en' }, { code: 'fr' }] },
  projectText: { 700001: [['en', 'fr'], ['Vex', '']], 700002: [['en', 'fr'], ['Doran', '']], 760000: [['en', 'fr'], ['A word of before', '']] }, textVersion: 0, savingText: new SavingTextMap(),
  projectData: { characters: { vex: speaker(1, 'vex'), doran: speaker(2, 'doran') }, characterTypes: {}, conversations: {}, quests: {}, events: {}, eventPlacements: {}, shops: {}, items: {}, pokemon: { growlithe: {}, magikarp: {} }, maps: {}, trainers: {}, worldStates: {} },
  worldStateIds: { nextUid: 7, nextSwitch: 201, nextVariable: 101, nextText: 1 },
  savingWorldStateIds: false, savingData: new SavingMap(), selectedDataIdentifier: {},
});
const button = (label: string) => [...document.querySelectorAll('button')].find((b) => (b.textContent ?? '').trim().startsWith(label)) as HTMLElement | undefined;
const field = (label: string) => document.querySelector(`[aria-label="${label}"]`) as HTMLInputElement | HTMLSelectElement | null;
const text = () => document.getElementById('root')!.textContent ?? '';
const click = async (el: Element | null | undefined) => act(async () => { (el as HTMLElement).dispatchEvent(new window.MouseEvent('click', { bubbles: true })); });
const type = async (el: Element | null, value: string, leave = true) => act(async () => {
  const proto = el instanceof window.HTMLSelectElement ? window.HTMLSelectElement.prototype : window.HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, 'value')!.set!.call(el, value);
  el!.dispatchEvent(new window.Event(el instanceof window.HTMLSelectElement ? 'change' : 'input', { bubbles: true }));
  if (leave && !(el instanceof window.HTMLSelectElement)) el!.dispatchEvent(new window.FocusEvent('focusout', { bubbles: true }));
});
const entries = () => Object.values(getTestState().projectData.worldStates).flatMap((group: any) => group.entries) as any[];
const written = (id: number | null) => (id === null ? '' : getTestState().projectText[760000][id + 1]?.[0]);

let latest: any[] = [];
const Then = ({ start }: { start: any[] }) => {
  const [value, setValue] = React.useState(start);
  latest = value;
  return <EffectEditor value={value} onChange={setValue} data={useWorldLogicData()} />;
};
let battle: any = CONVERSATION_BLOCK_VALIDATOR.parse({ id: 'b1', kind: 'battle', trainer: 'vex_1' });
const Battle = () => {
  const [value, setValue] = React.useState(battle);
  battle = value;
  return <BattleForm block={value} set={(patch: object) => setValue({ ...value, ...patch })} data={useWorldLogicData()} />;
};

(async () => {
  try {
    const root = createRoot(document.getElementById('root'));
    const show = async (node: React.ReactNode) => act(async () => root.render(<ThemeProvider theme={theme}><MemoryRouter>{node}</MemoryRouter></ThemeProvider>));
    await show(<MemoryPage />);
    await click(button('Pokémon'));
    expect('Memory has a folder Pokémon; it opens on what the game notes', text().includes('What the game notes by itself') && text().includes('A much stronger one') && document.querySelectorAll('[aria-label^="Sentence: "]').length === Object.keys(P.MOMENT_SENTENCES.en).length);
    expect('every kind can be switched off, the meeting cannot', document.querySelectorAll('[aria-label^="Note: "]').length === P.MOMENT_KINDS.length && !field('Note: How you met'));
    await click(field('Note: The last one standing'));
    expect('switched off: its sentences go', !field('Sentence: last_win') && getTestState().worldStateIds.moments.off.join() === 'last' && getTestState().savingWorldStateIds);
    await type(field('Sentence: beat'), '{it} drove {who} off');
    expect('a sentence of its own is a text of Memory', written(getTestState().worldStateIds.moments.texts.beat) === '{it} drove {who} off' && getTestState().worldStateIds.nextText === 2 && text().includes('Splash drove Vex off'));
    await type(field('Sentence: beat'), '{it} drove {foe} off');
    expect('a word in { } the game does not know there is told', text().includes('{foe} is not known in this sentence') && getTestState().worldStateIds.nextText === 2);
    await type(field('Sentence: beat'), '{it} drove {who} off');
    await type(field('Days in a box'), '7');
    expect('a long time in days', getTestState().worldStateIds.moments.long === 7);

    await type(field('New name'), 'oars_rest/The night the camp burned', false);
    await click(button('＋ moment'));
    const night = entries()[0];
    expect('a new moment: no switch, no variable, the player reads it', night.type === 'moment' && night.label === 'The night the camp burned' && night.moment.see && night.switchId === undefined && night.variableId === undefined && !!field('Sentence on its page'));
    await type(field('Sentence on its page'), 'Was there the night the camp burned');
    expect('its sentence, with an example of the line', written(entries()[0].moment.text) === 'Was there the night the camp burned' && document.querySelector('[aria-label="Example"]')?.textContent === 'Day 40Was there the night the camp burned');
    expect('nobody gets it yet: said, not a warning', text().includes('No Pokémon ever gets it'));
    await type(field('Sentence on its page'), 'Was there when the whole camp went up in flames that night');
    expect('a long sentence: two lines, and a hint', text().includes('it takes a second line on the page') && document.querySelectorAll('[aria-label="Example"] div').length === 2);
    await type(field('Sentence on its page'), 'Was there the night the camp burned');
    await click(button('❖ What the game notes'));
    expect('back to what the game notes', !!field('Sentence: beat'));

    await show(<WorldShell><Then start={[]} /></WorldShell>);
    await type(field('Add effect'), 'moment');
    expect('"it will remember this": not picked yet is said', text().includes('pick a moment') && latest[0].who === 'party');
    await click(button('⚠ pick from Memory'));
    await click([...document.querySelectorAll('[role="button"], div')].reverse().find((el) => el.textContent?.trim().startsWith('❖ The night the camp burned')));
    expect('picked from Memory', latest[0].uid === night.uid);
    await type(field('Who remembers it'), 'first');
    await type(field('Add effect'), 'give_pokemon');
    await type(field('Pokémon'), 'growlithe');
    await click(button('＋ nickname, name, past'));
    await type(field('Nickname'), 'Ember');
    await click(button('Pick from Memory'));
    await type(field('Search Memory'), 'Doran found it as a starving pup', false);
    await click(button('＋ moment'));
    const pup = entries()[1];
    expect('a Pokémon with a nickname and a past, made on the spot', latest[1].nickname === 'Ember' && latest[1].past.join() === String(pup.uid) && pup.label === 'Doran found it as a starving pup' && !!button('Doran found it'));
    expect('what was made can be saved', EFFECT_LIST_VALIDATOR.safeParse(latest).success && STATE_GROUP_VALIDATOR.array().safeParse(Object.values(getTestState().projectData.worldStates)).success && WORLD_STATE_IDS_VALIDATOR.safeParse(getTestState().worldStateIds).success);
    const effects = JSON.parse(JSON.stringify(latest));

    await show(<WorldShell><Battle /></WorldShell>);
    await type(field('Remembered as a battle with'), 'doran');
    expect('a battle of a scene: who it is remembered as', battle.remember === 'doran');
    const { projectData, projectText, worldStateIds } = getTestState();
    const data = { ...buildLists(projectData), ...buildMemoryNames(projectData, projectText, 'en') };
    expect('in words', effects.map((effect: any) => describeEffect(effect, data)).join('; ') === 'the first in the party will remember “The night the camp burned”; give growlithe “Ember” lv 5, who lived through “Doran found it as a starving pup”');
    let count = 0;
    const said: string[] = [];
    const context = { text: (id: number) => said[id], characterName: (symbol: string) => symbol, stateName: () => undefined };
    const script = conversationToScript([battle, { id: 'e', kind: 'effects', effects }], context);
    const parser = new ConversationScriptParser({ characters: [], states: [], textId: (words: string) => said.push(words) - 1, blockId: () => `n${count++}` });
    const back = parser.parse(script);
    expect('as text and back', !parser.problems.length && back[0].remember === 'doran' && JSON.stringify(back[1].effects) === JSON.stringify(effects));

    const line = { key: 1, kind: 'talk', text: null, then: effects, owner: null, scene: null };
    const full = { ...projectData, characters: { ...projectData.characters, vex: speaker(1, 'vex', [line], [newJob('trainer', { trainer: 'vex_1' }), newJob('trainer', { trainer: 'vex_2', remember: false })]) } };
    const usage = buildQuestUsage(full);
    expect('used by: the line gives both', usage.byUid.get(night.uid)?.[0].kind === 'changes' && usage.byUid.get(pup.uid)?.[0].line === 1);
    const report = (what: any, more = 0) => {
      const extra = Array.from({ length: more }, (_, i) => ({ ...pup, uid: 900 + i, key: `m${i}` }));
      const worldStates = { ...projectData.worldStates, extra: { klass: 'StateGroup', id: 99, dbSymbol: 'extra', path: '', description: '', entries: extra } };
      extra.forEach(({ uid }) => what.byUid.set(uid, what.byUid.get(pup.uid)));
      return memoryProblems({ data: { ...data, ...buildLists({ ...projectData, worldStates }) }, groups: worldStates, quests: {}, usage: what, shownInTexts: new Set(), text: (id: number | null) => (id === null ? '' : written(id)) });
    };
    expect('nothing to say when they are given', report(usage).length === 0);
    expect('more than five of the author\'s are pointed out', report(usage, 5).some((problem: any) => problem.text.startsWith('7 moments') && problem.level === 'info'));
    expect('texts that are in use are never handed out again', computeWorldStateIds([], { nextUid: 1, nextSwitch: 201, nextVariable: 101, moments: { off: [], texts: { beat: 41 }, long: 20 } }).nextText === 42);
    expect('English and French tell the same sentences, all of them are on the page', Object.keys(P.MOMENT_SENTENCES.en).join() === Object.keys(P.MOMENT_SENTENCES.fr).join() && P.NOTED.flatMap(({ sentences }: any) => sentences.map(([key]: any) => key)).sort().join() === Object.keys(P.MOMENT_SENTENCES.en).sort().join());
    const long = Object.values(P.MOMENT_SENTENCES).flatMap((all: any) => Object.values(all)).filter((sentence: any) => P.asLines(P.withExamples(sentence)).length > 1);
    expect(`the game's own sentences fit their line${long.length ? `: ${long.join(' | ')}` : ''}`, !long.length);

    if (process.env.VERDIA_EXPORT) {
      const folder = `${process.env.VERDIA_EXPORT}/moments`;
      fs.mkdirSync(folder, { recursive: true });
      const write = (name: string, value: unknown) => fs.writeFileSync(`${folder}/${name}.json`, JSON.stringify(value, null, 2));
      write('sentences', { sentences: P.MOMENT_SENTENCES, kinds: P.MOMENT_KINDS, long: P.LONG_AWAY });
      write('worldStateIds', worldStateIds);
      write('groups', Object.values(projectData.worldStates));
      write('texts', projectText[760000].slice(1).map(([words]: string[]) => words));
      write('effects', effects);
      write('vex', full.characters.vex);
      write('battle', battle);
    }
  } catch (e: any) { console.log('THROWN:', e.message, e.stack?.split('\n').slice(0, 5).join(' | ')); }
  if (errors.length) console.log('FAIL console errors:', errors.slice(0, 4).join('\n'));
  process.exit(0);
})();
