import type { StudioActivity, StudioRound, StudioRoundStop } from '@modelEntities/activity';
import type { StudioEventPlacements } from '@modelEntities/eventPlacements';
import type { StudioMap } from '@modelEntities/map';
import type { ProjectData } from '@src/GlobalStateProvider';
import { groundAround } from './linkedMaps';
import { withSpot, type Tile } from './mapEdits';
import { isDoer, type CharacterThing, type EventThing, type MapThing, type PersonThing } from './mapThings';
import { waysHere } from './ways';
import { findWay, type Direction, type Ground, type Step } from './paths';

// What people do where they are, on the map (Habitat H3.1): the tiles of a round and the ways between them, room for a stroll. The same rules as
// World::Routines in the PSDK fork (823); custom/tests/world/routines_studio.rb plays what Studio saved.

type Doer = PersonThing | EventThing | CharacterThing;
export const activityOf = (thing: MapThing | undefined): StudioActivity | undefined => (!isDoer(thing) ? undefined : thing.kind === 'character' ? thing.place.activity : thing.placement.activity);

type Place = Tile & { direction: number };
const sideOf = (direction: number): Direction => ([2, 4, 6, 8] as const).find((side) => side === direction) ?? 2;
/** Tile and side of a stop: their own place, a spot, or where it was put. Side 0: as they came */
export const stopTile = (stop: StudioRoundStop, home: Place, file: StudioEventPlacements | undefined): Tile & { direction: number } => {
  if (stop.home) return { x: home.x, y: home.y, direction: home.direction };
  const spot = stop.spot ? file?.spots.find(({ key }) => key === stop.spot) : undefined;
  return { x: spot?.x ?? stop.x, y: spot?.y ?? stop.y, direction: stop.direction };
};

export type RoundLeg = { from: number; to: number; /** undefined: no way */ way?: Step[] };
/** The ways between the stops of a round, as the game finds them when nobody stands about. After the last one: only when it begins again */
export const roundLegs = (ground: Ground | undefined, round: StudioRound, home: Place, file: StudioEventPlacements | undefined): RoundLeg[] => {
  const tiles = round.stops.map((stop) => stopTile(stop, home, file));
  const pairs = tiles.slice(1).map((_, i) => [i, i + 1]);
  if (round.order === 'again' && tiles.length > 2) pairs.push([tiles.length - 1, 0]);
  return pairs.map(([from, to]) => {
    if (!ground) return { from, to, way: [] };
    const start = { ...tiles[from], direction: sideOf(tiles[from].direction) };
    return { from, to, way: findWay(ground, start, [tiles[to]])?.steps };
  });
};
export const legsOf = (projectData: ProjectData, map: StudioMap, thing: MapThing | undefined): RoundLeg[] => {
  const activity = activityOf(thing);
  return thing && activity?.kind === 'round' ? roundLegs(groundAround(projectData, map), activity, thing, projectData.eventPlacements?.[map.dbSymbol]) : [];
};

/** Tiles of a stroll near their place: a square around it, cut off at the edge of the map */
export const strollSquare = (within: number, home: Tile, size: { width: number; height: number }) => {
  const [x, y] = [Math.max(0, home.x - within), Math.max(0, home.y - within)];
  return { x, y, w: Math.min(size.width - 1, home.x + within) - x + 1, h: Math.min(size.height - 1, home.y + within) - y + 1 };
};
const AROUND: Tile[] = [{ x: 0, y: 1 }, { x: -1, y: 0 }, { x: 1, y: 0 }, { x: 0, y: -1 }];
/** Where they may stop on a stroll: not in front of a door, not in a passage one tile wide */
export const strollTiles = (ground: Ground, rects: { x: number; y: number; w: number; h: number }[], doors: Tile[]): Tile[] => {
  const kept = new Set(doors.flatMap((door) => [door, ...AROUND.map((by) => ({ x: door.x + by.x, y: door.y + by.y }))]).map(({ x, y }) => `${x},${y}`));
  const free = (x: number, y: number) => ground.valid(x, y) && ground.stands(x, y);
  return rects.flatMap((rect) =>
    Array.from({ length: rect.w * rect.h }, (_, i) => ({ x: rect.x + (i % rect.w), y: rect.y + Math.floor(i / rect.w) })).filter(
      ({ x, y }) => free(x, y) && !kept.has(`${x},${y}`) && (free(x - 1, y) || free(x + 1, y)) && (free(x, y - 1) || free(x, y + 1)),
    ),
  );
};

/** What of an activity would not work here */
export const activityProblems = (projectData: ProjectData, map: StudioMap, thing: Doer, things: MapThing[], add: (text: string, level?: 'warning' | 'info') => void) => {
  const activity = activityOf(thing);
  if (!activity) return;
  const file = projectData.eventPlacements?.[map.dbSymbol];
  const jobs = thing.kind === 'character' ? thing.character.behaviours : thing.placement.behaviours;
  if (activity.kind !== 'pose' && jobs.some((job) => job.kind === 'blocks' && (thing.kind !== 'character' || !job.place || job.place === thing.place.key)))
    add('Blocks the path and walks about: the way is free while they are away from it.');
  if (activity.kind === 'pose') {
    if (!activity.pose.picture) add('Holds a pose without a picture: they stand.');
    return;
  }
  const ground = groundAround(projectData, map);
  if (activity.kind === 'stroll') {
    const area = file?.areas.find(({ key }) => key === activity.area);
    if (activity.area && !area) add(`The area they stroll in was deleted: they stay within ${activity.within} tiles of their place.`, 'info');
    const doors = things.filter(({ kind }) => kind === 'door');
    if (ground && !strollTiles(ground, area?.rects ?? [strollSquare(activity.within, thing, ground)], doors).length) add('No room to stroll there: every tile is a wall, in front of a door, or in a passage one tile wide.');
    if (ground && area && !findWay(ground, { x: thing.x, y: thing.y, direction: 2 }, strollTiles(ground, area.rects, doors))) add(`No way from their place to “${area.name}”, where they should stroll.`);
    return;
  }
  if (activity.stops.length < 2) add('Goes round with only one stop: add another on the map.');
  activity.stops.forEach((stop, i) => {
    if (stop.spot && !file?.spots.some(({ key }) => key === stop.spot)) add(`The spot of stop ${i + 1} was deleted: the stop is on the tile it had when it was picked.`, 'info');
    if (stop.pose && !stop.pose.picture) add(`Stop ${i + 1} has a pose without a picture: they stand there.`);
  });
  const closed = new Set(roundLegs(ground, activity, thing, file).filter(({ way }) => !way).map(({ to }) => to || activity.stops.length - 1));
  closed.forEach((at) => add(`No way to stop ${at + 1}: they leave it out.`));
};

/** Can they walk to a place from the other ones they have on this map? (else they are put there when nobody looks) */
export const placeProblems = (projectData: ProjectData, map: StudioMap, { character, place, ...at }: CharacterThing, mapName: (id: number) => string, add: (text: string, level?: 'warning' | 'info') => void) => {
  const spots = projectData.eventPlacements?.[map.dbSymbol]?.spots ?? [];
  if (place.by && !spots.some(({ key }) => key === place.by)) add('The spot by which they come here was deleted: they use doors and borders.', 'info');
  if (place.comes === 'unseen') return;
  const lost = place.by && spots.some(({ key }) => key === place.by) ? undefined : waysHere(projectData, character.places, place).find(({ legs }) => !legs);
  if (lost) add(`No door and no border leads here from their place on ${mapName(lost.from.map)}: they walk out of the picture there and into it here. A door of the map view, or “Goes and comes by” a spot, shows them the way.`, 'info');
  const ground = groundAround(projectData, map);
  if (!ground) return;
  const file = projectData.eventPlacements?.[map.dbSymbol];
  const others = character.places.filter((other) => other.map === map.id && other.key !== place.key).map((other) => withSpot(other, file));
  const from = others.find((other) => (other.x !== at.x || other.y !== at.y) && !findWay(ground, other, [{ x: at.x, y: at.y }]));
  if (from) add(`No way here from their place at x ${from.x} y ${from.y}: they come when nobody looks.`, 'info');
};
