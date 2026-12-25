import { useMemo } from 'react';
import { useGlobalState, type ProjectData } from '@src/GlobalStateProvider';
import { buildWorldStateRows, type WorldStateRow } from '@utils/worldState/worldStateUtils';

/** What can be picked inside a quest: objectives in order (key: undefined for a quest older than milestone 4) */
export type QuestPickInfo = { objectives: { key?: string; label: string; counter: boolean }[]; stages: string[]; endings: string[] };

/** What the condition and effect editors offer in their lists */
export type WorldLogicData = {
  rows: WorldStateRow[];
  quests: string[];
  questInfo: Record<string, QuestPickInfo>;
  items: string[];
  creatures: string[];
};

export const buildWorldLogicData = (projectData: Pick<ProjectData, 'worldStates' | 'quests' | 'items' | 'pokemon'>): WorldLogicData => ({
  rows: buildWorldStateRows(projectData.worldStates ?? {}),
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
  items: Object.keys(projectData.items ?? {}).filter((symbol) => symbol !== '__undef__').sort(),
  creatures: Object.keys(projectData.pokemon ?? {}).filter((symbol) => symbol !== '__undef__').sort(),
});

/** Editor lists from the open project (rebuilt only when that data changes) */
export const useWorldLogicData = (): WorldLogicData => {
  const [state] = useGlobalState();
  const { worldStates, quests, items, pokemon } = state.projectData;
  return useMemo(() => buildWorldLogicData({ worldStates, quests, items, pokemon }), [worldStates, quests, items, pokemon]);
};
