import { useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useGlobalState, type ProjectData } from '@src/GlobalStateProvider';
import { zoneId } from '@utils/map/mapEdits';
import { buildQuestUsage, type MemoryUse, type QuestUsage, type QuestUsageIndex, type UsagePart } from '@utils/quests/questUsage';

const INPUTS = ['events', 'conversations', 'characters', 'characterTypes', 'quests', 'eventPlacements', 'shops', 'worldStates', 'groups'] as const;
/** One index for all pages: built when something it reads changed, then kept while going from page to page */
let last: { inputs: unknown[]; index: QuestUsageIndex } | undefined;
const usageOf = (projectData: ProjectData) => {
  const inputs = INPUTS.map((key) => projectData[key]);
  if (!last || inputs.some((input, i) => input !== last?.inputs[i])) last = { inputs, index: buildQuestUsage(projectData) };
  return last.index;
};
export const useProjectUsage = (): QuestUsageIndex => {
  const [{ projectData }] = useGlobalState();
  return usageOf(projectData);
};

type Selected = 'event' | 'conversation' | 'character' | 'map' | 'shop' | 'quest' | 'group';
export const USAGE_SOURCES: Record<QuestUsage['source'], { title: string; path: string; selected?: Selected }> = {
  event: { title: 'Events', path: '/world/events', selected: 'event' },
  conversation: { title: 'Scenes', path: '/world/scenes', selected: 'conversation' },
  character: { title: 'Characters', path: '/world/characters', selected: 'character' },
  type: { title: 'Background types', path: '/world/characters', selected: 'character' },
  map: { title: 'On maps (people, things, doors)', path: '/world/view', selected: 'map' },
  shop: { title: 'Shops', path: '/database/shops', selected: 'shop' },
  quest: { title: 'Quests', path: '/world/quests', selected: 'quest' },
  memory: { title: 'Memory (meters, situations)', path: '/world/memory' },
  group: { title: 'Wild Pokémon groups', path: '/database/groups', selected: 'group' },
};

/** Goes to the page of something, and there to the line, stage, person or entry */
export const useOpenUsage = () => {
  const [, setState] = useGlobalState();
  const navigate = useNavigate();
  return ({ source, name, line, node, thing, uid, block, zone }: Pick<MemoryUse, 'source' | 'name' | keyof UsagePart>) => {
    const { selected, path } = USAGE_SOURCES[source];
    if (selected) setState((current) => ({ ...current, selectedDataIdentifier: { ...current.selectedDataIdentifier, [selected]: source === 'type' ? `@${name}` : name } }));
    navigate(path, { state: { open: { name, line, node, thing, uid, block, ...(zone && { id: zoneId('a', name, zone) }) } } });
  };
};

/** What a page is asked to open; `name`: of what (the selection of the project may arrive only after the page) */
export type OpenRequest = UsagePart & { name?: string; /** something on the map by its id there ("c:tomas:p2") */ id?: string };
/** On the page itself: what it was asked to open, once per visit */
export const useOpenRequest = (open: (part: OpenRequest) => void) => {
  const { state, key } = useLocation() as { state: { open?: OpenRequest } | null; key: string };
  useEffect(() => {
    if (state?.open) open(state.open);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
};
