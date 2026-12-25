import { useMemo } from 'react';
import { useGlobalState, type ProjectData } from '@src/GlobalStateProvider';
import { buildWorldStateRows, type WorldStateRow } from '@utils/worldState/worldStateUtils';

/** What the condition and effect editors offer in their lists */
export type WorldLogicData = {
  rows: WorldStateRow[];
  quests: string[];
  /** number of objectives per quest dbSymbol */
  objectives: Record<string, number>;
  items: string[];
  creatures: string[];
};

export const buildWorldLogicData = (projectData: Pick<ProjectData, 'worldStates' | 'quests' | 'items' | 'pokemon'>): WorldLogicData => ({
  rows: buildWorldStateRows(projectData.worldStates ?? {}),
  quests: Object.keys(projectData.quests ?? {}).sort(),
  objectives: Object.fromEntries(Object.entries(projectData.quests ?? {}).map(([symbol, quest]) => [symbol, quest.objectives?.length ?? 0])),
  items: Object.keys(projectData.items ?? {}).filter((symbol) => symbol !== '__undef__').sort(),
  creatures: Object.keys(projectData.pokemon ?? {}).filter((symbol) => symbol !== '__undef__').sort(),
});

/** Editor lists from the open project (rebuilt only when that data changes) */
export const useWorldLogicData = (): WorldLogicData => {
  const [state] = useGlobalState();
  const { worldStates, quests, items, pokemon } = state.projectData;
  return useMemo(() => buildWorldLogicData({ worldStates, quests, items, pokemon }), [worldStates, quests, items, pokemon]);
};
