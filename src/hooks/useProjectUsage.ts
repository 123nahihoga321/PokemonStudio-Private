import { useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useGlobalState, type ProjectData } from '@src/GlobalStateProvider';
import { buildQuestUsage, type MemoryUse, type QuestUsage, type QuestUsageIndex, type UsagePart } from '@utils/quests/questUsage';

const INPUTS = ['events', 'conversations', 'characters', 'characterTypes', 'quests', 'eventPlacements', 'shops', 'worldStates', 'groups'] as const;
/** One index for all pages: built when something it reads changed, then kept while going from page to page */
let last: { inputs: unknown[]; index: QuestUsageIndex } | undefined;
const usageOf = (projectData: ProjectData, storyEvents: string) => {
  const inputs = [...INPUTS.map((key) => projectData[key]), storyEvents];
  if (!last || inputs.some((input, i) => input !== last?.inputs[i])) last = { inputs, index: buildQuestUsage(projectData, storyEvents) };
  return last.index;
};
export const useProjectUsage = (storyEvents = ''): QuestUsageIndex => {
  const [{ projectData }] = useGlobalState();
  return usageOf(projectData, storyEvents);
};

type Selected = 'event' | 'conversation' | 'character' | 'map' | 'shop' | 'quest' | 'group';
export const USAGE_SOURCES: Record<QuestUsage['source'], { title: string; path: string; selected?: Selected }> = {
  event: { title: 'Events', path: '/world/events', selected: 'event' },
  conversation: { title: 'Conversations', path: '/world/conversations', selected: 'conversation' },
  character: { title: 'Characters', path: '/world/characters', selected: 'character' },
  type: { title: 'Background types', path: '/world/characters', selected: 'character' },
  map: { title: 'On maps (people, things, doors)', path: '/world/view', selected: 'map' },
  shop: { title: 'Shops', path: '/database/shops', selected: 'shop' },
  quest: { title: 'Quests', path: '/world/quests', selected: 'quest' },
  memory: { title: 'Memory (meters, situations)', path: '/world/memory' },
  group: { title: 'Wild Pokémon groups', path: '/database/groups', selected: 'group' },
  story: { title: 'Story events (older system)', path: '/database/story-events' },
};

/** Goes to the page of something, and there to the line, stage, person or entry */
export const useOpenUsage = () => {
  const [, setState] = useGlobalState();
  const navigate = useNavigate();
  return ({ source, name, line, node, thing, uid }: Pick<MemoryUse, 'source' | 'name' | keyof UsagePart>) => {
    const { selected, path } = USAGE_SOURCES[source];
    if (selected) setState((current) => ({ ...current, selectedDataIdentifier: { ...current.selectedDataIdentifier, [selected]: source === 'type' ? `@${name}` : name } }));
    navigate(path, { state: { open: { line, node, thing, uid } } });
  };
};

/** On the page itself: what it was asked to open, once per visit */
export const useOpenRequest = (open: (part: UsagePart) => void) => {
  const { state, key } = useLocation() as { state: { open?: UsagePart } | null; key: string };
  useEffect(() => {
    if (state?.open) open(state.open);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
};
