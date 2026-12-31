import { thingKind } from '@modelEntities/eventPlacements';
import { jobOf } from '@modelEntities/job';
import type { StudioCharacterPlace } from '@modelEntities/characterPlace';
import type { StudioMap } from '@modelEntities/map';
import type { StudioMapLink, StudioMapLinkCardinal } from '@modelEntities/mapLink';
import type { ProjectData } from '@src/GlobalStateProvider';
import type { WorldLogicData } from '@components/worldLogic/worldLogicData';
import { withSpot, type Tile } from './mapEdits';
import { arrivalOf } from './mapJobs';
import { BY, groundOf, isBridge, isLedge, isWater, type Direction, type Ground } from './paths';

// The way from a place on one map to a place on another (Habitat H3.3): through which doors, over which borders. The same search as World::Ways::Network in
// the PSDK fork (825), so what the card says is what they do: change both; custom/tests/world/ways_studio.rb fails when they differ. Not known here: doors
// made in RPG Maker (the game finds them), and doors that are not there at that moment.

export type WayPoint = Tile & { kind: 'door' | 'tile' | 'border' };
/** One map of the way: how they come in (nothing: they are there) and how they leave (nothing: they stay) */
export type WayLeg = { map: number; from?: WayPoint; to?: WayPoint };
type Project = Pick<ProjectData, 'maps' | 'mapLinks' | 'eventPlacements'>;
type At = Tile & { map: number };

/** Maps a way may be longer than the shortest one looks from afar */
const DETOUR = 2;
const LONGEST = 12;
const AROUND: Direction[] = [2, 8, 4, 6];
const SIDES: Record<StudioMapLinkCardinal, Direction> = { north: 8, east: 6, south: 2, west: 4 };

// ---- the parts of a map ------------------------------------------------------------------------------------------------------------------

/** The parts of a map one can walk to and fro in, by number; 0: nobody can stand there */
type Parts = { ground: Ground; at: (x: number, y: number) => number; beside: (tile: Tile) => number };
const partsOfGround = new WeakMap<Ground, Parts>();
export const partsOf = (ground: Ground): Parts => {
  const known = partsOfGround.get(ground);
  if (known) return known;
  const { width, height } = ground;
  const tag = (index: number) => ground.tag(index % width, Math.floor(index / width));
  const stands = Array.from({ length: width * height }, (_, index) => ground.open(index % width, Math.floor(index / width), 0) && !isWater(tag(index)) && !isLedge(tag(index)));
  const open = (index: number, side: Direction) => isBridge(tag(index)) || ground.open(index % width, Math.floor(index / width), side);
  const numbers = new Uint16Array(width * height);
  let number = 0;
  stands.forEach((free, first) => {
    if (!free || numbers[first]) return;
    numbers[first] = ++number;
    const tiles = [first];
    for (let index = tiles.pop(); index !== undefined; index = tiles.pop()) {
      const [x, y] = [index % width, Math.floor(index / width)];
      for (const side of AROUND) {
        const [toX, toY] = [x + BY[side][0], y + BY[side][1]];
        const to = toY * width + toX;
        if (!ground.valid(toX, toY) || numbers[to] || !stands[to] || !open(index, side) || !open(to, (10 - side) as Direction)) continue;
        numbers[to] = number;
        tiles.push(to);
      }
    }
  });
  const at = (x: number, y: number) => (ground.valid(x, y) ? numbers[y * width + x] : 0);
  // somebody behind a counter: the part beside them
  const beside = ({ x, y }: Tile) => at(x, y) || AROUND.map((side) => at(x + BY[side][0], y + BY[side][1])).find(Boolean) || 0;
  const made = { ground, at, beside };
  partsOfGround.set(ground, made);
  return made;
};

// ---- from map to map ------------------------------------------------------------------------------------------------------------------------

type Node = At & { part?: number; count: number; cost: number; from?: WayPoint; before?: Node; by?: WayPoint };

/** What leads where in a project, as it is now */
class Network {
  private readonly byId: Map<number, StudioMap>;
  private readonly links = new Map<number, [StudioMapLinkCardinal, number, number][]>();
  private leads?: Map<number, number[]>;
  private readonly away = new Map<number, Map<number, number>>();
  private readonly routes = new Map<string, WayLeg[] | undefined>();

  constructor(readonly project: Project) {
    this.byId = new Map(Object.values(project.maps ?? {}).map((map) => [map.id, map]));
    Object.values(project.mapLinks ?? {}).forEach((link: StudioMapLink) => {
      const sides: [StudioMapLinkCardinal, StudioMapLink['northMaps']][] = [['north', link.northMaps], ['east', link.eastMaps], ['south', link.southMaps], ['west', link.westMaps]];
      const known = this.links.get(link.mapId) ?? [];
      this.links.set(link.mapId, [...known, ...sides.flatMap(([side, list]) => list.filter(({ mapId }) => mapId).map(({ mapId, offset }): [StudioMapLinkCardinal, number, number] => [side, mapId, offset]))]);
    });
  }

  private parts(map: number) {
    const ground = groundOf(this.byId.get(map));
    return ground && partsOf(ground);
  }
  /** Was the ground of this map ever read from Tiled? Otherwise nothing can be said about ways over it */
  knows(map: number) {
    return !!this.parts(map);
  }
  private doors(map: number) {
    const file = this.project.eventPlacements?.[this.byId.get(map)?.dbSymbol ?? ''];
    return (file?.placements ?? []).flatMap((placement) => {
      const to = thingKind(placement) === 'door' ? jobOf(placement.behaviours, 'door')?.to : undefined;
      const arrival = to ? arrivalOf(this.project as ProjectData, to) : undefined;
      return to && arrival ? [{ x: placement.x, y: placement.y, direction: placement.direction, map: arrival.map.id, to: { x: arrival.x, y: arrival.y }, pair: !!to.door }] : [];
    });
  }

  /** Maps from which one gets to a map, and over how many doors and borders */
  private distances(map: number) {
    const known = this.away.get(map);
    if (known) return known;
    if (!this.leads) {
      const leads = new Map<number, number[]>();
      const add = (to: number, from: number) => !leads.get(to)?.includes(from) && leads.set(to, [...(leads.get(to) ?? []), from]);
      Object.values(this.project.eventPlacements ?? {}).forEach((file) => file.placements.forEach((placement) => {
        const to = thingKind(placement) === 'door' ? jobOf(placement.behaviours, 'door')?.to : undefined;
        if (to && to.map !== file.mapId) add(to.map, file.mapId);
      }));
      this.links.forEach((list, id) => list.forEach(([, other]) => add(other, id)));
      this.leads = leads;
    }
    const found = new Map([[map, 0]]);
    const queue = [map];
    for (let at = queue.shift(); at !== undefined; at = queue.shift())
      for (const before of this.leads.get(at) ?? []) {
        if (found.has(before)) continue;
        found.set(before, (found.get(at) ?? 0) + 1);
        queue.push(before);
      }
    this.away.set(map, found);
    return found;
  }

  private front(parts: Parts, door: { x: number; y: number; direction: number }): Tile | undefined {
    for (const side of [door.direction as Direction, ...AROUND]) {
      const by = BY[side];
      if (by && parts.at(door.x + by[0], door.y + by[1])) return { x: door.x + by[0], y: door.y + by[1] };
    }
    return parts.at(door.x, door.y) ? { x: door.x, y: door.y } : undefined;
  }

  private exits(node: Node): Node[] {
    const here = this.parts(node.map);
    if (!here) return [];
    const follow = (map: number, to: Tile, at: Tile, from: WayPoint, by: WayPoint, part?: number): Node => ({ map, ...to, part, count: node.count + 1, cost: node.cost + Math.abs(at.x - node.x) + Math.abs(at.y - node.y) + 1, from, before: node, by });
    const doors = this.doors(node.map).flatMap((door) => {
      const front = this.front(here, door);
      return front && here.at(front.x, front.y) === node.part ? [follow(door.map, door.to, front, { kind: door.pair ? 'door' : 'tile', ...door.to }, { kind: 'door', ...front })] : [];
    });
    const borders = (this.links.get(node.map) ?? []).flatMap(([side, map, offset]) => {
      const there = this.parts(map);
      if (!there) return [];
      const [mine, other] = [here.ground, there.ground];
      const tiles = side === 'north' || side === 'south'
        ? Array.from({ length: mine.width }, (_, x) => ({ at: { x, y: side === 'north' ? 0 : mine.height - 1 }, to: { x: x - offset, y: side === 'north' ? other.height - 1 : 0 } }))
        : Array.from({ length: mine.height }, (_, y) => ({ at: { x: side === 'east' ? mine.width - 1 : 0, y }, to: { x: side === 'east' ? 0 : other.width - 1, y: y - offset } }));
      const nearest = new Map<number, { far: number; at: Tile; to: Tile }>();
      tiles.forEach(({ at, to }) => {
        const part = there.at(to.x, to.y);
        if (here.at(at.x, at.y) !== node.part || !part || !this.passes(mine, at, SIDES[side]) || !this.passes(other, to, (10 - SIDES[side]) as Direction)) return;
        const far = Math.abs(at.x - node.x) + Math.abs(at.y - node.y);
        const known = nearest.get(part);
        if (!known || far < known.far) nearest.set(part, { far, at, to });
      });
      return [...nearest].map(([part, { at, to }]) => follow(map, to, at, { kind: 'border', ...to }, { kind: 'border', ...at }, part));
    });
    return [...doors, ...borders];
  }
  private passes(ground: Ground, { x, y }: Tile, side: Direction) {
    return isBridge(ground.tag(x, y)) || ground.open(x, y, side);
  }

  /** @returns undefined: there is no way (that Studio knows) */
  route(from: At, to: At): WayLeg[] | undefined {
    const key = [from.map, from.x, from.y, to.map, to.x, to.y].join();
    if (!this.routes.has(key)) this.routes.set(key, this.search(from, to));
    return this.routes.get(key);
  }
  private search(from: At, to: At): WayLeg[] | undefined {
    const goal = this.parts(to.map)?.beside(to);
    const start = this.parts(from.map)?.beside(from);
    const away = this.distances(to.map);
    const shortest = away.get(from.map);
    if (!goal || !start || shortest === undefined) return undefined;
    const reach = Math.min(shortest + DETOUR, LONGEST);
    const open: Node[] = [{ map: from.map, x: from.x, y: from.y, part: start, count: 0, cost: 0 }];
    const closed = new Set<string>();
    while (open.length) {
      const rank = (node: Node) => node.count + (away.get(node.map) ?? 0);
      let best = 0;
      open.forEach((node, i) => { if (rank(node) < rank(open[best]) || (rank(node) === rank(open[best]) && node.cost < open[best].cost)) best = i; });
      const [node] = open.splice(best, 1);
      node.part ??= this.parts(node.map)?.beside(node);
      const name = `${node.map} ${node.part}`;
      if (!node.part || closed.has(name)) continue;
      closed.add(name);
      if (node.map === to.map && node.part === goal) return this.legs(node);
      this.exits(node).forEach((next) => {
        const ahead = away.get(next.map);
        if (ahead !== undefined && next.count + ahead <= reach) open.push(next);
      });
    }
    return undefined;
  }
  private legs(end: Node): WayLeg[] {
    const legs: WayLeg[] = [];
    let leaves: WayPoint | undefined;
    for (let node: Node | undefined = end; node; node = node.before) {
      legs.unshift({ map: node.map, ...(node.from && { from: node.from }), ...(leaves && { to: leaves }) });
      leaves = node.by;
    }
    return legs;
  }
}

let last: Network | undefined;
const networkOf = (project: Project) => {
  const same = last && (['maps', 'mapLinks', 'eventPlacements'] as const).every((part) => last?.project[part] === project[part]);
  return same && last ? last : (last = new Network(project));
};
/** The way between two tiles, over as few maps as possible */
export const wayBetween = (project: Project, from: At, to: At) => networkOf(project).route(from, to);

// ---- for the card of a place ----------------------------------------------------------------------------------------------------------------

const tileOf = (project: Project, place: StudioCharacterPlace): At => {
  const map = Object.values(project.maps ?? {}).find(({ id }) => id === place.map);
  const { x, y } = withSpot(place, map && project.eventPlacements?.[map.dbSymbol]);
  return { map: place.map, x, y };
};
export type WayHere = { from: StudioCharacterPlace; /** undefined: no way is known */ legs?: WayLeg[] };
/** How somebody comes to a place from their places on other maps, one for each of those maps */
export const waysHere = (project: Project, places: StudioCharacterPlace[], place: StudioCharacterPlace): WayHere[] => {
  const network = networkOf(project);
  if (!network.knows(place.map)) return [];
  const to = tileOf(project, place);
  return places
    .filter((other, i) => other.map !== place.map && places.findIndex(({ map }) => map === other.map) === i && network.knows(other.map))
    .map((from) => ({ from, legs: network.route(tileOf(project, from), to) }));
};
/** "door › Town › door" */
export const wayWords = (legs: WayLeg[], data: Pick<WorldLogicData, 'mapName'>) =>
  legs.slice(0, -1).map(({ to }, i) => `${to?.kind === 'border' ? 'border' : 'door'}${i < legs.length - 2 ? ` › ${data.mapName(legs[i + 1].map)}` : ''}`).join(' › ');
