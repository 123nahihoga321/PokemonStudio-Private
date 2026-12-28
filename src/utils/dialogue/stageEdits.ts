import type { StudioConversationBlock, StudioPersonTarget, StudioPlaceTarget, StudioWalkBlock } from '@modelEntities/conversation';
import type { ProjectData } from '@src/GlobalStateProvider';
import type { StudioMap } from '@modelEntities/map';
import type { Tile } from '@utils/map/mapEdits';
import { createBlock, listAt, locate, type ConversationIds, type Place } from './blockTree';
import type { StageWay } from './stageMoments';

// What the mouse writes into a scene on the stage (Habitat H5.3). Each is an ordinary step, the same as one of the "/" menu.

type Via = NonNullable<StudioWalkBlock['via']>;
/** A tile of a map; the spot on it when there is one, so the step follows the spot when it is moved */
export const placeTarget = ({ eventPlacements }: Pick<ProjectData, 'eventPlacements'>, map: StudioMap, { x, y }: Tile): StudioPlaceTarget => {
  const spot = eventPlacements?.[map.dbSymbol]?.spots.find((one) => one.x === x && one.y === y);
  return { kind: 'place', at: { map: map.id, x, y, direction: 0, door: 0, spot: spot?.key ?? '' } };
};
export const personTarget = (who: string, side: StudioPersonTarget['side'] = 'any'): StudioPersonTarget => ({ kind: 'person', who, side });

type Kind = StudioConversationBlock['kind'];
export const newStep = <K extends Kind>(kind: K, patch: Partial<Extract<StudioConversationBlock, { kind: K }>>) => (ids: ConversationIds): StudioConversationBlock[] => [{ ...createBlock(kind, ids, ''), ...patch } as StudioConversationBlock];

/** Where a new step goes: behind the chosen ones, first in the chosen answer, else at the beginning */
export const placeBehind = (blocks: StudioConversationBlock[], chosen: { ids: string[]; path?: number } | undefined): Place => {
  if (!chosen) return { list: null, after: null };
  if (chosen.path !== undefined) return { list: { block: chosen.ids[0], path: chosen.path }, after: null };
  const at = locate(blocks, chosen.ids[chosen.ids.length - 1]);
  if (at) return { list: at.list, after: at.items[at.index].id };
  // an empty line that is not in the scene yet: at the end
  return { list: null, after: listAt(blocks, null)?.slice(-1)[0]?.id ?? null };
};

/** Where on the way each bend is; bends nobody gets to are left out */
export const bendsOf = (via: Via, { steps }: StageWay): { index: number; step: number; tile: Tile }[] => {
  let from = 0;
  return via.flatMap((tile, index) => {
    const step = steps.findIndex((one, i) => i >= from && one.x === tile.x && one.y === tile.y);
    if (step < 0) return [];
    from = step;
    return [{ index, step, tile }];
  });
};
/** The way pulled over a tile, at one of its steps: a new bend between those before and behind it */
export const bend = (via: Via, way: StageWay, step: number, map: number, { x, y }: Tile): Via => {
  const before = bendsOf(via, way).filter((one) => one.step <= step).pop();
  const at = before ? before.index + 1 : 0;
  return [...via.slice(0, at), { map, x, y }, ...via.slice(at)];
};
export const withoutBend = (via: Via, index: number): Via | undefined => {
  const left = via.filter((_, i) => i !== index);
  return left.length ? left : undefined;
};
