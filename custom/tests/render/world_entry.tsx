// Renders Database › World state with 10,000 generated entries in a simulated browser, edits it, imports, builds a
// condition, and checks that everything it saves still passes the validators used when Studio loads a project.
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
const { WorldStatePage } = require('../../../src/views/pages/database/WorldState.page');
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
setTestState({
  projectPath: '/project',
  projectData: { worldStates, quests: { fix_bridge: quest }, items: { potion: {}, plank: {} }, pokemon: { pikachu: {} } },
  worldStateIds: { nextUid: uid + 1, nextSwitch: 9001, nextVariable: 8000 }, // generated data uses switches up to 6200, variables up to 4100
  savingWorldStateIds: false,
  savingData: { map: new Map() },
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

(async () => {
  const reactRoot = createRoot(root());
  try {
    let t = Date.now();
    await act(async () => { reactRoot.render(<ThemeProvider theme={theme}><WorldStatePage /></ThemeProvider>); });
    const opened = Date.now() - t;
    expect(`opens with 10,000 entries (${opened} ms)`, text().includes('10000 entries in 200 groups') && opened < 5000);
    expect('only visible rows are in the DOM (virtualised)', fields('Entry name').length > 5 && fields('Entry name').length < 80);
    expect('groups shown by folder', text().includes('region_0') && text().includes('region_0.group_0'));

    t = Date.now();
    await type(field('Search world state')!, 'group_77 count');
    const searched = Date.now() - t;
    expect(`search across 10,000 entries (${searched} ms)`, text().includes('matching entries') && text().includes('region_7.group_77.count_6') && searched < 1500);
    const hit = [...document.querySelectorAll('[role="button"]')].find((d) => (d.textContent ?? '').startsWith('region_7.group_77.count_7'));
    await click(hit);
    expect('clicking a search hit opens its group', getTestState().selectedDataIdentifier.worldState === 'group_77');
    await type(field('Search world state')!, '');

    // rename keeps uid and storage
    const firstName = fields('Entry name')[0] as HTMLInputElement;
    const before = group('group_77').entries[0];
    await type(firstName, 'Bridge Repaired!');
    await blur(firstName);
    const after = group('group_77').entries[0];
    expect('rename cleans the name and keeps uid and switch', after.key === 'bridge_repaired' && after.uid === before.uid && after.switchId === before.switchId);
    expect('the changed group is marked for saving', getTestState().savingData.map.has('worldStates/group_77'));
    // a name already used in the group gets a suffix
    const second = fields('Entry name')[1] as HTMLInputElement;
    await type(second, 'bridge_repaired');
    await blur(second);
    expect('duplicate name in a group gets a suffix', group('group_77').entries[1].key === 'bridge_repaired_2');

    // type change flag -> number: switch dropped, a variable from the counters
    const nextVariable = getTestState().worldStateIds.nextVariable;
    await type(fields('Type')[0], 'number');
    const changed = group('group_77').entries[0];
    expect('flag -> number takes a new variable id and drops the switch', changed.variableId === nextVariable && changed.switchId === undefined && changed.default === 0);
    expect('counters move on and are marked for saving', getTestState().worldStateIds.nextVariable === nextVariable + 1 && getTestState().savingWorldStateIds);
    await type(fields('Max')[0], '5');
    await blur(fields('Max')[0]);
    await type(fields('Min')[0], '9');
    await blur(fields('Min')[0]);
    expect('min above max is corrected', group('group_77').entries[0].min === 9 && group('group_77').entries[0].max === 9 && group('group_77').entries[0].default === 9);
    await type(fields('Scope')[0], 'map');
    expect('global -> per map: no storage id', group('group_77').entries[0].variableId === undefined && group('group_77').entries[0].scope === 'map');

    // add / delete entries
    const count = group('group_77').entries.length;
    await click(button('＋ Choice'));
    const added = group('group_77').entries[count];
    expect('new choice entry gets a uid and variable', added.type === 'choice' && added.uid === getTestState().worldStateIds.nextUid - 1 && added.variableId !== undefined);
    await click([...document.querySelectorAll('button[title="Delete entry"]')].pop());
    expect('delete entry', group('group_77').entries.length === count || group('group_77').entries.length === count - 1);

    // new group
    await type(field('New group path')!, 'Verdale/Bridge');
    await click(button('＋ Group'));
    expect('new group from a path', !!group('verdale_bridge') && group('verdale_bridge').path === 'verdale/bridge' && getTestState().selectedDataIdentifier.worldState === 'verdale_bridge');
    await click(button('＋ Flag'));
    const flag = group('verdale_bridge').entries[0];
    expect('new flag skips switches used outside the database (Story events 9001-9002)', flag.switchId === 9003);

    // import (and again: nothing new)
    await click(button('Import'));
    const imported = group('imported');
    expect('import: RMXP names keep their ids, engine ones tagged', !!imported && imported.entries.some((e: any) => e.key === 'gender' && e.switchId === 1 && e.tags.includes('engine')) &&
      imported.entries.some((e: any) => e.key === 'door_opened' && e.switchId === 9500) && imported.entries.some((e: any) => e.key === 'player_id' && e.variableId === 1));
    const storyGroup = group('story_events');
    expect('import: Story events flag and value keep their ids and types', storyGroup.entries.some((e: any) => e.key === 'met_marek' && e.type === 'flag' && e.switchId === 9001) &&
      storyGroup.entries.some((e: any) => e.key === 'rel_lyra_trust' && e.type === 'number' && e.variableId === 9002));
    const totalAfterImport = buildWorldStateRows(getTestState().projectData.worldStates).length;
    await click(button('Import'));
    expect('import twice adds nothing', buildWorldStateRows(getTestState().projectData.worldStates).length === totalAfterImport && text().includes('Nothing new to import'));
    expect('everything Studio would save passes the load validators', valid());

    // delete a group
    const shown = getTestState().selectedDataIdentifier.worldState;
    await click(button('Delete group'));
    expect('delete group removes it and marks its file for deletion', !group(shown) && getTestState().savingData.map.get(`worldStates/${shown}`) === 'DELETE');

    // condition builder
    await click(button('Condition builder'));
    await type(field('Add condition')!, 'state');
    await click(document.querySelector('button[title="Pick a world state entry"]')!);
    await type(field('Search world state')!, 'verdale bridge');
    const option = [...document.querySelectorAll('[role="option"]')][0];
    await click(option);
    await type(field('Add condition')!, 'time');
    await type(field('Add effect')!, 'give_item');
    await type(field('Item')!, 'potion');
    const condition = JSON.parse(document.querySelector('[aria-label="Condition JSON"]')!.textContent!);
    const effects = JSON.parse(document.querySelector('[aria-label="Effects JSON"]')!.textContent!);
    expect('condition builder produces valid condition JSON', CONDITION_VALIDATOR.safeParse(condition).success && condition.all.length === 2 && condition.all[0].uid === flag.uid);
    expect('effect editor produces valid effect JSON', EFFECT_LIST_VALIDATOR.safeParse(effects).success && effects[0].item === 'potion');

    // pure functions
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
    expect(`state picker search over 10,000 entries (${((Date.now() - t) / 20).toFixed(1)} ms each)`, (Date.now() - t) / 20 < 50);
  } catch (e: any) { console.log('THROWN:', e.message, e.stack?.split('\n').slice(0, 3).join(' | ')); }
  console.log('console.error entries:', errors.length); errors.slice(0, 4).forEach((x) => console.log(' -', x));
})();
