import { useGlobalState } from '@src/GlobalStateProvider';
import { peopleFile, type StudioEventPlacements } from '@modelEntities/eventPlacements';
import type { StudioJob } from '@modelEntities/job';
import { SavingMap, SavingTextMap } from '@utils/SavingUtils';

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

/**
 * When maps are deleted, who stands there goes too: placements, their words, and the places of named characters. A new map can
 * get the number of a deleted one and must start empty (Habitat H2).
 */
export const useDeleteMapPeople = () => {
  const [, setState] = useGlobalState();
  return (symbols: string[]) =>
    setState((current) => {
      const ids = symbols.flatMap((symbol) => current.projectData.maps[symbol]?.id ?? []);
      const savingData = new SavingMap(current.savingData.map);
      const savingText = new SavingTextMap(current.savingText.map);
      const eventPlacements = { ...current.projectData.eventPlacements };
      const characters = { ...current.projectData.characters };
      const projectText = { ...current.projectText };
      symbols.forEach((symbol) => {
        if (!eventPlacements[symbol]) return;
        delete eventPlacements[symbol];
        savingData.set({ key: 'eventPlacements', id: symbol }, 'DELETE');
      });
      ids.map(peopleFile).forEach((file) => {
        if (!projectText[file]) return;
        delete projectText[file];
        savingText.set(file, 'DELETE');
      });
      // doors that led there lead nowhere now
      Object.values(eventPlacements).forEach((file) => {
        const leads = (job: StudioJob) => job.kind === 'door' && !!job.to && ids.includes(job.to.map);
        if (!file.placements.some((placement) => placement.behaviours.some(leads))) return;
        const placements = file.placements.map((placement) => ({ ...placement, behaviours: placement.behaviours.map((job) => (leads(job) ? ({ ...job, to: null } as StudioJob) : job)) }));
        eventPlacements[file.dbSymbol] = { ...file, placements };
        savingData.set({ key: 'eventPlacements', id: file.dbSymbol }, 'UPDATE');
      });
      Object.values(characters).forEach((character) => {
        const places = character.places.filter((place) => !ids.includes(place.map));
        if (places.length === character.places.length) return;
        characters[character.dbSymbol] = { ...character, places };
        savingData.set({ key: 'characters', id: character.dbSymbol }, 'UPDATE');
      });
      return { ...current, projectData: { ...current.projectData, eventPlacements, characters }, savingData, savingText, projectText };
    });
};
