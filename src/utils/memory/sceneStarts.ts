import type { ProjectData } from '@src/GlobalStateProvider';
import { zoneSubject } from '@modelEntities/eventPlacements';
import type { StudioCheckpointPlace } from '@modelEntities/checkpoint';
import type { StudioMap } from '@modelEntities/map';
import type { StudioCondition } from '@modelEntities/worldLogic';
import { isSituation, situationWhen, type StudioStateGroup } from '@modelEntities/worldState';
import { isWall, mapSize } from '@utils/map/mapGround';

// Scenes that nobody has to talk for (Habitat H5.3): they start when the player walks into a spot or area, or comes to a map. Each is an
// ordinary situation of Memory with a scene; the card of an area and the page of a scene show it as one short sentence.

/** Where the player has to be */
export type StartWhere = { kind: 'inside'; place: string } | { kind: 'map'; map: number };
export type SceneStart = {
  uid: number;
  name: string;
  scene: string;
  every: boolean;
  /** undefined: it starts for another reason; `when` says which */
  where?: StartWhere;
  /** what else has to be true */
  only: StudioCondition | null;
  when: StudioCondition;
};

const whereOf = (condition: StudioCondition): StartWhere | undefined => {
  if (!('kind' in condition)) return undefined;
  if (condition.kind === 'inside') return { kind: 'inside', place: condition.place };
  return condition.kind === 'map' && condition.maps.length === 1 ? { kind: 'map', map: condition.maps[0] } : undefined;
};
const askWhere = (where: StartWhere): StudioCondition => (where.kind === 'inside' ? { kind: 'inside', place: where.place } : { kind: 'map', maps: [where.map] });

/** "The player is in …, and …" */
export const startWhen = (where: StartWhere, only: StudioCondition | null): StudioCondition => ({ all: [askWhere(where), ...(only ? [only] : [])] });

/** A When taken apart again, also one that was written on the Memory page */
export const readStart = (when: StudioCondition): Pick<SceneStart, 'where' | 'only'> => {
  const parts = 'all' in when ? when.all : [when];
  const at = parts.findIndex((part) => whereOf(part));
  if (at < 0) return { only: when };
  const rest = parts.filter((_, i) => i !== at);
  return { where: whereOf(parts[at]), only: !rest.length ? null : rest.length === 1 ? rest[0] : { all: rest } };
};

/** Every situation that plays a scene */
export const sceneStarts = (groups: Record<string, StudioStateGroup> | undefined): SceneStart[] =>
  Object.values(groups ?? {}).flatMap(({ entries }) =>
    entries.flatMap((entry) => {
      if (!isSituation(entry) || !entry.scene) return [];
      const when = situationWhen(entry);
      return [{ uid: entry.uid, name: entry.label || entry.key, scene: entry.scene, every: entry.repeat === 'every', when, ...readStart(when) }];
    }),
  );

/** Folder of Memory for situations made on the card of an area and on the page of a scene */
export const STARTS_FOLDER = 'scene_starts';
/** Situations that are there for nothing but to start one of these scenes: they go along with it (P2). askedElsewhere: does anything else ask about it? */
export const ownStarts = (groups: Record<string, StudioStateGroup> | undefined, scenes: string[], askedElsewhere: (uid: number) => boolean): number[] =>
  Object.values(groups ?? {})
    .filter(({ path, dbSymbol }) => (path || dbSymbol) === STARTS_FOLDER)
    .flatMap(({ entries }) => entries)
    .filter((entry) => isSituation(entry) && !!entry.scene && scenes.includes(entry.scene) && !entry.then?.length && !askedElsewhere(entry.uid))
    .map(({ uid }) => uid);

type Data = Partial<Pick<ProjectData, 'maps' | 'eventPlacements' | 'worldStates'>>;

/** The tiles of a spot or area */
export const tilesOfPlace = (data: Data, place: string): { map: number; tiles: { x: number; y: number }[] } | undefined => {
  const file = Object.values(data.eventPlacements ?? {}).find(({ dbSymbol }) => place.startsWith(`${dbSymbol}.`));
  const spot = file?.spots.find(({ key }) => zoneSubject(file.dbSymbol, key) === place);
  if (file && spot) return { map: file.mapId, tiles: [{ x: spot.x, y: spot.y }] };
  const area = file?.areas.find(({ key }) => zoneSubject(file.dbSymbol, key) === place);
  if (!file || !area) return undefined;
  const tiles = new Map(area.rects.flatMap((rect) => Array.from({ length: rect.w * rect.h }, (_, i) => ({ x: rect.x + (i % rect.w), y: rect.y + Math.floor(i / rect.w) }))).map((tile) => [`${tile.x},${tile.y}`, tile]));
  return { map: file.mapId, tiles: [...tiles.values()] };
};
/** Does a scene start by itself for a player on this tile? Then nobody was talked to */
export const startsAlone = (data: Data, scene: string, at: { map: number; x: number; y: number }) =>
  sceneStarts(data.worldStates).some(({ scene: name, where }) => {
    if (name !== scene || !where) return false;
    if (where.kind === 'map') return where.map === at.map;
    const place = tilesOfPlace(data, where.place);
    return place?.map === at.map && place.tiles.some(({ x, y }) => x === at.x && y === at.y);
  });

/** The map and tile of a start: for an area the free tile nearest to its middle */
export const placeOfStart = (data: Data, where: StartWhere): StudioCheckpointPlace | undefined => {
  if (where.kind === 'map') return undefined;
  const file = Object.values(data.eventPlacements ?? {}).find(({ dbSymbol }) => where.place.startsWith(`${dbSymbol}.`));
  if (!file) return undefined;
  const map = Object.values(data.maps ?? {}).find(({ id }) => id === file.mapId);
  const spot = file.spots.find(({ key }) => zoneSubject(file.dbSymbol, key) === where.place);
  if (spot) return { map: file.mapId, x: spot.x, y: spot.y, direction: spot.direction };
  const area = file.areas.find(({ key }) => zoneSubject(file.dbSymbol, key) === where.place);
  const tile = area && middle(map, area.rects);
  return tile && { map: file.mapId, ...tile, direction: 2 };
};
const middle = (map: StudioMap | undefined, rects: { x: number; y: number; w: number; h: number }[]) => {
  const { width, height } = mapSize(map);
  const [first] = rects;
  const x = first.x + (first.w - 1) / 2;
  const y = first.y + (first.h - 1) / 2;
  const tiles = rects.flatMap((rect) => Array.from({ length: rect.w * rect.h }, (_, i) => ({ x: rect.x + (i % rect.w), y: rect.y + Math.floor(i / rect.w) })));
  const free = tiles.filter((tile) => tile.x < width && tile.y < height && !isWall(map, tile.x, tile.y));
  return (free.length ? free : tiles).reduce((best, tile) => (Math.hypot(tile.x - x, tile.y - y) < Math.hypot(best.x - x, best.y - y) ? tile : best));
};

/** The map a scene is played on, when all that starts it by place is on one map; undefined: not known */
export const mapOfScene = (data: Data, scene: string): number | undefined => {
  const maps = new Set(
    sceneStarts(data.worldStates)
      .filter((start) => start.scene === scene && start.where)
      .map(({ where }) => (where?.kind === 'map' ? where.map : where && placeOfStart(data, where)?.map)),
  );
  return maps.size === 1 ? [...maps][0] : undefined;
};
