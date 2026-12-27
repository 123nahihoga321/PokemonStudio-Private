import { useCallback, useEffect, useMemo, useSyncExternalStore } from 'react';
import { CHECKPOINT_VALIDATOR, newCheckpoint, type CheckpointStart, type StudioCheckpoint } from '@modelEntities/checkpoint';
import type { CheckpointsInput, CheckpointsOutput } from '@src/backendTasks/checkpoints';
import { useGlobalState } from '@src/GlobalStateProvider';
import { useProjectSave } from '@hooks/useProjectSave';
import { useLoaderRef } from '@utils/loaderContext';
import { showNotification } from '@utils/showNotification';

// Checkpoints are files of their own, written at once: they are for testing and never part of "Save project". The list is
// shared by the map view, the Play menu and the Checkpoints page, and read again when Studio gets the focus back, because the
// game writes some too (F9).

type Store = { project: string; list: StudioCheckpoint[]; saves: string[]; /** files that are no checkpoints */ broken: number; /** the one "As if" and Play from here start from; '' = a new game */ chosen: string };
let store: Store = { project: '', list: [], saves: [], broken: 0, chosen: '' };
const listeners = new Set<() => void>();
const setStore = (next: Partial<Store>) => {
  store = { ...store, ...next };
  listeners.forEach((listener) => listener());
};
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

const CHOSEN = 'verdiaCheckpoint';
const remembered = (): Record<string, string> => {
  try {
    return JSON.parse(localStorage.getItem(CHOSEN) ?? '{}');
  } catch {
    return {};
  }
};

const read = (project: string, { files, saves }: CheckpointsOutput) => {
  if (project !== store.project) return; // another project was opened meanwhile
  const list = files.flatMap((file): StudioCheckpoint[] => {
    try {
      const parsed = CHECKPOINT_VALIDATOR.safeParse(JSON.parse(file));
      return parsed.success ? [parsed.data] : [];
    } catch {
      return [];
    }
  });
  // moments just kept and not named yet come first, newest on top; then by name
  const order = (checkpoint: StudioCheckpoint) => (checkpoint.name || !checkpoint.taken ? `1${checkpoint.name.toLowerCase()}` : `0${String(1e15 - Number(checkpoint.taken.at.replace(/\D/g, '') || 0)).padStart(16, '0')}`);
  list.sort((a, b) => order(a).localeCompare(order(b)) || a.dbSymbol.localeCompare(b.dbSymbol));
  setStore({ list, saves, broken: files.length - list.length, chosen: list.some(({ dbSymbol }) => dbSymbol === store.chosen) ? store.chosen : '' });
};

const problem = ({ errorMessage }: { errorMessage: string }) => showNotification('danger', 'Checkpoints', errorMessage);
let latest = 0;
const run = (input: CheckpointsInput) => {
  const mine = ++latest;
  // an answer that a later change has overtaken would bring back what was there before it
  void window.api.checkpoints(input, (output) => void (mine === latest && read(input.projectPath, output)), problem);
};

export const useCheckpoints = () => {
  const [{ projectPath }] = useGlobalState();
  const project = projectPath ?? '';
  const current = useSyncExternalStore(subscribe, () => store);
  const loader = useLoaderRef();
  const { save: saveProject, isDataToSave } = useProjectSave();

  useEffect(() => {
    if (!project) return undefined;
    if (store.project !== project) setStore({ project, list: [], saves: [], broken: 0, chosen: remembered()[project] ?? '' });
    const refresh = () => run({ projectPath: project, action: 'list' });
    refresh();
    window.addEventListener('focus', refresh);
    return () => window.removeEventListener('focus', refresh);
  }, [project]);

  const choose = useCallback(
    (chosen: string) => {
      setStore({ chosen });
      try {
        localStorage.setItem(CHOSEN, JSON.stringify({ ...remembered(), [project]: chosen }));
      } catch {
        // only a convenience
      }
    },
    [project],
  );
  const write = useCallback(
    (checkpoint: StudioCheckpoint) => {
      const others = store.list.filter(({ dbSymbol }) => dbSymbol !== checkpoint.dbSymbol);
      const at = store.list.findIndex(({ dbSymbol }) => dbSymbol === checkpoint.dbSymbol);
      setStore({ list: at < 0 ? [...others, checkpoint] : store.list.map((entry, i) => (i === at ? checkpoint : entry)) }); // shown before it is on disk
      run({ projectPath: project, action: 'write', name: checkpoint.dbSymbol, content: JSON.stringify(checkpoint, null, 2) });
    },
    [project],
  );
  const create = useCallback(
    (from: Partial<StudioCheckpoint>) => {
      const checkpoint = newCheckpoint(store.list.map(({ dbSymbol }) => dbSymbol), from);
      write(checkpoint);
      return checkpoint;
    },
    [write],
  );
  const remove = useCallback(
    (checkpoint: StudioCheckpoint) => {
      const shared = store.list.some(({ dbSymbol, save }) => dbSymbol !== checkpoint.dbSymbol && save === checkpoint.save);
      run({ projectPath: project, action: 'delete', name: checkpoint.dbSymbol, ...(checkpoint.save && !shared && { save: checkpoint.save }) });
    },
    [project],
  );

  /** Saves the project (the game reads the files) and starts the game there */
  const play = (start: CheckpointStart) => {
    const go = () => run({ projectPath: project, action: 'start', content: JSON.stringify(start, null, 2) });
    if (!isDataToSave) return go();
    return saveProject(
      () => {
        loader.current.close();
        go();
      },
      ({ errorMessage }) => loader.current.setError('saving_project_error', errorMessage),
    );
  };

  const chosen = useMemo(() => current.list.find(({ dbSymbol }) => dbSymbol === current.chosen), [current]);
  return { ...current, chosen, choose, write, create, remove, play };
};
export type Checkpoints = ReturnType<typeof useCheckpoints>;
