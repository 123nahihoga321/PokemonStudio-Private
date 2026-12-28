// Milestone 3 in a simulated browser: Database › Characters, World › Conversations (the page they are written on, problems), the
// Conversation node editor, and the script parser round trip. Exports what Studio saves for the game-side round trip.
import React from 'react';
import './i18n_stub';
import { JSDOM } from 'jsdom';
const dom = new JSDOM('<div id="root"></div>', { pretendToBeVisual: true });
(global as any).window = dom.window; (global as any).document = dom.window.document;
(global as any).HTMLElement = dom.window.HTMLElement; (global as any).Element = dom.window.Element;
for (const name of ['HTMLInputElement', 'HTMLSelectElement', 'HTMLTextAreaElement', 'HTMLFormElement', 'Node', 'MouseEvent', 'KeyboardEvent', 'navigator', 'getComputedStyle']) (global as any)[name] ??= (dom.window as any)[name];
(global as any).ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
(global as any).DOMMatrixReadOnly = class { m22 = 1; constructor() {} };
(global as any).requestAnimationFrame = (fn: () => void) => setTimeout(fn, 0);
(global as any).Event = dom.window.Event;
(global as any).IS_REACT_ACT_ENVIRONMENT = true;
(globalThis as any).__SKIP_SELECT_OPTIONS__ = true;
(window as any).confirm = () => true;
(window as any).api = {
  checkpoints: (_input: any, done: any) => done({ files: [], saves: [] }),
  isDev: false,
  platform: 'linux',
  fileExists: (_: unknown, ok: (r: { result: boolean }) => void) => (ok({ result: true }), () => {}),
  chooseFile: (_: unknown, ok: (r: { path: string }) => void) => (ok({ path: '/project/graphics/battlers/lyra_happy.png' }), () => {}),
  copyFile: (p: { destFile: string }, ok: (r: { destFile: string }) => void) => (ok({ destFile: p.destFile }), () => {}),
  log: { error: () => {}, info: () => {} },
};
const errors: string[] = [];
console.error = (...a: any[]) => { if (!String(a[0]).includes('ReactDOMTestUtils.act')) errors.push(String(a[0]).slice(0, 300) + ' ' + String(a[1] ?? '').slice(0, 200)); };
console.warn = () => {};
// eslint-disable-next-line
const { createRoot } = require('react-dom/client'); const { act } = require('react-dom/test-utils');
const { MemoryRouter } = require('react-router-dom'); const { ThemeProvider } = require('styled-components'); const theme = require('../../../src/AppTheme').default;
const { setTestState, getTestState, useGlobalState } = require('./world_stub');
const { SavingMap, SavingTextMap } = require('../../../src/utils/SavingUtils');
const { CharactersPage } = require('../../../src/views/pages/database/Characters.page');
const { ScenesPage } = require('../../../src/views/pages/world/Scenes.page');
const { EventProvider } = require('../../../src/views/components/world/event/common/EventContext');
const { WorldCommandEditor } = require('../../../src/views/components/world/event/commands/world/WorldCommandEditor');
const { CHARACTER_VALIDATOR } = require('../../../src/models/entities/character');
const { CONVERSATION_VALIDATOR, conversationOutcomes } = require('../../../src/models/entities/conversation');
const { EVENT_VALIDATOR } = require('../../../src/models/entities/event/event');
const { EVENT_COMMAND_VALIDATOR } = require('../../../src/models/entities/event/command');
const { ConversationScriptParser, conversationToScript } = require('../../../src/utils/dialogue/conversationScript');
const { conversationHandle, remapConversationConnections } = require('../../../src/utils/dialogue/conversationOutputs');
const { worldEventProblems } = require('../../../src/utils/events/worldEventProblems');
const { createEvent } = require('../../../src/utils/entityCreation');

const expect = (label: string, ok: boolean) => console.log(ok ? 'PASS' : 'FAIL', label);
const studioData = (x: number) => ({ x, y: 0, comments: [] });
const group = {
  klass: 'StateGroup', id: 1, dbSymbol: 'lyra', path: '', description: '',
  entries: [
    { uid: 11, key: 'trust', type: 'number', scope: 'character', default: 0, description: '', tags: [] },
    { uid: 12, key: 'met', type: 'flag', scope: 'character', default: false, description: '', tags: [] },
  ],
};
const base = createEvent({});
setTestState({
  projectPath: '/project',
  projectConfig: { language_config: { defaultLanguage: 'en' } },
  projectStudio: { languagesTranslation: [{ code: 'en', name: 'English' }, { code: 'fr', name: 'Français' }] },
  projectData: {
    events: { lyra_npc: { ...base, dbSymbol: 'lyra_npc', character: 'lyra' } },
    worldStates: { lyra: group },
    eventPlacements: {},
    characters: {},
    conversations: {},
    maps: { map_a: { klass: 'Map', id: 1, dbSymbol: 'map_a' } },
    quests: {}, items: {}, pokemon: {},
  },
  projectText: {},
  textVersion: 0,
  savingData: new SavingMap(),
  savingText: new SavingTextMap(),
  selectedDataIdentifier: { character: '__undef__', conversation: '__undef__', event: 'lyra_npc' },
  worldStateIds: { nextUid: 13, nextSwitch: 201, nextVariable: 101 },
});

const root = () => document.getElementById('root')!;
const text = () => root().textContent ?? '';
const button = (label: string, scope: ParentNode = document) =>
  [...scope.querySelectorAll('button')].find((b) => (b.textContent ?? '').trim().startsWith(label)) as HTMLElement | undefined;
const field = (label: string, scope: ParentNode = document) => scope.querySelector(`[aria-label="${label}"]`) as HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement | null;
const fields = (label: string) => [...document.querySelectorAll(`[aria-label="${label}"]`)] as HTMLInputElement[];
const type = async (el: Element, value: string) => act(async () => {
  const proto = el instanceof window.HTMLSelectElement ? window.HTMLSelectElement.prototype : el instanceof window.HTMLTextAreaElement ? window.HTMLTextAreaElement.prototype : window.HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, 'value')!.set!.call(el, value);
  el.dispatchEvent(new window.Event(el instanceof window.HTMLSelectElement ? 'change' : 'input', { bubbles: true }));
});
const blur = async (el: Element) => act(async () => { el.dispatchEvent(new window.FocusEvent('focusout', { bubbles: true })); });
const key = async (el: Element, k: string) => act(async () => { el.dispatchEvent(new window.KeyboardEvent('keydown', { key: k, bubbles: true })); });
const click = async (el: Element | undefined) => act(async () => { (el as HTMLElement).click(); });
const textOf = (file: number, id: number) => getTestState().projectText[file]?.[id + 1]?.[0];

const SCRIPT = `Lyra (happy): The bridge is fixed, {player}!
Player: Finally.
Guard: Move along.
The wind howls.
Narrator: Note: it is cold.
Lyra: Want to cross first?
> Yes [effects: lyra.trust + 5, lyra.met = true]
  Lyra: After you!
  end crossed
> Not yet [if: lyra.trust >= 5] [cancel]
  Lyra (sad): Suit yourself. [side: right]
if lyra.met and lyra.trust > 2
  Lyra: Friends now.
else if not lyra.met
  Lyra: Who are you?
else
  -> nowhere
#again
[effects: toggle lyra.met]
Lyra: Line with a break\\nhere. [if: {"kind":"quest","quest":"q1","is":"active"}]`;

(async () => {
  try {
    // ---- script parser round trip (no UI) ----------------------------------------------------------------------------
    const texts: string[] = [];
    let blockN = 0;
    const parse = (script: string) => {
      const p = new ConversationScriptParser({
        characters: [{ dbSymbol: 'lyra', name: 'Lyra' }],
        states: [{ uid: 1, fullName: 'lyra.trust', type: 'number' }, { uid: 2, fullName: 'lyra.met', type: 'flag' }],
        textId: (t: string) => (texts.includes(t) ? texts.indexOf(t) : texts.push(t) - 1),
        blockId: () => `b${++blockN}`,
      });
      return { blocks: p.parse(script), problems: p.problems };
    };
    const first = parse(SCRIPT);
    const b = first.blocks;
    expect('script: speakers (character + emotion, player, free name, narrator, explicit narrator)',
      b[0].speaker.character === 'lyra' && b[0].emotion === 'happy' && b[1].speaker.type === 'player' && b[2].speaker.type === 'name' &&
      texts[b[2].speaker.nameText] === 'Guard' && b[3].speaker.type === 'narrator' && b[4].speaker.type === 'narrator' && texts[b[4].text] === 'Note: it is cold.');
    expect('script: options with effects, condition, cancel and nested lines; end with outcome',
      b[6].kind === 'choice' && b[6].options.length === 2 && b[6].options[0].effects.length === 2 && b[6].options[0].effects[0].amount === 5 &&
      b[6].options[1].condition.op === 'ge' && b[6].cancel === 1 && b[6].options[0].blocks[1].kind === 'end' && b[6].options[0].blocks[1].outcome === 'crossed' &&
      b[6].options[1].blocks[0].side === 'right');
    expect('script: if / else if / else chain and "and"', b[7].kind === 'branch' && b[7].condition.all.length === 2 && b[7].else[0].kind === 'branch' &&
      b[7].else[0].condition.not.uid === 2 && b[7].else[0].else[0].kind === 'jump');
    expect('script: label, toggle effect, \\n in text, JSON condition kept', b[8].label === 'again' && b[8].effects[0].kind === 'toggle_state' &&
      texts[b[9].text] === 'Line with a break\nhere.' && b[9].condition.kind === 'quest');
    expect('script: no problems on valid input', first.problems.length === 0);
    const written = conversationToScript(b, { text: (id: number) => texts[id], characterName: (s: string) => (s === 'lyra' ? 'Lyra' : s), stateName: (uid: number) => (uid === 1 ? 'lyra.trust' : uid === 2 ? 'lyra.met' : undefined) });
    const again = parse(written);
    const strip = (x: any) => JSON.parse(JSON.stringify(x, (k, v) => (k === 'id' ? undefined : v)));
    expect('script: blocks -> script -> blocks gives the same blocks and texts', JSON.stringify(strip(again.blocks)) === JSON.stringify(strip(b)) && again.problems.length === 0);
    // what a scene does besides talking (H4.4)
    const DEEDS = `[wait 0.5]
[sound knock, volume 80]
[music sad, pitch 90]
[stop music, 2 s]
[map music]
[cry pikachu]
[screen dark]
[screen colour 10 -20 30 200, 0 s]
[screen shake 7, 1 s, go on]
[bubble lyra love]
[bubble this angry, go on]
[picture letter, 1 s]
[picture away]
[go to 12 7 8 up]
[play other_scene]
[battle vex, may lose]
won
  Lyra: You did it!
lost
  [effects: lyra.met = true]
[battle wild gastly 12, no escape]
Narrator: won
Narrator: [wait 1]`;
    const deeds = parse(DEEDS);
    const write = (blocks: any[]) => conversationToScript(blocks, { text: (id: number) => texts[id], characterName: (s: string) => (s === 'lyra' ? 'Lyra' : s), stateName: (uid: number) => (uid === 2 ? 'lyra.met' : undefined) });
    expect('script: everything a scene does, read and written the same', deeds.problems.length === 0 && write(deeds.blocks) === DEEDS && deeds.blocks.length === 19);
    const fight = deeds.blocks[15];
    expect('script: a battle with what follows it; words that look like commands stay words', fight.kind === 'battle' && fight.canLose && fight.win.length === 1 && fight.lose[0].kind === 'effects' && fight.flee.length === 0 &&
      deeds.blocks[16].creature === 'gastly' && deeds.blocks[16].level === 12 && !deeds.blocks[16].canFlee && texts[deeds.blocks[17].text] === 'won' && deeds.blocks[18].kind === 'line');
    const odd = [{ id: 'x', kind: 'go_to', to: { map: 3, x: 1, y: 2, direction: 0, door: 4, spot: '' } }, { id: 'y', kind: 'sound', do: 'play', channel: 'se', file: 'a, b', volume: 100, pitch: 100, seconds: 1, creature: '' }, { id: 'z', kind: 'go_to', to: null }];
    expect('script: what the short form cannot say is kept as JSON', JSON.stringify(strip(parse(write(odd)).blocks)) === JSON.stringify(strip(odd)));
    expect('script: a command that cannot be read is reported', parse('[screen purple]\n[sound knock, loudly]').problems.length === 2);

    const bad = parse('Lyra: hi [effects: nope.x + 1]\n  indented\nelse\n-> x\n> \n');
    expect('script: problems name the line (unknown state, stray indent, lone else, empty option)', bad.problems.length >= 4 && bad.problems.some((p: any) => p.text.includes('nothing in Memory is called "nope.x"') && p.line === 1));

    // ---- Database › Characters ---------------------------------------------------------------------------------------
    const reactRoot = createRoot(root());
    await act(async () => { reactRoot.render(<ThemeProvider theme={theme}><MemoryRouter><CharactersPage /></MemoryRouter></ThemeProvider>); });
    expect('characters page opens empty', text().includes('No character yet'));
    await type(field('New character id')!, 'lyra');
    await click(button('＋ Character'));
    let lyra = getTestState().projectData.characters.lyra;
    expect('a new character gets id, dialog file 700000 and a name text', lyra && lyra.csvFileId === 700000 && textOf(700000, 0) === 'Lyra' &&
      getTestState().savingData.map.has('characters/lyra') && getTestState().savingText.map.has('700000'));
    expect('the text file has a column per language', getTestState().projectText[700000][0].join() === 'en,fr');
    const name = field('Name')!;
    await type(name, 'Lyra Vale');
    await blur(name);
    expect('editing the name writes the text', textOf(700000, 0) === 'Lyra Vale');
    await click(button('＋ Portrait'));
    await click(button('＋ Portrait'));
    lyra = getTestState().projectData.characters.lyra;
    expect('portraits get the next free suggested emotion', lyra.portraits.map((p: any) => p.emotion).join() === 'neutral,happy');
    await click(fields('Portrait')[1]);
    expect('picking a portrait file stores its name without extension', getTestState().projectData.characters.lyra.portraits[1].image === 'lyra_happy');
    const pitch = field('Pitch')!;
    await type(pitch, '400');
    await blur(pitch);
    expect('numbers are clamped when the field is left', getTestState().projectData.characters.lyra.voice.pitch === 150);
    await click(button('Used by'));
    expect('the event that is Lyra is listed', text().includes('Events that are them') && !!button('lyra_npc'));
    expect('characters pass the load validator', CHARACTER_VALIDATOR.safeParse(getTestState().projectData.characters.lyra).success);
    expect('a character file from before any field existed still loads',
      CHARACTER_VALIDATOR.safeParse({ klass: 'Character', id: 3, dbSymbol: 'old', csvFileId: 700001 }).success);
    await act(async () => reactRoot.unmount());

    // ---- World › Scenes ---------------------------------------------------------------------------------------
    const root2 = createRoot(root());
    const Live = () => {
      const [state] = useGlobalState();
      void state;
      return <ScenesPage />;
    };
    await act(async () => { root2.render(<ThemeProvider theme={theme}><MemoryRouter><Live /></MemoryRouter></ThemeProvider>); });
    await type(field('Name of a new scene')!, 'lyra_bridge');
    await click(button('＋ New'));
    let convo = getTestState().projectData.conversations.lyra_bridge;
    expect('a new scene gets dialog file 600000 and one line to start from', convo && convo.csvFileId === 600000 && convo.blocks.length === 1 && convo.blocks[0].kind === 'line');
    await type(field('Main character')!, 'lyra');
    const paste = async (words: string, at?: Element | null) => act(async () => {
      (at as HTMLElement | undefined)?.focus();
      const event = new window.Event('paste', { bubbles: true, cancelable: true });
      Object.defineProperty(event, 'clipboardData', { value: { getData: () => words } });
      (document.activeElement ?? document.body).dispatchEvent(event);
    });
    const areas = () => [...document.querySelectorAll('textarea[data-words]')] as HTMLTextAreaElement[];
    await paste(SCRIPT.replace('Lyra (happy)', 'Lyra Vale (happy)'), areas()[0]);
    convo = getTestState().projectData.conversations.lyra_bridge;
    expect('a pasted dialogue takes the place of the empty line (character found by its name)', convo.blocks.length === 10 && convo.blocks[0].speaker.character === 'lyra' && convo.character === 'lyra');
    expect('its words go into the scene\'s file', textOf(600000, convo.blocks[0].text) === 'The bridge is fixed, {player}!' && convo.nextTextId > 10);
    expect('outcomes are listed for events', conversationOutcomes(convo).join() === 'crossed');
    expect('the page shows speakers, answers, the condition and the end', text().includes('Lyra Vale') && fields('Answer').map((f) => f.value).join() === 'Yes,Not yet' && text().includes('if lyra.met is on and lyra.trust gt 2') && text().includes('end: crossed'));
    await click([...document.querySelectorAll('[role="tab"]')].find((x) => x.textContent === 'Else') as HTMLElement); // inside another path there is no room side by side
    const wrong = [...document.querySelectorAll('.chip.wrong')].find((c) => c.textContent!.includes('back to Nowhere')) as HTMLElement;
    await click(wrong);
    expect('a heading that does not exist: the chip is marked, its settings say why', field('Settings of the step')!.textContent!.includes('Back to #nowhere, which does not exist'));
    const lines = areas();
    await act(async () => { lines[0].focus(); });
    await type(lines[0], 'Fixed!');
    await click(button('B'));
    await act(async () => { lines[0].blur(); });
    convo = getTestState().projectData.conversations.lyra_bridge;
    expect('editing a line (marker buttons insert PSDK markers)', /\\s\[b\]/.test(textOf(600000, convo.blocks[0].text)) && textOf(600000, convo.blocks[0].text).includes('Fixed!'));
    await click(document.querySelector('.line .handle') as HTMLElement);
    await click(document.querySelector('button[title="Down (Alt+↓)"]') as HTMLElement);
    expect('steps can be moved with a button', getTestState().projectData.conversations.lyra_bridge.blocks[1].id === convo.blocks[0].id);
    // the steps of the menu
    const scene = () => getTestState().projectData.conversations.lyra_bridge;
    const last = () => scene().blocks[scene().blocks.length - 1];
    const pick = async (label: string) => click([...document.querySelectorAll('[role="option"]')].find((x) => x.textContent!.includes(label)) as HTMLElement);
    const add = async (label: string) => {
      const pluses = [...document.querySelectorAll('.writing > .steps > .row > .plus')];
      await click(pluses[pluses.length - 1] as HTMLElement);
      await pick(label);
      return last();
    };
    await add('End the scene here');
    expect('adding a step at the end', last().kind === 'end');
    expect('scenes pass the load validator', CONVERSATION_VALIDATOR.safeParse(scene()).success);
    await add('Wait');
    const seconds = field('Seconds')!;
    await type(seconds, '2,5');
    await blur(seconds);
    expect('a wait with a comma', last().seconds === 2.5);
    await add('Battle with a trainer');
    expect('a battle says what is missing; only a win can follow until losing is allowed', text().includes('Pick the trainer of the battle.') && !!document.querySelector('[aria-label="If the player wins"]') && !document.querySelector('[aria-label="If the player loses"]'));
    await click([...document.querySelectorAll('label')].find((l) => l.textContent?.includes('losing is allowed'))!.querySelector('input')!);
    await click(document.querySelector('[aria-label="If the player loses"] [data-end]') as HTMLElement);
    await type(document.activeElement!, 'Ouch.');
    await act(async () => { (document.activeElement as HTMLElement).blur(); });
    expect('a line after a loss; the fainted party is mentioned until it is healed', last().lose[0].kind === 'line' && text().includes('add the effect “Heal the party”'));
    await add('Play another scene');
    await click(button('＋ New', field('Settings of the step')!));
    const wanted = field('Name of the new scene') as HTMLInputElement;
    await type(wanted, 'After The Bridge');
    await key(wanted, 'Enter');
    expect('a new scene is made where it is needed', !!getTestState().projectData.conversations.after_the_bridge && last().scene === 'after_the_bridge');
    await click([...document.querySelectorAll('[role="button"]')].find((x) => x.textContent?.startsWith('after_the_bridge')) as HTMLElement);
    await click(button('What starts it (1)'));
    expect('used by: the scene that plays it, one click away', !!button('lyra_bridge') && !text().includes('after_the_bridge · unused') && text().includes('lyra_bridge · unused'));
    expect('scenes with the new blocks pass the load validator', CONVERSATION_VALIDATOR.safeParse(scene()).success);
    await act(async () => root2.unmount());
    // the rest of this test plays the scene as it was
    await act(async () => setTestState({ ...getTestState(), projectData: { ...getTestState().projectData, conversations: { lyra_bridge: { ...scene(), blocks: scene().blocks.filter((x: any) => !['wait', 'battle', 'scene'].includes(x.kind)) } } } }));

    // ---- event node "Conversation" -----------------------------------------------------------------------------------
    const event = {
      ...getTestState().projectData.events.lyra_npc,
      commands: {
        s1: { type: 'start', trigger: 'key_press', priority: 1, state: 'any', signal: '', subject: '', connections: { c1: { sourceHandle: 'Sright_default', target: 'p1', targetHandle: 'Tleft_default' } }, studioData: studioData(0) },
        p1: { type: 'play_conversation', conversation: 'lyra_bridge', outcomes: [], connections: { 'p1Sright_default-m1Tleft_default': { sourceHandle: 'Sright_default', target: 'm1', targetHandle: 'Tleft_default' } }, studioData: studioData(400) },
        m1: { type: 'show_message', message: 0, narrator: 1, nameColor: '#000000', showMessageBox: true, messageBoxPosition: 'bottom', messageBoxAppearance: '', lookAtThisEvent: false, lookToOtherEvent: '__undef__', minimap: '', portraits: [], character: 'lyra', emotion: 'happy', connections: {}, studioData: studioData(800) },
      },
    };
    setTestState({ ...getTestState(), projectData: { ...getTestState().projectData, events: { lyra_npc: event } } });
    expect('problems: a node whose scene outcomes changed', worldEventProblems(event, ['lyra_npc'], [1], { characters: getTestState().projectData.characters, conversations: getTestState().projectData.conversations })
      .some((p: any) => p.text.includes('outcomes of lyra_bridge changed')));
    const ref = React.createRef<any>();
    const editorRoot = document.createElement('div');
    document.body.appendChild(editorRoot);
    const r3 = createRoot(editorRoot);
    const LiveEditor = () => {
      const [state] = useGlobalState();
      return <EventProvider event={state.projectData.events.lyra_npc}><WorldCommandEditor ref={ref} commandId="p1" event={state.projectData.events.lyra_npc} type="play_conversation" /></EventProvider>;
    };
    await act(async () => { r3.render(<ThemeProvider theme={theme}><MemoryRouter><LiveEditor /></MemoryRouter></ThemeProvider>); });
    expect('the node editor lists the outputs it will have', editorRoot.textContent!.includes('Outputs: crossed, ended'));
    await act(async () => { ref.current.onClose(); });
    const node = getTestState().projectData.events.lyra_npc.commands.p1;
    const wire = Object.values(node.connections)[0] as any;
    expect('closing the editor stores the outcomes and keeps the wire on "ended" (now Sright_0)', node.outcomes.join() === 'crossed' && wire.sourceHandle === 'Sright_0' && wire.target === 'm1');
    expect('handles are numbered from the bottom like the game reads them', conversationHandle(['a', 'b'], 'a') === 'Sright_2' && conversationHandle(['a', 'b'], 'ended') === 'Sright_0' && conversationHandle([], 'ended') === 'Sright_default');
    const remap = remapConversationConnections('p1', { x: { sourceHandle: 'Sright_1', target: 't', targetHandle: 'Tleft_default' }, y: { sourceHandle: 'Sright_2', target: 'u', targetHandle: 'Tleft_default' } }, ['a', 'b'], ['b', 'c']);
    expect('wires follow their outcome word when outcomes change; removed outcomes lose their wire',
      remap.dropped === 1 && (Object.values(remap.connections)[0] as any).sourceHandle === 'Sright_2');
    expect('the event (character, show_message speaker, conversation node) passes the load validator', EVENT_VALIDATOR.safeParse(getTestState().projectData.events.lyra_npc).success);
    const oldMessage = EVENT_COMMAND_VALIDATOR.safeParse({ ...event.commands.m1, character: undefined, emotion: undefined });
    expect('a message saved before milestone 3 still loads (no speaker character)', oldMessage.success && oldMessage.data.character === '');

    if (process.env.VERDIA_EXPORT) {
      const fs = require('fs');
      const dir = process.env.VERDIA_EXPORT;
      for (const sub of ['characters', 'conversations', 'events', 'worldStates']) fs.mkdirSync(`${dir}/Data/Studio/${sub}`, { recursive: true });
      fs.mkdirSync(`${dir}/Data/Text/Dialogs`, { recursive: true });
      const s = getTestState();
      fs.writeFileSync(`${dir}/Data/Studio/characters/lyra.json`, JSON.stringify(CHARACTER_VALIDATOR.parse(s.projectData.characters.lyra)));
      fs.writeFileSync(`${dir}/Data/Studio/conversations/lyra_bridge.json`, JSON.stringify(CONVERSATION_VALIDATOR.parse(s.projectData.conversations.lyra_bridge)));
      fs.writeFileSync(`${dir}/Data/Studio/events/lyra_npc.json`, JSON.stringify(EVENT_VALIDATOR.parse(s.projectData.events.lyra_npc)));
      fs.writeFileSync(`${dir}/Data/Studio/worldStates/lyra.json`, JSON.stringify(group));
      const { stringify } = require('csv-stringify/sync'); // what saveProjectTexts writes
      for (const id of [600000, 700000]) fs.writeFileSync(`${dir}/Data/Text/Dialogs/${id}.csv`, stringify(s.projectText[id]));
    }
  } catch (e: any) { console.log('THROWN:', e.message, e.stack?.split('\n').slice(0, 4).join(' | ')); }
  console.log('console.error entries:', errors.length); errors.slice(0, 4).forEach((x) => console.log(' -', x));
})();
