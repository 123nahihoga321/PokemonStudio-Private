import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getUntrackedObject } from 'react-tracked';
import type { SpeakerCollection } from '@modelEntities/characterType';
import { useGlobalState, type ProjectData, type ProjectText, type State } from '@src/GlobalStateProvider';
import { SavingMap, SavingTextMap } from '@utils/SavingUtils';

/** Changes closer together than this are one step (an edit and what Studio adjusts right after it, typing) */
export const HISTORY_MERGE_MS = 250;
const LIMIT = 100;
const COMPANIONS = ['characters', 'characterTypes'] as const;

type Entities<T> = Record<string, T>;
type Snapshot<T> = { entities: Entities<T>; text: string[][] | undefined; also?: Companions };

const sameEntities = <T>(a: Entities<T>, b: Entities<T>) => {
  if (a === b) return true;
  const keys = Object.keys(a);
  if (keys.length !== Object.keys(b).length) return false;
  // editors write a fresh copy even when nothing changed, so different objects are compared by content
  return keys.every((key) => a[key] === b[key] || (!!b[key] && JSON.stringify(a[key]) === JSON.stringify(b[key])));
};

/** Collections edited from the same page; their dialog files are undone with them */
export type Companions = { [K in SpeakerCollection]?: ProjectData[K] } & { texts: ProjectText };

const sameCompanions = (a: Companions | undefined, b: Companions | undefined) =>
  a === b ||
  (!!a &&
    !!b &&
    COMPANIONS.every((collection) => sameEntities((a[collection] ?? {}) as Entities<unknown>, (b[collection] ?? {}) as Entities<unknown>)) &&
    Object.keys(b.texts).every((file) => a.texts[Number(file)] === b.texts[Number(file)]));

/** What a page with this history edits: graphs, and since H4.5 a scene (its own file, or the file of whoever's line it is in) */
export type HistoryCollection = 'events' | 'quests' | 'conversations' | SpeakerCollection | 'eventPlacements';

type Options<T> = {
  collection: HistoryCollection;
  /** What the graph edits, by dbSymbol. Keep the object stable between renders (useMemo) */
  entities: Entities<T>;
  /** The history starts again when this changes (another event is opened) */
  scope: string;
  /** Dialog file whose texts belong to the graph: they are undone with it, so a restored message has its words back */
  textFile?: number;
  /** Characters and background types whose lines the page edits (keep the object stable: useCompanions) */
  also?: Companions;
  /** Applied to an entity before it is put back; `current` is what it replaces */
  normalize?: (entity: T, current: T | undefined) => T;
  /** For a graph that keeps its own copy of the nodes */
  onRestore?: (entities: Entities<T>) => void;
};

/**
 * Undo and redo for a graph page and for a scene. It watches the project data instead of the graph, so every edit of the page counts:
 * blocks, arrows, positions, the node editors and the side panels. The history lives as long as the page is open.
 */
export const useGraphHistory = <T extends object>({ collection, entities, scope, textFile, also, normalize, onRestore }: Options<T>) => {
  const [state, setState] = useGlobalState();
  const rows = textFile === undefined ? undefined : state.projectText[textFile];
  // the rows themselves, not react-tracked's proxy of them: they go back into the project on undo
  const text = rows && (getUntrackedObject(rows) ?? rows);
  const past = useRef<Snapshot<T>[]>([]);
  const future = useRef<Snapshot<T>[]>([]);
  const present = useRef<Snapshot<T>>({ entities, text, also });
  const currentScope = useRef(scope);
  const lastChange = useRef(0);
  const [, refresh] = useState(0);

  useEffect(() => {
    const before = present.current;
    present.current = { entities, text, also };
    if (currentScope.current !== scope) {
      currentScope.current = scope;
      past.current = [];
      future.current = [];
      lastChange.current = 0;
      refresh((n) => n + 1);
      return;
    }
    if (before.text === text && sameEntities(before.entities, entities) && sameCompanions(before.also, also)) return;
    const now = Date.now();
    if (now - lastChange.current >= HISTORY_MERGE_MS || !past.current.length) past.current = [...past.current.slice(1 - LIMIT), before];
    lastChange.current = now;
    future.current = [];
    refresh((n) => n + 1);
  }, [entities, text, also, scope]);

  const go = (from: Snapshot<T>[], to: Snapshot<T>[]) => {
    const target = from.pop();
    if (!target) return;
    const current = present.current;
    const restored: Snapshot<T> = {
      entities: normalize ? Object.fromEntries(Object.entries(target.entities).map(([key, entity]) => [key, normalize(entity, current.entities[key])])) : target.entities,
      // a dialog file created since then stays: an unused text does no harm
      text: target.text ?? current.text,
      also: target.also && { ...target.also, texts: { ...current.also?.texts, ...target.also.texts } },
    };
    to.push(current);
    present.current = restored;
    lastChange.current = 0;
    setState((global) => withSnapshot(global, collection, restored, textFile));
    onRestore?.(restored.entities);
    refresh((n) => n + 1);
  };
  const actions = useRef({ undo: () => {}, redo: () => {} });
  actions.current = { undo: () => go(past.current, future.current), redo: () => go(future.current, past.current) };

  return {
    undo: useCallback(() => actions.current.undo(), []),
    redo: useCallback(() => actions.current.redo(), []),
    canUndo: past.current.length > 0,
    canRedo: future.current.length > 0,
  };
};
export type GraphHistory = ReturnType<typeof useGraphHistory>;

const withSnapshot = <T>(state: State, collection: HistoryCollection, { entities, text, also }: Snapshot<T>, textFile?: number): State => {
  const savingData = new SavingMap(state.savingData.map);
  const projectData = { ...state.projectData };
  const restore = (key: HistoryCollection, wanted: Entities<unknown>) => {
    const all = (projectData[key] ?? {}) as Entities<unknown>;
    // only what exists is put back: this never brings back an event or a quest deleted elsewhere
    const changed = Object.entries(wanted).filter(([symbol, entity]) => all[symbol] && all[symbol] !== entity);
    if (!changed.length) return;
    changed.forEach(([symbol]) => savingData.set({ key, id: symbol }, 'UPDATE'));
    Object.assign(projectData, { [key]: { ...all, ...Object.fromEntries(changed) } });
  };
  restore(collection, entities);
  COMPANIONS.forEach((key) => also?.[key] && restore(key, also[key] as Entities<unknown>));
  const next = { ...state, projectData, savingData };

  const files = Object.entries({ ...also?.texts, ...(textFile !== undefined && text ? { [textFile]: text } : {}) }).filter(
    ([file, rows]) => rows && state.projectText[Number(file)] && state.projectText[Number(file)] !== rows,
  );
  if (!files.length) return next;
  const savingText = new SavingTextMap(state.savingText.map);
  files.forEach(([file]) => savingText.set(Number(file), 'UPDATE'));
  return { ...next, projectText: { ...state.projectText, ...Object.fromEntries(files) }, savingText, textVersion: state.textVersion + 1 };
};

/** The characters and background types of the project with their dialog files, for a page that edits lines */
export const useCompanions = (): Companions => {
  const [state] = useGlobalState();
  const { characters, characterTypes } = state.projectData;
  const { projectText } = state;
  return useMemo(() => {
    const files = [...Object.values(characters ?? {}), ...Object.values(characterTypes ?? {})].map((speaker) => speaker.csvFileId);
    return { characters, characterTypes, texts: Object.fromEntries(files.flatMap((file) => (projectText[file] ? [[file, projectText[file]]] : []))) };
  }, [characters, characterTypes, projectText]);
};
