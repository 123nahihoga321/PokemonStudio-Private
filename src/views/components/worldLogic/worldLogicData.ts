import { useMemo } from 'react';
import { useGlobalState, type ProjectData, type ProjectText } from '@src/GlobalStateProvider';
import { walkConversationBlocks, type StudioConversationBlock } from '@modelEntities/conversation';
import { speakerCollection, speakerKey, speakerSymbol, type StudioNamedSpeaker, type StudioSpeaker } from '@modelEntities/characterType';
import { asPlacedPerson, isPlacedKey, splitPlacedKey, zoneSubject } from '@modelEntities/eventPlacements';
import { CREATURE_NAME_TEXT_ID } from '@modelEntities/creature';
import { ITEM_NAME_TEXT_ID } from '@modelEntities/item';
import { MAP_NAME_TEXT_ID } from '@modelEntities/map';
import { MOVE_NAME_TEXT_ID } from '@modelEntities/move';
import { TRAINER_NAME_TEXT_ID } from '@modelEntities/trainer';
import { TYPE_NAME_TEXT_ID } from '@modelEntities/type';
import { ZONE_NAME_TEXT_ID } from '@modelEntities/zone';
import { hoursOf, type DayHours } from '@modelEntities/clock';
import type { StudioLineOwner } from '@modelEntities/line';
import { QUEST_NAME_TEXT_ID } from '@modelEntities/quest';
import { MEMORY_CSV_FILE_ID, sortedBands, type StudioWorldStateEntry } from '@modelEntities/worldState';
import { leavesWhen } from '@modelEntities/job';
import { ALWAYS } from '@modelEntities/worldLogic';
import { companionsOf } from '@utils/memory/companions';
import type { EntryLookup, KnownPlace } from '@utils/memory/situations';
import { buildWorldStateRows, type WorldStateRow } from '@utils/worldState/worldStateUtils';

/** What can be picked inside a quest: objectives in order (key: undefined for a quest older than milestone 4) */
export type QuestPickInfo = { objectives: { key?: string; label: string; counter: boolean }[]; stages: string[]; endings: string[] };

/** What questions about a Pokémon need to know of a species (P1.2) */
export type CreatureInfo = { forms: { form: number; types: string[]; friendship: number; evolutions: string[]; moves: { move: string; level: number }[] }[] };
export type NamedOption = { id: string; label: string };

/** What memory questions can name (Habitat H1) */
export type MemoryNames = {
  /** everyone who has lines: characters, then background types ("@sailor") */
  speakers: { key: string; name: string }[];
  /** name shown in the game, else the symbol */
  speakerName: (key: string) => string;
  /** a quest's name in the default language, else its symbol */
  questName: (symbol: string) => string;
  /** "Old Rod › Find the rod", "Old Rod › ending returned" */
  ownerName: (owner: StudioLineOwner) => string;
  maps: { id: number; label: string }[];
  /** a map's name in the default language, else its symbol */
  mapName: (id: number) => string;
  /** spots and areas of every map: id "map012.a1", label "pier (Verdale Harbour)" */
  places: { id: string; label: string }[];
  trainers: string[];
  /** names in the default language, else the symbol; lists for pickers, by name (H2.2) */
  itemName: (symbol: string) => string;
  trainerName: (symbol: string) => string;
  itemOptions: { id: string; label: string }[];
  trainerOptions: { id: string; label: string }[];
  shops: { id: string; label: string }[];
  conversations: string[];
  /** conversations, and scenes written in a line, that offer choices; read when asked for */
  choiceScenes: () => { id: string; label: string }[];
  /** lines of a speaker, read when asked for */
  lines: (speaker: string) => { key: number; text: string }[];
  /** bands of a meter by their beginning, with their names (H4.2) */
  bands: (entry: StudioWorldStateEntry) => { key: string; from: number; name: string }[];
  /** by name, for questions about a Pokémon (P1.2) */
  creatureOptions?: NamedOption[];
  moveOptions?: NamedOption[];
  typeOptions?: NamedOption[];
  zoneOptions?: NamedOption[];
  /** where a character can be, for the question "… is at …" (H3.3) */
  placesOf?: EntryLookup['placesOf'];
  /** options of a conversation, or of the scene written in a line ("tomas.4") */
  options: (subject: string) => { id: string; text: string }[];
};

/** What the condition and effect editors offer in their lists */
export type WorldLogicData = MemoryNames & {
  /** what can be asked about and set, by name; without situations, facts, moments and names of Pokémon */
  rows: WorldStateRow[];
  /** situations by name */
  situations: WorldStateRow[];
  /** what the player can know, by name (H4.3) */
  facts: WorldStateRow[];
  /** what Pokémon can remember, by name (P1.1) */
  moments: WorldStateRow[];
  /** names in the story, each for one Pokémon (P1.3) */
  named: WorldStateRow[];
  row: (uid: number) => WorldStateRow | undefined;
  quests: string[];
  questInfo: Record<string, QuestPickInfo>;
  items: string[];
  creatures: string[];
  creature?: (symbol: string) => CreatureInfo | undefined;
  /** kinds of moments the game does not note in this project (World › Memory › Pokémon) */
  notNoted?: string[];
  /** when morning, day, evening and night begin (the clock window) */
  hours?: DayHours;
};

type LogicSource = Pick<ProjectData, 'worldStates' | 'quests' | 'items' | 'pokemon'>;
type NameSource = Partial<Pick<ProjectData, 'characters' | 'characterTypes' | 'conversations' | 'maps' | 'trainers' | 'quests' | 'eventPlacements' | 'items' | 'shops' | 'events' | 'worldStates' | 'pokemon' | 'moves' | 'types' | 'zones'>>;

const symbols = (entities: object | undefined) => Object.keys(entities ?? {}).filter((symbol) => symbol !== '__undef__').sort();

const buildMemoryLists = (worldStates: LogicSource['worldStates'] | undefined) => {
  const all = buildWorldStateRows(worldStates ?? {});
  const byUid = new Map(all.map((row) => [row.entry.uid, row]));
  const of = (type: string) => all.filter((row) => row.entry.type === type);
  return { rows: all.filter((row) => !['situation', 'fact', 'moment', 'named'].includes(row.entry.type)), situations: of('situation'), facts: of('fact'), moments: of('moment'), named: of('named'), row: (uid: number) => byUid.get(uid) };
};

const creatureInfo = (pokemon: LogicSource['pokemon'] | undefined) => {
  const known = new Map<string, CreatureInfo>();
  return (symbol: string) => {
    const forms = pokemon?.[symbol]?.forms;
    if (!forms) return undefined;
    if (!known.has(symbol))
      known.set(symbol, {
        forms: forms.map((form) => ({
          form: form.form,
          types: [form.type1, form.type2].filter((type) => type && type !== '__undef__'),
          friendship: form.baseLoyalty,
          evolutions: (form.evolutions ?? []).flatMap(({ dbSymbol }) => (dbSymbol && dbSymbol !== '__undef__' ? [dbSymbol as string] : [])),
          moves: (form.moveSet ?? []).flatMap((move) => (move.klass === 'LevelLearnableMove' ? [{ move: move.move as string, level: move.level }] : [])),
        })),
      });
    return known.get(symbol);
  };
};

export const buildLists = (projectData: LogicSource) => ({
  ...buildMemoryLists(projectData.worldStates),
  quests: Object.keys(projectData.quests ?? {}).sort(),
  questInfo: Object.fromEntries(
    Object.entries(projectData.quests ?? {}).map(([symbol, quest]) => [
      symbol,
      {
        objectives: (quest.objectives ?? []).map((objective, i) => ({
          key: objective.verdia?.key,
          label: objective.verdia?.key ?? `objective ${i + 1}`,
          counter: objective.verdia?.track?.kind === 'count',
        })),
        stages: quest.verdia?.stages.map((stage) => stage.key) ?? [],
        endings: quest.verdia?.endings.map((ending) => ending.key) ?? [],
      },
    ]),
  ),
  items: symbols(projectData.items),
  creatures: symbols(projectData.pokemon),
  creature: creatureInfo(projectData.pokemon),
});

/** Default-language text of a dialog file ('' when it does not exist) */
export const readText = (projectText: ProjectText | undefined, language: string, fileId: number, textId: number) => {
  const file = projectText?.[fileId];
  if (!file) return '';
  return file[textId + 1]?.[Math.max(0, file[0].indexOf(language))] ?? '';
};

const namedOptions = new WeakMap<object, { words: unknown; language: string; options: NamedOption[] }>();
export const buildMemoryNames = (source: NameSource, projectText: ProjectText | undefined, language: string): MemoryNames => {
  const text = (fileId: number, textId: number) => readText(projectText, language, fileId, textId);
  const mapName = (id: number) => text(MAP_NAME_TEXT_ID, id).trim() || Object.values(source.maps ?? {}).find((map) => map.id === id)?.dbSymbol || `map ${id}`;
  const find = (key: string): StudioSpeaker | undefined => {
    if (!isPlacedKey(key)) return source[speakerCollection(key)]?.[speakerSymbol(key)];
    const [map, uid] = splitPlacedKey(key);
    const file = source.eventPlacements?.[map];
    const placement = file?.placements.find((p) => p.uid === uid);
    return file && placement && asPlacedPerson(file, placement);
  };
  const speakerName = (key: string): string => {
    const speaker = find(key);
    if (speaker?.klass === 'PlacedPerson') return speaker.who ? speakerName(speaker.who) : 'Sign';
    return (speaker && text(speaker.csvFileId, 0).trim()) || key || '?';
  };
  const questName = (symbol: string) => {
    const quest = source.quests?.[symbol];
    return (quest && text(QUEST_NAME_TEXT_ID, quest.id).trim()) || symbol || '?';
  };
  const ownerName = (owner: StudioLineOwner) => {
    const design = source.quests?.[owner.quest]?.verdia;
    if ('ending' in owner) return `${questName(owner.quest)} › ending ${owner.ending}`;
    const name = design?.stages.find((stage) => stage.key === owner.stage)?.name;
    return `${questName(owner.quest)} › ${(design && typeof name === 'number' && text(design.textFile, name).trim()) || owner.stage}`;
  };
  const named = (speakers: StudioNamedSpeaker[]) =>
    speakers.map((speaker) => ({ key: speakerKey(speaker), name: text(speaker.csvFileId, 0).trim() || speaker.dbSymbol })).sort((a, b) => a.name.localeCompare(b.name));
  const optionsOf = (blocks: StudioConversationBlock[], fileId: number) => {
    const options: { id: string; text: string }[] = [];
    walkConversationBlocks(blocks, (block) => block.kind === 'choice' && block.options.forEach((option) => options.push({ id: String(option.text), text: text(fileId, option.text) })));
    return options;
  };
  const placed = () => Object.values(source.eventPlacements ?? {}).flatMap((file) => file.placements.filter((p) => p.lines.length).map((p) => asPlacedPerson(file, p)));
  /** a name is the text with the number of the entity, but for types: those have a `textId` of their own (fire: id 2, text 1) */
  const databaseNames = (all: Record<string, { id: number; textId?: number }> | undefined, file: number) => {
    const row = ({ id, textId }: { id: number; textId?: number }) => (file === TYPE_NAME_TEXT_ID ? textId ?? id : id);
    const name = (symbol: string) => (all?.[symbol] && text(file, row(all[symbol])).trim()) || symbol;
    const options = symbols(all).map((id) => ({ id, label: name(id) })).sort((a, b) => a.label.localeCompare(b.label));
    // two trainers called Joey are told apart by their symbol
    const twice = new Set(options.filter(({ label }, i) => options[i - 1]?.label === label || options[i + 1]?.label === label).map(({ label }) => label));
    return { name, options: options.map(({ id, label }) => ({ id, label: twice.has(label) && label !== id ? `${label} (${id})` : label })) };
  };
  /** long lists that rarely change: sorted again only when their names did */
  const optionsBy = (all: Record<string, { id: number }> | undefined, file: number): NamedOption[] => {
    if (!all) return [];
    const known = namedOptions.get(all);
    if (known?.words === projectText?.[file] && known?.language === language) return known.options;
    const { options } = databaseNames(all, file);
    namedOptions.set(all, { words: projectText?.[file], language, options });
    return options;
  };
  const items = databaseNames(source.items, ITEM_NAME_TEXT_ID);
  const trainers = databaseNames(source.trainers, TRAINER_NAME_TEXT_ID);
  let scenes: { id: string; label: string }[] | undefined;
  const known = new Map<string, ReturnType<NonNullable<EntryLookup['placesOf']>>>();
  const readPlaces = (symbol: string) => {
    const character = source.characters?.[symbol];
    if (!character) return undefined;
    const places = character.places.map((place): KnownPlace => {
      const file = Object.values(source.eventPlacements ?? {}).find(({ mapId }) => mapId === place.map);
      const { x, y } = file?.spots.find(({ key }) => key === place.spot) ?? place;
      const zones = [...(file?.spots.filter((spot) => spot.x === x && spot.y === y) ?? []), ...(file?.areas.filter(({ rects }) => rects.some((rect) => x >= rect.x && y >= rect.y && x < rect.x + rect.w && y < rect.y + rect.h)) ?? [])];
      const until = leavesWhen(character.behaviours, place.key);
      return { when: { all: [place.when ?? ALWAYS, ...(until ? [{ not: until }] : [])] }, map: place.map, zones: zones.map(({ key }) => zoneSubject(file?.dbSymbol ?? '', key)) };
    });
    return { places, along: companionsOf(source).has(symbol) };
  };
  return {
    placesOf: (symbol) => {
      if (!known.has(symbol)) known.set(symbol, readPlaces(symbol));
      return known.get(symbol);
    },
    bands: (entry) => sortedBands(entry).map(({ key, from, name }, i) => ({ key, from, name: (name !== null && text(MEMORY_CSV_FILE_ID, name).trim()) || `band ${i + 1}` })),
    choiceScenes: () => {
      if (scenes) return scenes;
      scenes = symbols(source.conversations).filter((symbol) => optionsOf(source.conversations?.[symbol].blocks ?? [], 0).length).map((id) => ({ id, label: id }));
      [...Object.values(source.characters ?? {}), ...Object.values(source.characterTypes ?? {}), ...placed()].forEach((speaker: StudioSpeaker) =>
        speaker.lines.forEach((line) => {
          if (!line.scene || !('blocks' in line.scene) || !optionsOf(line.scene.blocks, 0).length) return;
          const words = line.text === null ? '' : text(speaker.csvFileId, line.text).split('\n')[0].slice(0, 30);
          scenes?.push({ id: `${speakerKey(speaker)}.${line.key}`, label: `${speakerName(speakerKey(speaker))}: ${words || `line ${line.key}`}` });
        }),
      );
      return scenes;
    },
    speakers: [...named(Object.values(source.characters ?? {})), ...named(Object.values(source.characterTypes ?? {}))],
    speakerName,
    questName,
    ownerName,
    maps: Object.values(source.maps ?? {}).sort((a, b) => a.id - b.id).map((map) => ({ id: map.id, label: `${map.id} — ${map.dbSymbol}` })),
    mapName,
    places: Object.values(source.eventPlacements ?? {})
      .flatMap((file) => [...file.spots, ...file.areas].map(({ key, name }) => ({ id: zoneSubject(file.dbSymbol, key), label: `${name || key} (${mapName(file.mapId)})` })))
      .sort((a, b) => a.label.localeCompare(b.label)),
    trainers: symbols(source.trainers),
    itemName: items.name,
    trainerName: trainers.name,
    itemOptions: items.options,
    trainerOptions: trainers.options,
    creatureOptions: optionsBy(source.pokemon, CREATURE_NAME_TEXT_ID),
    moveOptions: optionsBy(source.moves, MOVE_NAME_TEXT_ID),
    typeOptions: optionsBy(source.types, TYPE_NAME_TEXT_ID),
    zoneOptions: optionsBy(source.zones, ZONE_NAME_TEXT_ID),
    shops: Object.values(source.shops ?? {}).map((shop) => ({ id: shop.dbSymbol as string, label: shop.name || shop.dbSymbol })).sort((a, b) => a.label.localeCompare(b.label)),
    conversations: symbols(source.conversations),
    lines: (key) => {
      const speaker = find(key);
      return speaker ? speaker.lines.map((line) => ({ key: line.key, text: line.text === null ? '(scene)' : text(speaker.csvFileId, line.text) })) : [];
    },
    options: (subject) => {
      const conversation = source.conversations?.[subject];
      if (conversation) return optionsOf(conversation.blocks, conversation.csvFileId);
      const dot = subject.lastIndexOf('.');
      const speaker = dot < 0 ? undefined : find(subject.slice(0, dot));
      const scene = speaker?.lines.find((line) => String(line.key) === subject.slice(dot + 1))?.scene;
      return speaker && scene && 'blocks' in scene ? optionsOf(scene.blocks, speaker.csvFileId) : [];
    },
  };
};

/** Editor lists from the open project (rebuilt only when that data changes) */
export const useWorldLogicData = (): WorldLogicData => {
  const [state] = useGlobalState();
  const { worldStates, quests, items, pokemon, moves, types, zones, characters, characterTypes, conversations, maps, trainers, eventPlacements, shops, events } = state.projectData;
  const language = state.projectConfig?.language_config?.defaultLanguage ?? 'en';
  const lists = useMemo(() => buildLists({ worldStates, quests, items, pokemon }), [worldStates, quests, items, pokemon]);
  const names = useMemo(
    () => buildMemoryNames({ characters, characterTypes, conversations, maps, trainers, quests, eventPlacements, items, shops, events, worldStates, pokemon, moves, types, zones }, state.projectText, language),
    [characters, characterTypes, conversations, maps, trainers, quests, eventPlacements, items, shops, events, worldStates, pokemon, moves, types, zones, state.projectText, language],
  );
  const clock = state.worldStateIds?.clock;
  const notNoted = state.worldStateIds?.moments?.off;
  return useMemo(() => ({ ...lists, ...names, hours: hoursOf(clock), notNoted }), [lists, names, clock, notNoted]);
};
