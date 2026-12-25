import { useGlobalState } from '@src/GlobalStateProvider';
import type { StudioStateGroup, StudioWorldStateIds } from '@modelEntities/worldState';
import { SavingMap } from '@utils/SavingUtils';

type WorldStateUpdate = {
  /** groups created or changed */
  changed?: Record<string, StudioStateGroup>;
  /** dbSymbols of groups to delete */
  deleted?: string[];
  /** counters after handing out ids */
  ids?: StudioWorldStateIds;
  /** group to show */
  select?: string;
};

/**
 * World state database access. Several groups can change at once (import, moves between groups), so this writes
 * through the global state directly, marking each changed file for saving like useProjectData does, plus the counters.
 */
export const useWorldStates = () => {
  const [state, setState] = useGlobalState();

  const update = ({ changed = {}, deleted = [], ids, select }: WorldStateUpdate) =>
    setState((current) => {
      const worldStates = { ...current.projectData.worldStates, ...changed };
      const savingData = new SavingMap(current.savingData.map);
      Object.keys(changed).forEach((id) => savingData.set({ key: 'worldStates', id }, 'UPDATE'));
      deleted.forEach((id) => {
        delete worldStates[id];
        savingData.set({ key: 'worldStates', id }, 'DELETE');
      });
      const idsChanged = !!ids && JSON.stringify(ids) !== JSON.stringify(current.worldStateIds);
      return {
        ...current,
        projectData: { ...current.projectData, worldStates },
        savingData,
        worldStateIds: idsChanged ? ids : current.worldStateIds,
        savingWorldStateIds: current.savingWorldStateIds || idsChanged,
        selectedDataIdentifier: select !== undefined ? { ...current.selectedDataIdentifier, worldState: select } : current.selectedDataIdentifier,
      };
    });

  return {
    groups: state.projectData.worldStates,
    ids: state.worldStateIds,
    selected: state.selectedDataIdentifier.worldState,
    projectPath: state.projectPath,
    projectData: state.projectData,
    update,
  };
};
