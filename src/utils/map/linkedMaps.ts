import type { StudioMap } from '@modelEntities/map';
import type { ProjectData } from '@src/GlobalStateProvider';
import type { MapSize, Tile } from './mapEdits';
import { mapSize } from './mapGround';
import { neighbours } from './mapThings';
import { Ground, groundOf } from './paths';

// Maps that lie side by side are one place in the game (Habitat H5.3c.1): people near the border of the next map are on this one too, with tiles that go on
// beyond its edge, and somebody can walk over the border. The rules are those of World::Places.near_border? and World::Paths (810, 817); compared with the
// game in custom/tests/world/world_linked_maps_test.rb.

type Project = Pick<ProjectData, 'maps' | 'mapLinks'>;
/** Tiles beyond the border a way can use (World::Paths::BEYOND) */
const BEYOND = 12;
/** What the game shows of the next map (maplinkerOffset of the project) */
export const STRIP: Tile = { x: 10, y: 7 };

const grounds = new WeakMap<Ground, { key: string; parts: (Ground | undefined)[]; made: Ground }>();
/** The ground for whoever may walk over the border: everybody but the player, who would load the next map */
export const groundAround = (project: Project, map: StudioMap): Ground | undefined => {
  const own = groundOf(map);
  const around = own ? neighbours(project as ProjectData, map) : [];
  if (!own || !around.length) return own;
  const parts = around.map((other) => groundOf(other.map));
  const key = around.map(({ rect }) => `${rect.x},${rect.y},${rect.w},${rect.h}`).join(' ');
  const known = grounds.get(own);
  if (known?.key === key && known.parts.every((part, i) => part === parts[i])) return known.made;
  const made = own.with(around.flatMap(({ rect }, i) => { const ground = parts[i]; return ground ? [{ ground, x: rect.x, y: rect.y }] : []; }), BEYOND);
  grounds.set(own, { key, parts, made });
  return made;
};

export const isInside = ({ width, height }: MapSize, { x, y }: Tile) => x >= 0 && y >= 0 && x < width && y < height;
/** Which map a tile is really on, and where there. Beyond the edge with nothing beside it: the map itself */
export const tileOnMap = (project: Project, map: StudioMap, { x, y }: Tile): Tile & { map: StudioMap } => {
  const other = isInside(mapSize(map), { x, y }) ? undefined : neighbours(project as ProjectData, map).find(({ rect }) => isInside({ width: rect.w, height: rect.h }, { x: x - rect.x, y: y - rect.y }));
  return other ? { map: other.map, x: x - other.rect.x, y: y - other.rect.y } : { map, x, y };
};
/** A tile of some map as it is seen from another; undefined: they do not lie side by side */
export const tileSeenFrom = (project: Project, map: StudioMap, at: Tile & { map: number }): Tile | undefined => {
  if (at.map === map.id) return { x: at.x, y: at.y };
  const near = neighbours(project as ProjectData, map).find((other) => other.map.id === at.map);
  return near && { x: at.x + near.rect.x, y: at.y + near.rect.y };
};

/** Is a tile of the next map so near to the border that the game has its people here? (World::Places.near_border?) */
export const nearBorder = ({ side, map }: ReturnType<typeof neighbours>[number], { x, y }: Tile, strip: Tile = STRIP) => {
  const { width, height } = mapSize(map);
  if (side === 'north') return y >= height - strip.y - 2 && y < height;
  if (side === 'south') return y >= 0 && y <= strip.y + 1;
  if (side === 'east') return x >= 0 && x <= strip.x + 1;
  return x >= width - strip.x - 2 && x < width;
};
