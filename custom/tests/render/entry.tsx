import React from 'react';
import { JSDOM } from 'jsdom';
const dom = new JSDOM('<div id="root"></div>', { pretendToBeVisual: true });
(global as any).window = dom.window; (global as any).document = dom.window.document;
(global as any).HTMLElement = dom.window.HTMLElement; (global as any).ResizeObserver = class { observe() {} disconnect() {} };
(global as any).IS_REACT_ACT_ENVIRONMENT = true;
const say = (text: string) => ({ t: 'say', speaker: '', text });
const doc = { version: 1, values: { met: 901 }, events: {
  a: [say('hi'), { t: 'choice', speaker: '', prompt: 'Q', options: [{ label: 'Y', steps: [] }, { label: 'N', steps: [] }] },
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
(async () => {
  const root = createRoot(document.getElementById('root')!);
  const show = (label: string) => console.log(label, 'html length', document.getElementById('root')!.innerHTML.length);
  try {
    await act(async () => { root.render(<ThemeProvider theme={theme}><StoryEventsPage /></ThemeProvider>); });
    show('initial');
    for (const tab of ['NPC placement', 'Quest outcomes', 'World state', 'Playtest', 'Events']) {
      const b = [...document.querySelectorAll('button')].find((x) => x.textContent === tab);
      if (!b) { console.log('NO TAB BUTTON', tab); continue; }
      await act(async () => { (b as HTMLElement).click(); });
      show(tab);
    }
    for (const name of ['a', 'legacy', 'old']) {
      const ev = [...document.querySelectorAll('div')].find((x) => x.textContent === name && (x as HTMLElement).style.cursor === 'pointer');
      if (ev) { await act(async () => { (ev as HTMLElement).click(); }); show('event ' + name); } else console.log('NO EVENT ROW', name);
    }
    console.log('status:', ([...document.querySelectorAll('div,span')].map((x) => x.textContent).find((t) => t && t.startsWith('Updated older')) ?? '').slice(0, 160));
  } catch (e: any) { console.log('THROWN:', e.message); }
  console.log('console.error entries:', errors.length); errors.slice(0, 4).forEach((x) => console.log(' -', x));
})();
