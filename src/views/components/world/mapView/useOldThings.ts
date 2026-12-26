import { useEffect, useMemo, useState } from 'react';
import type { StudioMap } from '@modelEntities/map';
import { useGlobalState } from '@src/GlobalStateProvider';
import type { RMXPEvent } from '@utils/events/types';
import type { OldThing } from '@utils/map/mapThings';

type StoryNpc = { name?: string; x?: number; y?: number; graphic?: string; dir?: string; event?: string };
const DIRECTIONS: Record<string, number> = { down: 2, left: 4, right: 6, up: 8 };

const rmxpThing = (event: RMXPEvent): OldThing => {
  const page = event.pages[0];
  const pages = event.pages.length;
  return {
    id: `r:${event.id}`, kind: 'old', from: 'rmxp', name: event.name || `Event ${event.id}`, x: event.x, y: event.y, direction: page?.graphic.direction || 2,
    sprite: page?.graphic.characterName ?? '', about: `RPG Maker event ${event.id}, ${pages} page${pages === 1 ? '' : 's'}`,
  };
};

/** RPG Maker events of the map and people placed from Story events, read once per map; they are changed in their own editors */
export const useOldThings = (map: StudioMap): OldThing[] => {
  const [{ projectPath }] = useGlobalState();
  const [rmxp, setRmxp] = useState<{ map: number; list: OldThing[] }>({ map: -1, list: [] });
  const [story, setStory] = useState<Record<string, StoryNpc[]>>({});
  useEffect(() => {
    if (!projectPath || !window.api.readRMXPEvents) return undefined;
    // a map without a .rxdata file simply has none
    return window.api.readRMXPEvents({ projectPath, mapId: map.id }, ({ rmxpEvents }) => setRmxp({ map: map.id, list: rmxpEvents.map(rmxpThing) }), () => setRmxp({ map: map.id, list: [] }));
  }, [projectPath, map.id, map.mtime]);
  useEffect(() => {
    if (!projectPath || !window.api.worldStateImportSources) return undefined;
    return window.api.worldStateImportSources({ projectPath }, (result) => {
      try {
        setStory((JSON.parse(result.storyEvents || '{}') as { npcs?: Record<string, StoryNpc[]> }).npcs ?? {});
      } catch {
        setStory({});
      }
    }, () => setStory({}));
  }, [projectPath]);
  return useMemo(
    () => [
      ...(rmxp.map === map.id ? rmxp.list : []),
      ...(story[map.id] ?? []).map((npc, i): OldThing => ({
        id: `n:${i}`, kind: 'old', from: 'story', name: npc.name || `NPC ${i + 1}`, x: npc.x ?? 0, y: npc.y ?? 0, direction: DIRECTIONS[npc.dir ?? ''] ?? 2, sprite: npc.graphic ?? '',
        about: npc.event ? `Story events person, runs ${npc.event}` : 'Story events person',
      })),
    ],
    [rmxp, story, map.id],
  );
};
