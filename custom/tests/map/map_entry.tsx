// The map view in a real browser (see run.mjs): a small Verdale with the harbour, the inn and route 3. ?page=big: 300 things
// on 200 x 200 tiles
import React from 'react';
import '../render/i18n_stub';
import '@xyflow/react/dist/style.css';
import { createRoot } from 'react-dom/client';
import { MemoryRouter, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { ThemeProvider } from 'styled-components';
import theme from '../../../src/AppTheme';
import GlobalStyle from '../../../src/AppGlobalStyle';
import { getTestState, setTestState, TestProvider, useGlobalState } from '@src/GlobalStateProvider';
import { SavingConfigMap, SavingMap, SavingTextMap } from '../../../src/utils/SavingUtils';

/* eslint-disable @typescript-eslint/no-explicit-any, @typescript-eslint/no-require-imports */
require('../../../src/views/components/buttons'); // first, as in the app
const { RouterPageStyle } = require('../../../src/views/components/pages');
const { MapViewPage } = require('../../../src/views/pages/world/MapView.page');
const { CharactersPage } = require('../../../src/views/pages/database/Characters.page');
const { CheckpointsPage } = require('../../../src/views/pages/world/Checkpoints.page');
const { PlayButton } = require('../../../src/views/components/buttons/PlayButton');
const { QUEST_VALIDATOR } = require('../../../src/models/entities/quest');
const { ENCOUNTER_VALIDATOR } = require('../../../src/models/entities/groupEncounter');
const { ScenesPage } = require('../../../src/views/pages/world/Scenes.page');
const { MemoryPage } = require('../../../src/views/pages/world/Memory.page');
const { WorldNavigation } = require('../../../src/views/components/world/WorldNavigation');
const { ShopsPage } = require('../../../src/views/pages/database/Shops.page');
const { CHARACTER_VALIDATOR } = require('../../../src/models/entities/character');
const { CHARACTER_TYPE_VALIDATOR } = require('../../../src/models/entities/characterType');
const { EVENT_VALIDATOR } = require('../../../src/models/entities/event/event');
const { EVENT_PLACEMENTS_VALIDATOR } = require('../../../src/models/entities/eventPlacements');
const { STATE_GROUP_VALIDATOR } = require('../../../src/models/entities/worldState');
const { createEvent } = require('../../../src/utils/entityCreation');
const { DEFAULT_EVENT_TREE } = require('../../../src/models/entities/event/event-tree');

/** walls: the top two rows */
const tiles = (width: number, height: number) => ({
  width, height, tilesets: [], tileByTileId: [[{ globalId: 1, transformId: 0 }, { passage: 0 }], [{ globalId: 2, transformId: 0 }, { passage: 15 }]],
  layerData: Array.from({ length: width * height }, (_, i) => (i < width * 2 ? [1] : [0])),
});
const map = (id: number, symbol: string, picture: string, width: number, height: number) => ({ klass: 'Map', id, dbSymbol: symbol, stepsAverage: 30, bgm: {}, bgs: {}, tiledFilename: picture, mtime: 1, sha1: '', tileMetadata: tiles(width, height) });
const big = new URLSearchParams(location.search).get('page') === 'big';
const names: string[][] = [['en', 'fr'], ...Array.from({ length: 15 }, () => ['', ''])];
names[13] = ['Verdale Harbour', 'Port de Verdale'];
names[14] = ['Anchor Inn', ''];
names[15] = ['Route 3', ''];
const oldEvent = { ...createEvent({}), id: 1, dbSymbol: 'villager_npc', csvFileId: 500000, characterType: 'old_villager' };
const crate = { ...createEvent({}), id: 2, dbSymbol: 'crate', csvFileId: 500001, commands: { command_0: { type: 'start', trigger: 'key_press', priority: 1, state: 'any', signal: '', subject: '', detail: '', connections: {}, studioData: { x: 0, y: 0, comments: [] } } } };
setTestState({
  projectPath: '/project',
  projectConfig: { language_config: { defaultLanguage: 'en' }, settings_config: { pokemonMaxLevel: 100 }, display_config: { tilemapSettings: { characterTileZoom: 0.5, characterSpriteZoom: 0.5 } } },
  projectStudio: { languagesTranslation: [{ code: 'en', name: 'English' }, { code: 'fr', name: 'Français' }] },
  projectData: {
    maps: big ? { map012: map(12, 'map012', 'big', 200, 200) } : { map012: map(12, 'map012', 'harbour', 40, 30), map013: map(13, 'map013', 'inn', 15, 12), map014: map(14, 'map014', '', 40, 20) },
    mapLinks: { map_link_1: { klass: 'MapLink', id: 1, dbSymbol: 'map_link_1', mapId: 12, northMaps: [{ mapId: 14, offset: 5 }], eastMaps: [], southMaps: [], westMaps: [] } },
    characters: {
      tomas: CHARACTER_VALIDATOR.parse({ klass: 'Character', id: 1, dbSymbol: 'tomas', csvFileId: 700000, sprite: 'npc_a', lines: [{ key: 1, kind: 'talk', text: 2 }], nextLineKey: 2, nextTextId: 3 }),
    },
    characterTypes: {
      old_villager: CHARACTER_TYPE_VALIDATOR.parse({ klass: 'CharacterType', id: 1, dbSymbol: 'old_villager', csvFileId: 720000, sprites: ['npc_b', 'npc_c'], lines: [{ key: 1, kind: 'talk', text: 2 }, { key: 2, kind: 'talk', text: 3 }], nextLineKey: 3, nextTextId: 4 }),
    },
    events: { villager_npc: EVENT_VALIDATOR.parse(oldEvent), crate: EVENT_VALIDATOR.parse(crate) },
    eventPlacements: big
      ? { map012: EVENT_PLACEMENTS_VALIDATOR.parse({ klass: 'EventPlacements', id: 12, dbSymbol: 'map012', mapId: 12, nextUid: 301, placements: Array.from({ length: 300 }, (_, i) => ({ uid: i + 1, who: '@old_villager', x: (i * 37) % 200, y: 2 + ((i * 91) % 198) })) }) }
      : { map012: EVENT_PLACEMENTS_VALIDATOR.parse({ klass: 'EventPlacements', id: 12, dbSymbol: 'map012', mapId: 12, nextUid: 3, placements: [{ uid: 1, event: 'villager_npc', x: 30, y: 20, direction: 4 }, { uid: 2, event: 'crate', x: 32, y: 20 }] }) },
    worldStates: { verdale: STATE_GROUP_VALIDATOR.parse({ klass: 'StateGroup', id: 1, dbSymbol: 'verdale', path: '', description: '', entries: [{ uid: 1, key: 'bridge_repaired', type: 'flag', scope: 'global', switchId: 101, default: false }] }) },
    conversations: {}, quests: {}, shops: {}, pokemon: {},
    items: { potion: { id: 1, dbSymbol: 'potion', price: 200 }, super_potion: { id: 2, dbSymbol: 'super_potion', price: 700 }, poke_ball: { id: 3, dbSymbol: 'poke_ball', price: 200 }, old_map: { id: 4, dbSymbol: 'old_map', price: 0 } },
    trainers: { trainer_1: { id: 1, dbSymbol: 'trainer_1', classSymbol: 'youngster', party: [{}], resources: { character: 'npc_c' } }, trainer_2: { id: 2, dbSymbol: 'trainer_2', classSymbol: 'youngster', party: [], resources: { character: '' } } },
    trainerClasses: { youngster: { id: 1, dbSymbol: 'youngster' } }, types: {}, natures: {}, zones: {},
  },
  projectText: {
    100012: [['en', 'fr'], ['-', '-'], ['Potion', ''], ['Super Potion', ''], ['Poké Ball', ''], ['Old Map', '']], 100062: [['en', 'fr'], ['-', '-'], ['Joey', ''], ['Ben', '']], 100078: [['en', 'fr'], ['-', '-'], ['Youngster', '']],
    200002: names, 200005: [['en', 'fr'], ['', ''], ['Villager', ''], ['Crate', '']], 500000: [['en', 'fr']], 500001: [['en', 'fr']],
    700000: [['en', 'fr'], ['Tomas', 'Tomas'], ['', ''], ["Fish aren't biting today.", 'Ça ne mord pas.']],
    720000: [['en', 'fr'], ['Old villager', 'Villageois'], ['', ''], ['Nice weather.', 'Beau temps.'], ['My knees hurt.', '']],
  },
  textVersion: 0, savingData: new SavingMap(), savingText: new SavingTextMap(), savingConfig: new SavingConfigMap(), savingProjectStudio: false, savingTextInfos: false, savingMapInfo: false, savingWorldStateIds: false, eventTree: DEFAULT_EVENT_TREE, savingEventTree: false, mapsModified: [],
  selectedDataIdentifier: { map: 'map012', event: '__undef__', character: 'tomas', conversation: '__undef__', quest: '__undef__', shop: '__undef__', trainer: '__undef__' },
  worldStateIds: { nextUid: 2, nextSwitch: 102, nextVariable: 101 },
});
Object.assign(window, { getTestState, setTestState });

// ?page=play: a night place, a quest, trust kept for each character (Play from here and checkpoints, H4.1)
if (new URLSearchParams(location.search).get('page') === 'play') {
  const s = getTestState();
  const goal = (key: string) => ({ objectiveMethodName: 'objective_verdia', objectiveMethodArgs: [key], textFormatMethodName: 'text_verdia', hiddenByDefault: false, verdia: { key, stage: key, text: null, optional: false, group: null, track: { kind: 'manual' }, effects: [] } });
  const stage = (key: string, next: object) => ({ key, name: null, journal: null, effects: [], failWhen: null, timeLimit: null, failTo: null, next: [{ when: null, ...next }], position: null });
  const quest = QUEST_VALIDATOR.parse({
    klass: 'Quest', id: 0, dbSymbol: 'old_rod', isPrimary: false, resolution: 'default', earnings: [], objectives: [goal('ask'), goal('find')],
    verdia: { category: 'side', textFile: 800000, nextTextId: 2, stages: [stage('ask', { to: 'find' }), stage('find', { end: 'returned' })], endings: [{ key: 'returned', journal: null, rewards: [] }], outcomes: { start: [], finish: [], fail: [] } },
  });
  const night = { kind: 'period', periods: ['night'] };
  const trusted = { kind: 'state', uid: 2, op: 'ge', value: 60 };
  const member = (specie: string, level: number) => ENCOUNTER_VALIDATOR.parse({ specie, form: 0, shinySetup: { kind: 'automatic', rate: -1 }, levelSetup: { kind: 'fixed', level }, randomEncounterChance: 1, expandPokemonSetup: [{ type: 'nature', value: 'adamant' }] });
  const { projectData: d } = s;
  setTestState({
    ...s,
    worldStateIds: { nextUid: 4, nextSwitch: 202, nextVariable: 102 },
    projectData: {
      ...d,
      quests: { old_rod: quest },
      pokemon: { pikachu: { id: 25, dbSymbol: 'pikachu', forms: [] }, eevee: { id: 133, dbSymbol: 'eevee', forms: [] } },
      moves: { tackle: { id: 33, dbSymbol: 'tackle' }, growl: { id: 45, dbSymbol: 'growl' } },
      trainers: { ...d.trainers, trainer_1: { ...d.trainers.trainer_1, party: [member('eevee', 21)] } },
      characters: {
        tomas: CHARACTER_VALIDATOR.parse({ ...d.characters.tomas, places: [{ key: 'p1', map: 12, x: 6, y: 10, when: night }, { key: 'p2', map: 12, x: 20, y: 10 }], nextPlace: 3 }),
        lyra: CHARACTER_VALIDATOR.parse({ klass: 'Character', id: 2, dbSymbol: 'lyra', csvFileId: 700001, sprite: 'npc_c', lines: [{ key: 1, kind: 'talk', text: 2, when: { kind: 'happened', signal: 'character.talked', subject: 'lyra', op: 'never' } }], nextLineKey: 2, nextTextId: 3, places: [{ key: 'p1', map: 12, x: 10, y: 6, when: trusted }], nextPlace: 2 }),
      },
      eventPlacements: { map012: EVENT_PLACEMENTS_VALIDATOR.parse({ klass: 'EventPlacements', id: 12, dbSymbol: 'map012', mapId: 12, csvFileId: 740012, nextUid: 4, placements: [
        { uid: 1, who: '@old_villager', x: 14, y: 8, direction: 4, here: { kind: 'quest', quest: 'old_rod', is: 'at_stage', stage: 'find' } },
        { uid: 2, who: '@old_villager', x: 15, y: 12, direction: 2, here: { not: { kind: 'state', uid: 1, op: 'is', value: true } } },
        { uid: 3, who: '@old_villager', x: 17, y: 12, direction: 8, here: { kind: 'state', uid: 3, op: 'eq', value: 'two' } },
      ] }) },
      worldStates: { verdale: STATE_GROUP_VALIDATOR.parse({ klass: 'StateGroup', id: 1, dbSymbol: 'verdale', path: '', description: '', entries: [
        { uid: 1, key: 'bridge_repaired', type: 'flag', scope: 'global', switchId: 201, default: false },
        { uid: 2, key: 'trust', type: 'number', scope: 'character', default: 50, min: 0, max: 100 },
        { uid: 3, key: 'chapter', type: 'choice', scope: 'global', variableId: 101, default: 0, choices: ['one', 'two'] },
      ] }) },
    },
    projectText: { ...s.projectText, 700001: [['en', 'fr'], ['Lyra', ''], ['', ''], ['Hello!', '']], 100000: [['en', 'fr'], ...Array.from({ length: 134 }, (_, i) => [i === 25 ? 'Pikachu' : i === 133 ? 'Eevee' : '-', ''])] },
  });
}

/** Room for the list of maps, which goes away on the stage */
const ListOfMaps = () => ((useLocation().state as { stage?: unknown } | null)?.stage ? null : <div style={{ width: 320, flex: 'none' }} />);
const Pages = () => {
  const [state] = useGlobalState();
  const { pathname } = useLocation();
  Object.assign(window, { go: useNavigate(), path: () => pathname });
  return (
    <Routes>
      {/* as in World.Router.page: the list of maps on the left */}
      <Route path="/world/view" element={<RouterPageStyle><ListOfMaps /><MapViewPage listShown onToggleList={() => {}} /></RouterPageStyle>} />
      <Route path="/world/checkpoints" element={<RouterPageStyle><CheckpointsPage /></RouterPageStyle>} />
      <Route path="/world/characters" element={<RouterPageStyle><CharactersPage /></RouterPageStyle>} />
      <Route path="/world/scenes" element={<RouterPageStyle><WorldNavigation /><ScenesPage /></RouterPageStyle>} />
      <Route path="/world/memory" element={<RouterPageStyle><WorldNavigation /><MemoryPage /></RouterPageStyle>} />
      <Route path="/database/shops" element={<ShopsPage />} />
      <Route path="*" element={<div data-page>event {state.selectedDataIdentifier.event}</div>} />
    </Routes>
  );
};
createRoot(document.getElementById('root')!).render(
  <ThemeProvider theme={theme}>
    <GlobalStyle />
    <TestProvider>
    <MemoryRouter initialEntries={['/world/view']}>
      <nav>
        <div style={{ position: 'fixed', left: 0, bottom: 200, zIndex: 50 }}>
          <PlayButton />
        </div>
      </nav>
      <Pages />
    </MemoryRouter>
    </TestProvider>
  </ThemeProvider>,
);
