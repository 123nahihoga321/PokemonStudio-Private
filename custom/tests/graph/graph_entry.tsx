// The three graphs of Studio in a real browser (see run.mjs): ?page=event | stages | quests
import React from 'react';
import '../render/i18n_stub';
import '@xyflow/react/dist/style.css';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { ThemeProvider } from 'styled-components';
import theme from '../../../src/AppTheme';
import GlobalStyle from '../../../src/AppGlobalStyle';
import { getTestState, setTestState, useGlobalState } from '../render/world_stub';
import { SavingMap, SavingTextMap } from '../../../src/utils/SavingUtils';

/* eslint-disable @typescript-eslint/no-explicit-any, @typescript-eslint/no-require-imports */
require('../../../src/views/components/buttons'); // first, as in the app
const { EventEditor } = require('../../../src/views/components/world/event/EventEditor');
const { QuestPage } = require('../../../src/views/pages/database/Quest.page');
const { QuestOverview } = require('../../../src/views/components/database/quest/QuestOverview');
const { createEvent, createQuest } = require('../../../src/utils/entityCreation');
const { newQuestDesign, newStage } = require('../../../src/utils/quests/questDesign');
const { EVENT_VALIDATOR } = require('../../../src/models/entities/event/event');
const { CHARACTER_VALIDATOR } = require('../../../src/models/entities/character');
const { QUEST_VALIDATOR } = require('../../../src/models/entities/quest');

const at = (x: number, y: number) => ({ x, y, comments: [] });
const wire = (from: string, target: string, sourceHandle = 'Sright_default') => ({ [`${from}${sourceHandle}-${target}Tleft_default`]: { sourceHandle, target, targetHandle: 'Tleft_default' } });
const signal = (name: string, y: number, connections = {}) => ({ type: 'emit_signal', signal: `custom.${name}`, subject: '', connections, studioData: at(480, y) });
const event = {
  ...createEvent({}), dbSymbol: 'sign', csvFileId: 600001,
  commands: {
    command_0: { type: 'start', trigger: 'key_press', priority: 1, state: 'any', signal: '', subject: '', detail: '', connections: wire('command_0', 'command_1'), studioData: at(0, 0) },
    command_1: signal('one', 0, wire('command_1', 'command_3')),
    command_2: signal('two', 256),
    command_3: { type: 'show_message', ...{ message: 0, narrator: 1 }, connections: {}, studioData: at(960, 0) },
    command_5: { type: 'effects', effects: [{ kind: 'quest', quest: 'old', action: 'objective', index: 0 }], connections: {}, studioData: at(960, 512) },
    command_4: { type: 'condition', condition: { all: [] }, connections: { ...wire('command_4', 'command_1', 'Sright_1'), ...wire('command_4', 'command_2', 'Sright_0') }, studioData: at(0, 512) },
  },
};
const quest = (id: number, symbol: string, extra = {}) => ({ ...createQuest({}, false, 'default'), id, dbSymbol: symbol, verdia: newQuestDesign(id, false), ...extra });
const design = {
  ...newQuestDesign(1, false),
  stages: [
    { ...newStage('gather', [{ when: { all: [{ kind: 'item', item: 'plank', count: 5 }] }, to: 'deliver' }, { when: null, end: 'finished' }]), timeLimit: { days: 2 }, failTo: { to: 'deliver' } },
    newStage('deliver', [{ when: null, end: 'finished' }]),
    newStage('extra'),
  ],
  endings: [{ key: 'finished', journal: null, rewards: [] }, { key: 'kind', journal: null, rewards: [] }],
};
const older = { ...createQuest({}, false, 'default'), id: 5, dbSymbol: 'old', verdia: undefined, objectives: [{ objectiveMethodName: 'objective_speak_to', objectiveMethodArgs: [0, 'Marek'], textFormatMethodName: 'text_speak_to', hiddenByDefault: false }] };
const names = ['en', 'none', 'Bridge', 'Second', 'Third', 'Fourth', 'Older'].map((t) => [t]);
setTestState({
  projectPath: '/project',
  projectConfig: { language_config: { defaultLanguage: 'en' }, settings_config: { pokemonMaxLevel: 100 } },
  projectStudio: { languagesTranslation: [{ code: 'en', name: 'English' }] },
  projectData: {
    events: { sign: event },
    quests: { bridge: quest(1, 'bridge', { verdia: design }), second: quest(2, 'second', { requires: ['bridge'] }), third: quest(3, 'third'), fourth: quest(4, 'fourth', { requires: ['third'] }), old: older },
    characters: { lyra: CHARACTER_VALIDATOR.parse({ klass: 'Character', id: 1, dbSymbol: 'lyra', csvFileId: 700000 }) }, characterTypes: {}, conversations: {}, eventPlacements: {}, worldStates: {}, maps: {}, items: { plank: { klass: 'Item', id: 1, dbSymbol: 'plank' } }, pokemon: {}, trainers: {}, types: {}, natures: {},
  },
  projectText: { 600001: [['en'], ['Hello there'], ['Sign']], 100045: names, 100046: names },
  textVersion: 0,
  savingData: new SavingMap(), savingText: new SavingTextMap(),
  selectedDataIdentifier: { quest: 'bridge', event: 'sign' },
  worldStateIds: { nextUid: 2, nextSwitch: 201, nextVariable: 102 },
});
Object.assign(window, {
  state: getTestState,
  openQuest: (quest: string) => setTestState({ ...getTestState(), selectedDataIdentifier: { ...getTestState().selectedDataIdentifier, quest } }),
  saved: () => [...getTestState().savingData.map.keys(), ...getTestState().savingText.map.keys()].join(' '),
  loads: () => EVENT_VALIDATOR.safeParse(getTestState().projectData.events.sign).success && Object.values(getTestState().projectData.quests).every((q) => QUEST_VALIDATOR.safeParse(q).success),
});

const LiveEvent = () => <EventEditor event={useGlobalState()[0].projectData.events.sign} />;
const page = new URLSearchParams(location.search).get('page');
createRoot(document.getElementById('root')!).render(
  <ThemeProvider theme={theme as any}>
    <GlobalStyle />
    <div style={{ display: 'flex', width: '100vw', height: '100vh' }}>
      <MemoryRouter>{page === 'event' ? <LiveEvent /> : page === 'stages' ? <QuestPage /> : <QuestOverview />}</MemoryRouter>
    </div>
  </ThemeProvider>,
);
