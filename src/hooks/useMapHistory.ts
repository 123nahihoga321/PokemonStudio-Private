import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { StudioEventPlacements } from '@modelEntities/eventPlacements';
import { useGlobalState, type ProjectText, type State } from '@src/GlobalStateProvider';
import { SavingMap, SavingTextMap } from '@utils/SavingUtils';
import { HISTORY_MERGE_MS, type GraphHistory } from './useGraphHistory';

const LIMIT = 100;
/** What the map view edits */
const COLLECTIONS = ['eventPlacements', 'characters', 'characterTypes', 'conversations', 'events', 'shops'] as const;
type Collection = (typeof COLLECTIONS)[number];
type Entities = Record<string, unknown>;
type Snapshot = Record<Collection, Entities> & { eventTree: State['eventTree']; texts: ProjectText };

/** Dialog files of events, conversations, people and maps, and the names of events */
const isOurs = (file: number) => (file >= 500000 && file < 800000) || file === 200005;
const sameTexts = (a: ProjectText, b: ProjectText) => {
  const files = Object.keys(b);
  return files.length === Object.keys(a).length && files.every((file) => a[Number(file)] === b[Number(file)]);
};
const same = (a: Snapshot, b: Snapshot) => COLLECTIONS.every((key) => a[key] === b[key]) && a.eventTree === b.eventTree && sameTexts(a.texts, b.texts);

type Counters = { nextUid?: number; nextTextId?: number; nextZone?: number; nextLineKey?: number; nextPlace?: number; nextBlockId?: number };
const COUNTERS = ['nextUid', 'nextTextId', 'nextZone', 'nextLineKey', 'nextPlace', 'nextBlockId'] as const;
/** Ids handed out once are never handed out again, also after an undo: a saved game may know them */
export const keepCounters = <T,>(wanted: T, current: T | undefined): T => {
  if (!current) return wanted;
  const result = { ...wanted } as T & Counters;
  COUNTERS.forEach((counter) => {
    const now = (current as Counters)[counter];
    if (now !== undefined) result[counter] = Math.max(result[counter] ?? now, now);
  });
  return result;
};
export const restoredFile = (wanted: StudioEventPlacements | undefined, current: StudioEventPlacements): StudioEventPlacements => {
  // a file made since then stays, empty: its counters are still true
  const file = keepCounters(wanted ?? { ...current, placements: [], spots: [], areas: [] }, current);
  const now = new Map(current.placements.map((placement) => [placement.uid, placement]));
  return { ...file, placements: file.placements.map((placement) => keepCounters(placement, now.get(placement.uid))) };
};

const withSnapshot = (state: State, target: Snapshot): State => {
  const savingData = new SavingMap(state.savingData.map);
  const projectData = { ...state.projectData };
  COLLECTIONS.forEach((key) => {
    const current = (projectData[key] ?? {}) as Entities;
    const wanted = target[key];
    if (current === wanted) return;
    const next: Entities = {};
    new Set([...Object.keys(wanted), ...Object.keys(current)]).forEach((id) => {
      if (current[id] === wanted[id]) next[id] = current[id];
      else if (key === 'eventPlacements') next[id] = current[id] ? restoredFile(wanted[id] as StudioEventPlacements | undefined, current[id] as StudioEventPlacements) : wanted[id];
      else if (wanted[id]) next[id] = keepCounters(wanted[id], current[id]);
      if (current[id] !== wanted[id]) savingData.set({ key, id }, next[id] ? 'UPDATE' : 'DELETE');
    });
    Object.assign(projectData, { [key]: next });
  });
  const savingText = new SavingTextMap(state.savingText.map);
  const projectText = { ...state.projectText };
  new Set([...Object.keys(target.texts), ...Object.keys(projectText)].map(Number).filter(isOurs)).forEach((file) => {
    if (projectText[file] === target.texts[file]) return;
    if (target.texts[file]) {
      projectText[file] = target.texts[file];
      savingText.set(file, 'UPDATE');
    } // a file made since then stays: an unused text does no harm
  });
  return {
    ...state,
    projectData,
    savingData,
    projectText,
    savingText,
    textVersion: state.textVersion + 1,
    eventTree: target.eventTree,
    savingEventTree: state.savingEventTree || target.eventTree !== state.eventTree,
  };
};

/**
 * Undo and redo of the map view. Like useGraphHistory it watches the project data, so every edit counts, but it covers
 * whatever the page can touch: every map's people, characters, their words, and events made or removed from a card.
 */
export const useMapHistory = (): GraphHistory => {
  const [state, setState] = useGlobalState();
  const { eventPlacements, characters, characterTypes, conversations, events, shops } = state.projectData;
  const { eventTree, projectText } = state;
  const texts = useMemo(() => Object.fromEntries(Object.entries(projectText).filter(([file]) => isOurs(Number(file)))) as ProjectText, [projectText]);
  const now = useMemo(
    (): Snapshot => ({ eventPlacements, characters, characterTypes, conversations, events, shops, eventTree, texts }),
    [eventPlacements, characters, characterTypes, conversations, events, shops, eventTree, texts],
  );
  const past = useRef<Snapshot[]>([]);
  const future = useRef<Snapshot[]>([]);
  const present = useRef(now);
  const lastChange = useRef(0);
  const restoring = useRef(false);
  const [, refresh] = useState(0);

  useEffect(() => {
    const before = present.current;
    present.current = now;
    if (restoring.current) return void (restoring.current = false);
    if (same(before, now)) return;
    const time = Date.now();
    if (time - lastChange.current >= HISTORY_MERGE_MS || !past.current.length) past.current = [...past.current.slice(1 - LIMIT), before];
    lastChange.current = time;
    future.current = [];
    refresh((n) => n + 1);
  }, [now]);

  const go = (from: Snapshot[], to: Snapshot[]) => {
    const target = from.pop();
    if (!target) return;
    to.push(present.current);
    restoring.current = true;
    lastChange.current = 0;
    setState((current) => withSnapshot(current, target));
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
