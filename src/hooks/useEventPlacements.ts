import { useGlobalState } from '@src/GlobalStateProvider';
import type { StudioEventPlacements } from '@modelEntities/eventPlacements';
import { SavingMap } from '@utils/SavingUtils';

/** Placement files (one per map), written together so a placement can move from one map to another in one change */
export const useEventPlacements = () => {
  const [state, setState] = useGlobalState();

  const update = (changed: Record<string, StudioEventPlacements>, deleted: string[] = []) =>
    setState((current) => {
      const eventPlacements = { ...current.projectData.eventPlacements, ...changed };
      const savingData = new SavingMap(current.savingData.map);
      Object.keys(changed).forEach((id) => savingData.set({ key: 'eventPlacements', id }, 'UPDATE'));
      deleted.forEach((id) => {
        delete eventPlacements[id];
        savingData.set({ key: 'eventPlacements', id }, 'DELETE');
      });
      return { ...current, projectData: { ...current.projectData, eventPlacements }, savingData };
    });

  return { files: state.projectData.eventPlacements ?? {}, maps: state.projectData.maps ?? {}, update };
};
