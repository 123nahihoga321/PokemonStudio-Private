// Renders World › Events (canvas, Verdia nodes, states, placements, problems) in a simulated browser, edits through the
// UI, and checks that what Studio would save passes the validators used when a project loads.
import React from 'react';
import './i18n_stub';
import { JSDOM } from 'jsdom';
const dom = new JSDOM('<div id="root"></div>', { pretendToBeVisual: true });
(global as any).window = dom.window; (global as any).document = dom.window.document;
(global as any).HTMLElement = dom.window.HTMLElement; (global as any).Element = dom.window.Element;
for (const name of ['HTMLInputElement', 'HTMLSelectElement', 'HTMLTextAreaElement', 'HTMLFormElement', 'Node', 'MouseEvent', 'KeyboardEvent', 'navigator', 'getComputedStyle']) (global as any)[name] ??= (dom.window as any)[name];
(global as any).ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
(global as any).DOMMatrixReadOnly = class { m22 = 1; constructor() {} };
(global as any).IS_REACT_ACT_ENVIRONMENT = true;
(globalThis as any).__SKIP_SELECT_OPTIONS__ = true;
(window as any).confirm = () => true; (window as any).verdiaConfirm = () => true;
(window as any).api = { isDev: false, platform: 'linux' };
const errors: string[] = [];
console.error = (...a: any[]) => { if (!String(a[0]).includes('ReactDOMTestUtils.act')) errors.push(String(a[0]).slice(0, 300) + ' ' + String(a[1] ?? '').slice(0, 200)); };
console.warn = () => {};
// eslint-disable-next-line
const { createRoot } = require('react-dom/client'); const { act } = require('react-dom/test-utils');
const { MemoryRouter } = require('react-router-dom'); const { ThemeProvider } = require('styled-components'); const theme = require('../../../src/AppTheme').default;
const { setTestState, getTestState } = require('./world_stub');
const { SavingMap, SavingTextMap } = require('../../../src/utils/SavingUtils');
const { EventEditor } = require('../../../src/views/components/world/event/EventEditor');
const { EventProvider } = require('../../../src/views/components/world/event/common/EventContext');
const { WorldCommandEditor } = require('../../../src/views/components/world/event/commands/world/WorldCommandEditor');
const { EVENT_VALIDATOR } = require('../../../src/models/entities/event/event');
const { EVENT_PLACEMENTS_VALIDATOR } = require('../../../src/models/entities/eventPlacements');
const { worldEventProblems } = require('../../../src/utils/events/worldEventProblems');
const { createEvent } = require('../../../src/utils/entityCreation');

const expect = (label: string, ok: boolean) => console.log(ok ? 'PASS' : 'FAIL', label);
const studioData = (x: number) => ({ x, y: 0, comments: [] });
const conn = (target: string, handle = 'Sright_default') => ({ [`c_${target}_${handle}`]: { sourceHandle: handle, target, targetHandle: 'Tleft_default' } });
const base = createEvent({});
const event = {
  ...base,
  dbSymbol: 'test_sign',
  states: [
    { ...base.states[0], id: 'rich', name: 'Rich', condition: { kind: 'state', uid: 1, op: 'ge', value: 3 } },
    { ...base.states[0], id: 'plain', name: 'Plain' },
  ],
  commands: {
    s1: { type: 'start', trigger: 'key_press', priority: 1, state: 'any', signal: '', subject: '', connections: conn('n1'), studioData: studioData(0) },
    n1: { type: 'condition', condition: { kind: 'state', uid: 1, op: 'ge', value: 3 }, connections: { ...conn('n2', 'Sright_1'), ...conn('n3', 'Sright_0') }, studioData: studioData(400) },
    n2: { type: 'effects', effects: [{ kind: 'add_state', uid: 1, amount: 1 }], connections: conn('n4'), studioData: studioData(800) },
    n3: { type: 'once', connections: {}, studioData: studioData(800) },
    n4: { type: 'give_badge', connections: {}, studioData: studioData(1200) },
    n5: { type: 'emit_signal', signal: 'custom.lonely', subject: '', connections: {}, studioData: studioData(1600) },
    n6: { type: 'move_event', target: 'sign2', route: 'left 2, dance', repeat: false, wait: true, connections: {}, studioData: studioData(2000) },
  },
};
const group = { klass: 'StateGroup', id: 1, dbSymbol: 'test', path: '', description: '', entries: [{ uid: 1, key: 'coins', type: 'number', scope: 'global', variableId: 101, default: 0, description: '', tags: [] }] };
setTestState({
  projectPath: '/project',
  projectData: {
    events: { test_sign: event, other: { ...base, dbSymbol: 'other', id: 2 } },
    worldStates: { test: group },
    eventPlacements: {},
    maps: { map_a: { klass: 'Map', id: 1, dbSymbol: 'map_a' }, map_b: { klass: 'Map', id: 2, dbSymbol: 'map_b' } },
    quests: {}, items: { potion: {} }, pokemon: {},
  },
  projectText: {},
  savingData: new SavingMap(),
  savingText: new SavingTextMap(),
  selectedDataIdentifier: { event: 'test_sign' },
  worldStateIds: { nextUid: 2, nextSwitch: 201, nextVariable: 102 },
});

const root = () => document.getElementById('root')!;
const text = () => root().textContent ?? '';
const button = (label: string) => [...document.querySelectorAll('button')].find((b) => (b.textContent ?? '').trim().startsWith(label)) as HTMLElement | undefined;
const field = (label: string) => document.querySelector(`[aria-label="${label}"]`) as HTMLInputElement | HTMLSelectElement | null;
const type = async (el: Element, value: string) => act(async () => {
  const proto = el instanceof window.HTMLSelectElement ? window.HTMLSelectElement.prototype : window.HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, 'value')!.set!.call(el, value);
  el.dispatchEvent(new window.Event(el instanceof window.HTMLSelectElement ? 'change' : 'input', { bubbles: true }));
});
const blur = async (el: Element) => act(async () => { el.dispatchEvent(new window.FocusEvent('focusout', { bubbles: true })); });
const click = async (el: Element | undefined) => act(async () => { (el as HTMLElement).click(); });
const current = () => getTestState().projectData.events.test_sign;

(async () => {
  const reactRoot = createRoot(root());
  try {
    const Page = () => <EventEditor event={getTestState().projectData.events.test_sign} />;
    const Live = () => {
      const { useGlobalState } = require('./world_stub');
      const [state] = useGlobalState();
      return <EventEditor event={state.projectData.events.test_sign} />;
    };
    await act(async () => { reactRoot.render(<ThemeProvider theme={theme}><MemoryRouter><Live /></MemoryRouter></ThemeProvider>); });
    void Page;
    expect('event editor opens with the states panel', text().includes('States (2)') && text().includes('Rich') && text().includes('Plain'));
    expect('Verdia nodes show readable summaries', text().includes('If test.coins ge 3') && text().includes('test.coins + 1') && text().includes('first time') && text().includes('already done'));
    expect('the start node offers states and "every state"', !!field('State') && [...(field('State') as HTMLSelectElement).options].map((o) => o.value).join() === 'any,rich,plain');
    await type(field('State')!, 'plain');
    expect('choosing a start\'s state saves it', current().commands.s1.state === 'plain');

    // states
    await click(button('＋ State at the top'));
    expect('a new state goes to the top, with the sprite of the old top', current().states.length === 3 && current().states[0].id === 'state_3');
    await click([...document.querySelectorAll('button[title="Move down"]')][0]);
    expect('states can be reordered', current().states[1].id === 'state_3');
    const nameInput = document.querySelectorAll('[aria-label="State name"]')[1] as HTMLInputElement;
    await type(nameInput, 'Night');
    await blur(nameInput);
    expect('renaming a state', current().states[1].name === 'Night');

    // placements
    await click(button('Placed'));
    await click(button('＋ Place on a map'));
    let file = getTestState().projectData.eventPlacements.map_a;
    expect('placing creates the map\'s placement file with uid 1', file && file.placements[0].uid === 1 && file.nextUid === 2 && getTestState().savingData.map.has('eventPlacements/map_a'));
    await type(field('X')!, '14');
    await type(field('Y')!, '9');
    const alias = field('Alias')!;
    await type(alias, 'Old Sign');
    await blur(alias);
    file = getTestState().projectData.eventPlacements.map_a;
    expect('coordinates and alias are saved (alias cleaned)', file.placements[0].x === 14 && file.placements[0].y === 9 && file.placements[0].alias === 'old_sign');
    await type(field('Map')!, 'map_b');
    const files = getTestState().projectData.eventPlacements;
    expect('moving a placement to another map gives it a uid there and keeps its tile', files.map_a.placements.length === 0 && files.map_b.placements[0].x === 14 && files.map_b.placements[0].uid === 1);

    // problems
    await click(button('⚠ Problems'));
    expect('problems: unsupported node, unconnected nodes, unknown route word', text().includes('"give_badge" is not available in the game yet') &&
      text().includes('"emit_signal" node is not connected') && text().includes('Unknown route words: dance'));

    // editor of a Verdia node (effects): add an effect, close, saved
    const ref = React.createRef<any>();
    const editorRoot = document.createElement('div');
    document.body.appendChild(editorRoot);
    const r2 = createRoot(editorRoot);
    await act(async () => {
      r2.render(<ThemeProvider theme={theme}><MemoryRouter><EventProvider event={current()}><WorldCommandEditor ref={ref} commandId="n2" event={current()} type="effects" /></EventProvider></MemoryRouter></ThemeProvider>);
    });
    const addEffect = editorRoot.querySelector('[aria-label="Add effect"]') as HTMLSelectElement;
    await type(addEffect, 'give_item');
    const item = editorRoot.querySelector('[aria-label="Item"]') as HTMLInputElement;
    await type(item, 'potion');
    await act(async () => { ref.current.onClose(); });
    expect('effects editor saves on close', current().commands.n2.effects.length === 2 && current().commands.n2.effects[1].item === 'potion');

    expect('the edited event passes the load validator', EVENT_VALIDATOR.safeParse(current()).success);
    expect('placement files pass the load validator', Object.values(getTestState().projectData.eventPlacements).every((f: any) => EVENT_PLACEMENTS_VALIDATOR.safeParse(f).success));
    const old = { ...current(), commands: { ...current().commands, x: { type: 'teleport_player', connections: {}, studioData: studioData(0) } } };
    delete (old as any).states;
    const parsed = EVENT_VALIDATOR.safeParse(old);
    expect('an event saved before milestone 2 (no states, untyped teleport node) still loads', parsed.success && parsed.data.states.length === 0 && parsed.data.commands.x.mapId === 0);
    expect('problem checker: two talk starts in one state', worldEventProblems({ ...current(), commands: {
      a: { type: 'start', trigger: 'key_press', priority: 1, state: 'rich', signal: '', subject: '', connections: {}, studioData: studioData(0) },
      b: { type: 'start', trigger: 'contact', priority: 2, state: 'rich', signal: '', subject: '', connections: {}, studioData: studioData(0) } } }, [], [1])
      .some((p: any) => p.text.includes('2 talk/touch/step on/auto starts')));
    // what Studio saves, for the game-side round trip (custom/tests/world/world_roundtrip_test.rb)
    if (process.env.VERDIA_EXPORT) {
      const fs = require('fs');
      const dir = process.env.VERDIA_EXPORT;
      fs.mkdirSync(`${dir}/Data/Studio/events`, { recursive: true });
      fs.mkdirSync(`${dir}/Data/Studio/eventPlacements`, { recursive: true });
      fs.mkdirSync(`${dir}/Data/Studio/worldStates`, { recursive: true });
      fs.writeFileSync(`${dir}/Data/Studio/events/test_sign.json`, JSON.stringify(EVENT_VALIDATOR.parse(current())));
      Object.values(getTestState().projectData.eventPlacements).forEach((f: any) => fs.writeFileSync(`${dir}/Data/Studio/eventPlacements/${f.dbSymbol}.json`, JSON.stringify(f)));
      fs.writeFileSync(`${dir}/Data/Studio/worldStates/test.json`, JSON.stringify(group));
    }
  } catch (e: any) { console.log('THROWN:', e.message, e.stack?.split('\n').slice(0, 4).join(' | ')); }
  console.log('console.error entries:', errors.length); errors.slice(0, 4).forEach((x) => console.log(' -', x));
})();
