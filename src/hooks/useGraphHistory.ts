import { useCallback, useEffect, useRef, useState } from 'react';
import { useGlobalState, type State } from '@src/GlobalStateProvider';
import { SavingMap, SavingTextMap } from '@utils/SavingUtils';

/** Changes closer together than this are one step (an edit and what Studio adjusts right after it, typing) */
export const HISTORY_MERGE_MS = 250;
const LIMIT = 100;

type Entities<T> = Record<string, T>;
type Snapshot<T> = { entities: Entities<T>; text: string[][] | undefined };

const sameEntities = <T>(a: Entities<T>, b: Entities<T>) => {
  if (a === b) return true;
  const keys = Object.keys(a);
  if (keys.length !== Object.keys(b).length) return false;
  // editors write a fresh copy even when nothing changed, so different objects are compared by content
  return keys.every((key) => a[key] === b[key] || (!!b[key] && JSON.stringify(a[key]) === JSON.stringify(b[key])));
};

type Options<T> = {
  collection: 'events' | 'quests';
  /** What the graph edits, by dbSymbol. Keep the object stable between renders (useMemo) */
  entities: Entities<T>;
  /** The history starts again when this changes (another event is opened) */
  scope: string;
  /** Dialog file whose texts belong to the graph: they are undone with it, so a restored message has its words back */
  textFile?: number;
  /** Applied to an entity before it is put back */
  normalize?: (entity: T) => T;
  /** For a graph that keeps its own copy of the nodes */
  onRestore?: (entities: Entities<T>) => void;
};

/**
 * Undo and redo for a graph page. It watches the project data instead of the graph, so every edit of the page counts:
 * blocks, arrows, positions, the node editors and the side panels. The history lives as long as the page is open.
 */
export const useGraphHistory = <T extends object>({ collection, entities, scope, textFile, normalize, onRestore }: Options<T>) => {
  const [state, setState] = useGlobalState();
  const text = textFile === undefined ? undefined : state.projectText[textFile];
  const past = useRef<Snapshot<T>[]>([]);
  const future = useRef<Snapshot<T>[]>([]);
  const present = useRef<Snapshot<T>>({ entities, text });
  const currentScope = useRef(scope);
  const lastChange = useRef(0);
  const [, refresh] = useState(0);

  useEffect(() => {
    const before = present.current;
    present.current = { entities, text };
    if (currentScope.current !== scope) {
      currentScope.current = scope;
      past.current = [];
      future.current = [];
      lastChange.current = 0;
      refresh((n) => n + 1);
      return;
    }
    if (before.text === text && sameEntities(before.entities, entities)) return;
    const now = Date.now();
    if (now - lastChange.current >= HISTORY_MERGE_MS || !past.current.length) past.current = [...past.current.slice(1 - LIMIT), before];
    lastChange.current = now;
    future.current = [];
    refresh((n) => n + 1);
  }, [entities, text, scope]);

  const go = (from: Snapshot<T>[], to: Snapshot<T>[]) => {
    const target = from.pop();
    if (!target) return;
    const current = present.current;
    const restored: Snapshot<T> = {
      entities: normalize ? Object.fromEntries(Object.entries(target.entities).map(([key, entity]) => [key, normalize(entity)])) : target.entities,
      // a dialog file created since then stays: an unused text does no harm
      text: target.text ?? current.text,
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

const withSnapshot = <T>(state: State, collection: 'events' | 'quests', { entities, text }: Snapshot<T>, textFile?: number): State => {
  const all = state.projectData[collection] as unknown as Entities<T>;
  // only what exists is put back: this never brings back an event or a quest deleted elsewhere
  const changed = Object.entries(entities).filter(([key, entity]) => all[key] && all[key] !== entity);
  const savingData = new SavingMap(state.savingData.map);
  changed.forEach(([key]) => savingData.set({ key: collection, id: key }, 'UPDATE'));
  const next = { ...state, projectData: { ...state.projectData, [collection]: { ...all, ...Object.fromEntries(changed) } }, savingData };
  if (textFile === undefined || !text || state.projectText[textFile] === text) return next;
  const savingText = new SavingTextMap(state.savingText.map);
  savingText.set(textFile, 'UPDATE');
  return { ...next, projectText: { ...state.projectText, [textFile]: text }, savingText, textVersion: state.textVersion + 1 };
};
