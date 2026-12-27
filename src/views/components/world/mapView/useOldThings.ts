import { useEffect, useMemo, useState } from 'react';
import type { StudioMap } from '@modelEntities/map';
import { useGlobalState } from '@src/GlobalStateProvider';
import type { RMXPEvent } from '@utils/events/types';
import type { OldThing } from '@utils/map/mapThings';

const rmxpThing = (event: RMXPEvent): OldThing => {
  const page = event.pages[0];
  const pages = event.pages.length;
  return {
    id: `r:${event.id}`, kind: 'old', name: event.name || `Event ${event.id}`, x: event.x, y: event.y, direction: page?.graphic.direction || 2,
    sprite: page?.graphic.characterName ?? '', about: `RPG Maker event ${event.id}, ${pages} page${pages === 1 ? '' : 's'}`,
  };
};

/** RPG Maker events of the map, read once per map; they are changed in their own editor */
export const useOldThings = (map: StudioMap): OldThing[] => {
  const [{ projectPath }] = useGlobalState();
  const [rmxp, setRmxp] = useState<{ map: number; list: OldThing[] }>({ map: -1, list: [] });
  useEffect(() => {
    if (!projectPath || !window.api.readRMXPEvents) return undefined;
    // a map without a .rxdata file simply has none
    return window.api.readRMXPEvents({ projectPath, mapId: map.id }, ({ rmxpEvents }) => setRmxp({ map: map.id, list: rmxpEvents.map(rmxpThing) }), () => setRmxp({ map: map.id, list: [] }));
  }, [projectPath, map.id, map.mtime]);
  return useMemo(() => (rmxp.map === map.id ? rmxp.list : []), [rmxp, map.id]);
};
