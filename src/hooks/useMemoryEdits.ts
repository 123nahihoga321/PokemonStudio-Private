import { useEffect, useRef, useState } from 'react';
import { useGlobalState, type State } from '@src/GlobalStateProvider';
import type { StudioCondition } from '@modelEntities/worldLogic';
import { MEMORY_CSV_FILE_ID, NEW_FACT, NEW_METER, toWorldStateKey, type StudioMomentSettings, type StudioStateGroup, type StudioWorldStateEntry, type StudioWorldStateScope } from '@modelEntities/worldState';
import { SavingMap } from '@utils/SavingUtils';
import { NEW_MOMENT_SETTINGS, type StudioMomentSentence } from '@utils/memory/pokemonMoments';
import { withSituationIn } from '@utils/memory/situations';
import type { WorldStateImportSources } from '@utils/worldState/importWorldStates';
import { createStateGroup, createWorldStateEntry, groupSymbolForPath, uniqueKey, WorldStateIdAllocator, type ReservedStorageIds } from '@utils/worldState/worldStateUtils';
import { applyTexts } from './useDialogueData';

/** What can be made on the Memory page and in every picker */
export const MEMORY_KINDS = ['flag', 'number', 'meter', 'choice', 'text', 'situation', 'fact', 'moment', 'named'] as const;
export type MemoryKind = (typeof MEMORY_KINDS)[number];
export type NewMemory = { kind: MemoryKind; /** "Paid the collector", or with its folder: "oars_rest/Paid the collector" */ name: string; scope?: StudioWorldStateScope; when?: StudioCondition; /** a situation: what it plays */ scene?: string; /** instead of the folder in the name or the one used last; it is not remembered */ folder?: string };
/** Everything with a When or a Then in it */
const COLLECTIONS = ['events', 'conversations', 'characters', 'characterTypes', 'quests', 'eventPlacements', 'shops'] as const;

// ---- switches and variables used outside of Studio -------------------------------------------------------------------------------

const NOTHING: ReservedStorageIds = { switches: new Set(), variables: new Set() };
/** Named RPG Maker switches and variables: a new entry never takes one of them */
export const reservedFrom = (sources: WorldStateImportSources | null): ReservedStorageIds => {
  if (!sources) return NOTHING;
  const named = (list: (string | null)[] | undefined) => new Set((list ?? []).flatMap((name, id) => (name?.trim() ? [id] : [])));
  return { switches: named(sources.switches), variables: named(sources.variables) };
};
/** Read once per project: every picker needs it */
let known: { projectPath: string; sources: WorldStateImportSources } | undefined;
export const useImportSources = (): WorldStateImportSources | null => {
  const [{ projectPath }] = useGlobalState();
  const [, setRead] = useState(0);
  useEffect(() => {
    if (!projectPath || known?.projectPath === projectPath || !window.api?.worldStateImportSources) return undefined;
    return window.api.worldStateImportSources(
      { projectPath },
      (sources) => {
        known = { projectPath, sources };
        setRead((n) => n + 1);
      },
      () => undefined,
    );
  }, [projectPath]);
  return known && known.projectPath === projectPath ? known.sources : null;
};

// ---- names -----------------------------------------------------------------------------------------------------------------------

/** Folder new entries go to when the name says none: the one used last */
let lastFolder = 'general';
export const splitMemoryName = (name: string) => {
  const parts = name.split('/').map((part) => part.trim()).filter(Boolean);
  const label = parts.pop() ?? '';
  return { label, folder: parts.map((part) => toWorldStateKey(part)).join('/') || lastFolder };
};
export const lastMemoryFolder = () => lastFolder;

const groupFor = (groups: Record<string, StudioStateGroup>, folder: string) =>
  Object.values(groups).find((group) => (group.path || group.dbSymbol) === folder) ?? createStateGroup(groups, groupSymbolForPath(groups, folder), folder);

/** The state with groups, texts and counters changed, marked for saving */
const withGroups = (current: State, changed: StudioStateGroup[], ids: State['worldStateIds'], texts: [number, string][] = []): State => {
  const savingData = new SavingMap(current.savingData.map);
  changed.forEach((group) => savingData.set({ key: 'worldStates', id: group.dbSymbol }, 'UPDATE'));
  return {
    ...current,
    ...(texts.length ? applyTexts(current, [{ fileId: MEMORY_CSV_FILE_ID, texts }]) : {}),
    projectData: { ...current.projectData, worldStates: { ...current.projectData.worldStates, ...Object.fromEntries(changed.map((group) => [group.dbSymbol, group])) } },
    savingData,
    worldStateIds: ids,
    savingWorldStateIds: current.savingWorldStateIds || ids !== current.worldStateIds,
  };
};

/** The project with every When equal to a situation's replaced by it. The situation keeps its own */
const withSituationEverywhere = (current: State, condition: StudioCondition, uid: number) => {
  let count = 0;
  const savingData = new SavingMap(current.savingData.map);
  const projectData = { ...current.projectData };
  const replaceIn = (collection: string, entities: Record<string, unknown>, change: (entity: unknown) => { entity: unknown; count: number } | undefined) => {
    const next = { ...entities };
    let found = 0;
    Object.entries(entities).forEach(([id, entity]) => {
      const result = change(entity);
      if (!result) return;
      next[id] = result.entity;
      found += result.count;
      savingData.set({ key: collection as (typeof COLLECTIONS)[number], id }, 'UPDATE');
    });
    if (found) Object.assign(projectData, { [collection]: next });
    count += found;
  };
  COLLECTIONS.forEach((collection) => replaceIn(collection, (projectData[collection] ?? {}) as Record<string, unknown>, (entity) => withSituationIn(entity, condition, uid)));
  replaceIn('worldStates', projectData.worldStates, (entity) => {
    const group = entity as StudioStateGroup;
    let inGroup = 0;
    const entries = group.entries.map((entry) => {
      const result = entry.uid === uid ? undefined : withSituationIn(entry, condition, uid);
      inGroup += result?.count ?? 0;
      return result?.entity ?? entry;
    });
    return inGroup ? { entity: { ...group, entries }, count: inGroup } : undefined;
  });
  return { state: { ...current, projectData, savingData }, count };
};

/** Making and changing what is in Memory; used by its page and by every picker */
export const useMemoryEdits = () => {
  const [state, setState] = useGlobalState();
  const sources = useImportSources();
  const latest = useRef(state);
  latest.current = state;

  const create = ({ kind, name, scope = 'global', when, scene, folder: given }: NewMemory): StudioWorldStateEntry => {
    const { label, folder: named } = splitMemoryName(name);
    const folder = given ?? named;
    if (!given) lastFolder = folder;
    const build = (current: State) => {
      const groups = current.projectData.worldStates ?? {};
      const group = groupFor(groups, folder);
      const allocator = new WorldStateIdAllocator(current.worldStateIds, reservedFrom(sources));
      const entry = createWorldStateEntry(allocator, uniqueKey(group, label), kind === 'meter' ? 'number' : kind, kind === 'situation' || kind === 'fact' || kind === 'moment' || kind === 'named' ? 'global' : scope);
      entry.label = label;
      if (kind === 'meter') Object.assign(entry, { min: 0, max: 100, meter: NEW_METER });
      if (kind === 'situation') Object.assign(entry, { when: when ?? { all: [] }, then: [], repeat: 'once', ...(scene && { scene }) });
      if (kind === 'fact') Object.assign(entry, { fact: NEW_FACT, then: [] });
      return { entry, group: { ...group, entries: [...group.entries, entry] }, ids: allocator.ids };
    };
    const { entry } = build(latest.current);
    setState((current) => {
      const { group, ids } = build(current);
      return withGroups(current, [group], ids);
    });
    return entry;
  };

  /** One step: change an entry as it is now. write(text) stores a new text the player can see and returns its id */
  const change = (uid: number, edit: (entry: StudioWorldStateEntry, write: (text: string) => number, allocator: WorldStateIdAllocator) => StudioWorldStateEntry) =>
    setState((current) => {
      const group = Object.values(current.projectData.worldStates).find(({ entries }) => entries.some((entry) => entry.uid === uid));
      if (!group) return current;
      const allocator = new WorldStateIdAllocator(current.worldStateIds, reservedFrom(sources));
      const texts: [number, string][] = [];
      let nextText = current.worldStateIds.nextText ?? 0;
      const write = (text: string) => {
        texts.push([nextText, text]);
        return nextText++;
      };
      const entries = group.entries.map((entry) => (entry.uid === uid ? edit(entry, write, allocator) : entry));
      const ids = { ...allocator.ids, ...(texts.length && { nextText }) };
      return withGroups(current, [{ ...group, entries }], JSON.stringify(ids) === JSON.stringify(current.worldStateIds) ? current.worldStateIds : ids, texts);
    });

  /** Changes a text, or makes it when there is none yet */
  const setText = (uid: number, id: number | null, text: string, assign: (entry: StudioWorldStateEntry, id: number) => StudioWorldStateEntry) =>
    id === null ? change(uid, (entry, write) => assign(entry, write(text))) : setState((current) => ({ ...current, ...applyTexts(current, [{ fileId: MEMORY_CSV_FILE_ID, texts: [[id, text]] }]) }));

  const remove = (uid: number) =>
    setState((current) => {
      const group = Object.values(current.projectData.worldStates).find(({ entries }) => entries.some((entry) => entry.uid === uid));
      return group ? withGroups(current, [{ ...group, entries: group.entries.filter((entry) => entry.uid !== uid) }], current.worldStateIds) : current;
    });

  /** To another folder (made when there is none of that name); its ids stay, so nothing else changes. Empty folders go */
  const move = (uid: number, folder: string) =>
    setState((current) => {
      const groups = current.projectData.worldStates;
      const from = Object.values(groups).find(({ entries }) => entries.some((entry) => entry.uid === uid));
      const entry = from?.entries.find((e) => e.uid === uid);
      const to = groupFor(groups, folder);
      if (!from || !entry || from.dbSymbol === to.dbSymbol) return current;
      const moved = { ...entry, key: uniqueKey(to, entry.key) };
      const left = { ...from, entries: from.entries.filter((e) => e.uid !== uid) };
      const next = withGroups(current, [left, { ...to, entries: [...to.entries, moved] }], current.worldStateIds);
      if (left.entries.length) return next;
      const worldStates = { ...next.projectData.worldStates };
      delete worldStates[left.dbSymbol];
      next.savingData.set({ key: 'worldStates', id: left.dbSymbol }, 'DELETE');
      return { ...next, projectData: { ...next.projectData, worldStates } };
    });

  /** Title of a page of the journal, or of its button in the game's menu */
  const setPageTitle = (page: 'facts' | 'standing' | 'menu', text: string) =>
    setState((current) => {
      const { journal = { facts: null, standing: null, menu: null }, nextText = 0 } = current.worldStateIds;
      const id = journal[page] ?? nextText;
      const known = typeof journal[page] === 'number';
      return {
        ...current,
        ...applyTexts(current, [{ fileId: MEMORY_CSV_FILE_ID, texts: [[id, text]] }]),
        ...(!known && { worldStateIds: { ...current.worldStateIds, journal: { ...journal, [page]: id }, nextText: nextText + 1 }, savingWorldStateIds: true }),
      };
    });

  /** What the game notes on each Pokémon (P1.1) */
  const setMoments = (patch: Partial<StudioMomentSettings>) =>
    setState((current) => ({ ...current, worldStateIds: { ...current.worldStateIds, moments: { ...NEW_MOMENT_SETTINGS, ...current.worldStateIds.moments, ...patch } }, savingWorldStateIds: true }));
  /** The project's own words for a sentence of the game; none: the game's */
  const setMomentText = (sentence: StudioMomentSentence, text: string) =>
    setState((current) => {
      const { moments = NEW_MOMENT_SETTINGS, nextText = 0 } = current.worldStateIds;
      const known = moments.texts[sentence];
      const id = known ?? nextText;
      return {
        ...current,
        ...applyTexts(current, [{ fileId: MEMORY_CSV_FILE_ID, texts: [[id, text]] }]),
        ...(known === undefined && { worldStateIds: { ...current.worldStateIds, moments: { ...moments, texts: { ...moments.texts, [sentence]: id } }, nextText: nextText + 1 }, savingWorldStateIds: true }),
      };
    });

  const setDaysAway = (daysAway: number) => setState((current) => ({ ...current, worldStateIds: { ...current.worldStateIds, daysAway }, savingWorldStateIds: true }));

  return {
    create,
    change,
    setText,
    remove,
    move,
    setDaysAway,
    setPageTitle,
    setMoments,
    setMomentText,
    moments: state.worldStateIds?.moments ?? NEW_MOMENT_SETTINGS,
    journal: state.worldStateIds?.journal,
    sources,
    daysAway: state.worldStateIds?.daysAway,
    /** how many Whens of the project are the same as this one */
    countSame: (condition: StudioCondition) => withSituationEverywhere(latest.current, condition, 0).count,
    /** every one of them becomes the situation */
    replaceSame: (condition: StudioCondition, uid: number) => setState((current) => withSituationEverywhere(current, condition, uid).state),
  };
};
export type MemoryEdits = ReturnType<typeof useMemoryEdits>;
