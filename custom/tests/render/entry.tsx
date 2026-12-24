import React from 'react';
import { JSDOM } from 'jsdom';
const dom = new JSDOM('<div id="root"></div>', { pretendToBeVisual: true });
(global as any).window = dom.window; (global as any).document = dom.window.document;
(global as any).HTMLElement = dom.window.HTMLElement; (global as any).ResizeObserver = class { observe() {} disconnect() {} };
(global as any).IS_REACT_ACT_ENVIRONMENT = true;
const say = (text: string) => ({ t: 'say', speaker: '', text });
const doc = { version: 1, values: { met: 901 }, events: {
  a: [say('hi'), { t: 'dialogue', text: 'Marek: Late again.\n\nYou should go.\n\nNarrator: The bell rings.' },
    { t: 'quest', action: 'objective', id: 'q1', n: '1' }, { t: 'if', kind: 'quest_active', name: 'q1', then: [], else: [] }, { t: 'if', kind: 'objective', name: 'q1', n: '0', then: [], else: [] }, { t: 'choice', speaker: '', prompt: 'Q', options: [{ label: 'Y', steps: [] }, { label: 'N', steps: [] }] },
    { t: 'if', kind: 'flag', name: 'met', invert: 'no', then: [say('x')], else: [] },
    { t: 'stages', stages: [{ cond: { t: 'if', kind: 'flag', name: 'met' }, steps: [say('two')] }, { cond: { kind: 'always' }, steps: [say('one')] }] },
    { t: 'relate', who: 'doran', attr: 'trust', n: '1' }, { t: 'once', uid: 'ab', steps: [] }],
  legacy: [say('a'), { t: 'stagecontrol', action: 'stay' }, { t: 'mystery', x: 1 }, { t: 'stages', stages: [{ steps: [say('s1')] }, { steps: [say('s2')] }] }],
  old: [{ t: 'stages', stages: [{ steps: [say('legacy stage without condition')] }] }] },
  quests: { q1: { finish: [{ t: 'relate', who: 'doran', attr: 'trust', n: '1' }, { t: 'mystery' }], start: [] } },
  npcs: { '19': [{ id: 5001, name: 'M', x: 1, y: 1, graphic: '', dir: 'down', trigger: 'talk', event: 'a', schedule: [{ time: '', flag: 'met', quest: '', x: '', y: '', dir: '' }] }] } };
(window as any).api = {
  storyEvents: (p: any, ok: any) => ok({ content: p.file === 'debug' ? '' : JSON.stringify(doc), scriptPath: 'x' }),
  storySprites: (_p: any, ok: any) => ok({}),
  storyMapInfo: (_p: any, ok: any) => ok({ png: '', width: 30, height: 20, tile: 16, graphics: [] }),
};
const errors: string[] = [];
const origError = console.error; console.error = (...a: any[]) => { errors.push(String(a[0]).slice(0, 300) + ' ' + String(a[1] ?? '').slice(0, 300)); };
window.addEventListener('error', (e: any) => errors.push('window error: ' + e.message));
// eslint-disable-next-line
const { createRoot } = require('react-dom/client'); const { act } = require('react-dom/test-utils');
const { ThemeProvider } = require('styled-components'); const theme = require('../../../src/AppTheme').default;
const { StoryEventsPage } = require('../../../src/views/pages/database/StoryEvents.page');
const { MemoryRouter } = require('react-router-dom');
(async () => {
  const root = createRoot(document.getElementById('root')!);
  const show = (label: string) => console.log(label, 'html length', document.getElementById('root')!.innerHTML.length);
  try {
    await act(async () => { root.render(<MemoryRouter><ThemeProvider theme={theme}><StoryEventsPage /></ThemeProvider></MemoryRouter>); });
    show('initial');
    for (const tab of ['NPC placement', 'Quests', 'World state', 'Playtest', 'Events']) {
      const b = [...document.querySelectorAll('button')].find((x) => x.textContent === tab);
      if (!b) { console.log('NO TAB BUTTON', tab); continue; }
      await act(async () => { (b as HTMLElement).click(); });
      show(tab);
    }
    for (const name of ['a', 'legacy', 'old']) {
      const ev = [...document.querySelectorAll('div')].find((x) => x.textContent === name && (x as HTMLElement).style.cursor === 'pointer');
      if (ev) { await act(async () => { (ev as HTMLElement).click(); }); show('event ' + name); } else console.log('NO EVENT ROW', name);
    }
    const text = () => document.getElementById('root')!.textContent ?? '';
    const button = (label: string) => [...document.querySelectorAll('button')].find((x) => (x.textContent ?? '').trim().startsWith(label)) as HTMLElement | undefined;
    const expect = (label: string, ok: boolean) => console.log(ok ? 'PASS' : 'FAIL', label);
    const open = async (name: string) => { const r = [...document.querySelectorAll('div')].find((x) => x.textContent === name && (x as HTMLElement).style.cursor === 'pointer'); if (r) await act(async () => { (r as HTMLElement).click(); }); };
    await open('a');
    expect('conversation step shows its box count', text().includes('3 message boxes'));
    expect('old quest condition converted to the new kind', [...document.querySelectorAll('select')].some((x) => (x as HTMLSelectElement).value === 'active'));
    expect('objective picker lists the quest objectives', text().includes('2. Obtain potion ×2'));
    await act(async () => { button('⇱ Own event')!.click(); });
    expect('step moved into a new event', text().includes('a_say'));
    await act(async () => { button('Open ↗')!.click(); });
    expect('open jumps to the called event, with a way back', !!button('← Back to a'));
    await act(async () => { button('← Back to a')!.click(); });
    await act(async () => { button('Fold all')!.click(); });
    expect('fold all folds the steps', text().includes('steps inside') || !text().includes('message boxes'));
    await act(async () => { button('Quests')!.click(); });
    expect('quests tab lists objectives', text().includes('Talk to Marek') && text().includes('also tracked by the game'));
    expect('quests tab flags an objective nothing completes', text().includes('Nothing completes objective 3'));
    expect('quests tab flags rewards never given', text().includes('no event gives them'));
    expect('quests tab sees who completes objective 2', text().includes('completed by'));
  } catch (e: any) { console.log('THROWN:', e.message); }
  console.log('console.error entries:', errors.length); errors.slice(0, 4).forEach((x) => console.log(' -', x));
})();
