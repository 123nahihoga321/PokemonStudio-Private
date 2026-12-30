import type { StudioMap } from '@modelEntities/map';
import type { Tile } from './mapEdits';
import { mapSize } from './mapGround';

// The way someone walks in a scene (Habitat H5.1): the same search, over the same ground, as World::Paths in the PSDK fork
// (4_Systems_817_World_Paths.rb), so what Studio says about a walk is what the game does. Change both or none:
// custom/tests/render/scene_ways.tsx writes grounds and ways, custom/tests/world/paths_checks.rb walks them in the game's code.
// Not known here: people who came by script. Maps that lie beside this one: linkedMaps.ts.

export type Direction = 2 | 4 | 6 | 8;
export type Step = Tile & { direction: Direction };
const DIRECTIONS: Direction[] = [2, 4, 6, 8];
export const BY: Record<Direction, [number, number]> = { 2: [0, 1], 4: [-1, 0], 6: [1, 0], 8: [0, -1] };
/** Longest piece of a way that is made straighter at once */
const REACH = 12;

// ---- the ground ---------------------------------------------------------------------------------------------------------------------------

// System tags (GameData::SystemTags of PSDK)
const tag = (x: number, y: number) => 384 + x + y * 8;
const WATER = new Set([tag(7, 1), tag(5, 2), tag(1, 1), tag(4, 1), tag(3, 1), tag(2, 1)]);
const JUMPS: Record<Direction, number> = { 6: tag(0, 1), 4: tag(0, 2), 2: tag(0, 3), 8: tag(0, 4) };
const LEDGES = new Set(Object.values(JUMPS));
const STAIRS_LEFT = tag(1, 4);
const STAIRS_RIGHT = tag(4, 4);
const SLOPE_LEFT = tag(7, 3);
const SLOPE_RIGHT = tag(7, 4);
const BRIDGE_UP_DOWN = tag(2, 2);
const BRIDGE_SIDEWAYS = tag(4, 2);
const HEIGHTS = [0, 1, 2, 3, 4, 5, 6].map((x) => tag(x, 5));
export const isWater = (one: number) => WATER.has(one);
export const isLedge = (one: number) => LEDGES.has(one);
export const isBridge = (one: number) => one === BRIDGE_UP_DOWN || one === BRIDGE_SIDEWAYS;

type Part = { passage?: number; systemTag?: number; priority?: number };
type Meta = { width: number; height: number; tileByTileId: Part[][]; layerData: number[][] };
type Beside = { ground: Ground; x: number; y: number };
/** One layer of a tile, as the game has it */
type Layer = { passage: number; priority: number; tag: number };
/** How high someone is, and the bridge they are on (its tag, and the tag of the tile in front of it) */
type Height = { z: number; bridge?: [number, number] };

/** Tiles up (-1) or down a step to the side goes on a slope (Game_Character#slope_check_left and _right) */
const slope = (direction: Direction, here: number, front: number) => {
  const [rises, falls] = direction === 4 ? [SLOPE_LEFT, SLOPE_RIGHT] : [SLOPE_RIGHT, SLOPE_LEFT];
  if (here !== rises && front === rises) return 0;
  if (here === rises && front !== rises) return -1;
  return here !== falls && front === falls ? 1 : 0;
};

/** The ground of a map the way Game_Map and Game_Character of PSDK ask about it */
export class Ground {
  readonly width: number;
  readonly height: number;
  private readonly layers: (Layer[] | undefined)[] = [];
  private readonly parts = new Map<number, Layer>();

  /**
   * @param beside grounds of the maps beside this one, and where they begin
   * @param margin how many tiles beyond the edge one can walk; 0: nobody leaves this map
   */
  constructor(private readonly meta: Meta, private readonly beside: Beside[] = [], readonly margin = 0) {
    this.width = meta.width;
    this.height = meta.height;
  }

  valid(x: number, y: number) {
    return x >= 0 && y >= 0 && x < this.width && y < this.height;
  }

  /** The same ground for somebody who can walk over the border */
  with(beside: Beside[], margin: number) {
    return new Ground(this.meta, beside, margin);
  }
  /** A number for each tile one can be on */
  index(x: number, y: number) {
    return (y + this.margin) * (this.width + this.margin * 2) + x + this.margin;
  }
  /** Is it a tile one can be on at all? */
  within(x: number, y: number) {
    return x >= -this.margin && y >= -this.margin && x < this.width + this.margin && y < this.height + this.margin;
  }
  private next(x: number, y: number) {
    return this.beside.find((other) => other.ground.valid(x - other.x, y - other.y));
  }
  /** Is anything known about this tile? */
  knows(x: number, y: number) {
    return this.valid(x, y) || !!this.next(x, y);
  }
  /** Over the border: only straight on, whatever the ground is like (World::Paths::Request#beyond) */
  private over(x: number, y: number, direction: Direction): Tile | undefined {
    const [byX, byY] = BY[direction];
    const to = { x: x + byX, y: y + byY };
    if (!this.margin || !this.within(to.x, to.y)) return undefined;
    // Yuki::MapLinker asks about water as well
    const free = (tile: Tile, side: Direction) => this.open(tile.x, tile.y, side) && (this.valid(tile.x, tile.y) || !WATER.has(this.tag(tile.x, tile.y)));
    return free({ x, y }, direction) && free(to, (10 - direction) as Direction) ? to : undefined;
  }

  /** From the top one down; an empty layer has nothing in it */
  private at(x: number, y: number) {
    const index = y * this.width + x;
    return (this.layers[index] ??= [2, 1, 0].flatMap((layer) => {
      const id = this.meta.layerData[index]?.[layer];
      return id === undefined ? [] : [this.part(id)];
    }));
  }
  private part(id: number) {
    const known = this.parts.get(id);
    if (known) return known;
    const made = { passage: 0, priority: 0, tag: 0 };
    // as Tiled2Rxdata reads them: a part has one of these
    this.meta.tileByTileId[id]?.forEach((part) => {
      if (part.passage !== undefined) made.passage = part.passage;
      else if (part.systemTag !== undefined) made.tag = part.systemTag;
      else if (part.priority !== undefined) made.priority = part.priority;
    });
    this.parts.set(id, made);
    return made;
  }

  /** Game_Map#passable?: can one leave or enter a tile on this side? 0: only whether it is no wall */
  open(x: number, y: number, direction: Direction | 0): boolean {
    if (!this.valid(x, y)) {
      const next = this.next(x, y);
      return !!next && next.ground.open(x - next.x, y - next.y, direction);
    }
    const bit = direction ? 1 << (direction / 2 - 1) : 0;
    for (const { passage, priority } of this.at(x, y)) {
      if (passage & bit || (passage & 15) === 15) return false;
      if (priority === 0) return true;
    }
    return true;
  }
  /** Does one talk across it (Game_Map#counter?)? */
  counter(x: number, y: number) {
    return this.valid(x, y) && this.at(x, y).some(({ passage }) => (passage & 0x80) === 0x80);
  }
  tag(x: number, y: number, skipBridge = false): number {
    if (!this.valid(x, y)) {
      const next = this.next(x, y);
      return next ? next.ground.tag(x - next.x, y - next.y) : 0;
    }
    return this.at(x, y).find((layer) => layer.tag && !(skipBridge && isBridge(layer.tag)))?.tag ?? 0;
  }
  private hasTag(x: number, y: number, wanted: number) {
    const layers = this.valid(x, y) ? this.at(x, y) : [];
    // a bridge that starts behind a tile without a tag looks for "no tag", which every empty layer has
    return layers.some((layer) => layer.tag === wanted) || (!wanted && layers.length > 0 && layers.length < 3);
  }

  /** Game_Character#passable? without people */
  passable(x: number, y: number, direction: Direction, { z, bridge }: Height) {
    const [byX, byY] = BY[direction];
    const [toX, toY] = [x + byX, y + byY];
    if (!this.valid(toX, toY)) return false;
    const top = this.tag(toX, toY);
    if (z > 1 && bridge && !(this.hasTag(toX, toY, bridge[0]) || this.hasTag(toX, toY, bridge[1]) || this.hasTag(x, y, bridge[1]))) return false;
    const onto = z > 1 && top === (byX ? BRIDGE_SIDEWAYS : BRIDGE_UP_DOWN);
    if (!bridge && !onto && !(this.open(x, y, direction) && this.open(toX, toY, (10 - direction) as Direction))) return false;
    return !WATER.has(bridge ? top : this.tag(toX, toY, true));
  }

  /** Where a step leads: to the side also up or down on stairs and slopes. Nothing: no way */
  step(x: number, y: number, direction: Direction, height: Height): Tile | undefined {
    const [byX, byY] = BY[direction];
    if (!this.valid(x, y) || !this.valid(x + byX, y + byY)) return this.over(x, y, direction);
    let up = 0;
    if (byX) {
      const here = this.tag(x, y);
      const front = this.tag(x + byX, y);
      const [climbs, descends] = direction === 4 ? [STAIRS_LEFT, STAIRS_RIGHT] : [STAIRS_RIGHT, STAIRS_LEFT];
      const climb = () => (this.tag(x + byX, y - 1) === climbs ? this.corner(x, y, direction, 8, height) : undefined);
      const descend = () => this.corner(x, y, direction, 2, height);
      // PSDK asks in this order: to the left first the stairs in front, to the right first those one is on
      if (direction === 4 ? front === climbs : front === climbs && here !== descends) return climb();
      if (here === descends) return descend();
      up = slope(direction, here, front);
    }
    return this.passable(x, y + up, direction, height) ? { x: x + byX, y: y + byY + up } : undefined;
  }
  private corner(x: number, y: number, side: Direction, up: 2 | 8, height: Height): Tile | undefined {
    const byX = BY[side][0];
    const byY = BY[up][1];
    const free = (a: number, b: number, direction: Direction) => this.passable(a, b, direction, height);
    return (free(x, y, up) && free(x, y + byY, side)) || (free(x, y, side) && free(x + byX, y, up)) ? { x: x + byX, y: y + byY } : undefined;
  }
  /** Where a jump down a ledge ends, when that is what is in front (move_down and the others of Game_Character) */
  jump(x: number, y: number, direction: Direction): Tile | undefined {
    const [byX, byY] = BY[direction];
    const to = { x: x + byX * 2, y: y + byY * 2 };
    return this.tag(x + byX, y + byY) === JUMPS[direction] && this.open(to.x, to.y, 0) ? to : undefined;
  }
  /** Can someone stay on this tile who walks? */
  stands(x: number, y: number) {
    const here = this.tag(x, y, true);
    return this.open(x, y, 0) && !WATER.has(here) && !LEDGES.has(here);
  }
  /** Height and bridge after a step (bridge_down_check, bridge_left_check and z_bridge_check) */
  after(x: number, y: number, direction: Direction, to: Tile, { z, bridge }: Height): Height {
    const here = this.tag(x, y);
    if (z > 1) {
      const [byX, byY] = BY[direction];
      const front = this.tag(x + byX, y + byY);
      if (!bridge) bridge = front === (byX ? BRIDGE_SIDEWAYS : BRIDGE_UP_DOWN) ? [front, here] : undefined;
      else if (bridge[1] === here) bridge = undefined;
    }
    const now = this.tag(to.x, to.y);
    const height = HEIGHTS.indexOf(now);
    if (height >= 0) z = height;
    if (z < 1) z = 1;
    if (z === 1 && isBridge(now)) z = 0;
    return { z, bridge: bridge && bridge[1] === now ? undefined : bridge };
  }

  /** The height of someone who is put on a tile (Game_Character#moveto) */
  heightAt(x: number, y: number): Height {
    const now = this.tag(x, y);
    const height = HEIGHTS.indexOf(now);
    if (height >= 0) return { z: height };
    return { z: isBridge(now) ? (this.at(x, y)[0]?.priority ?? 0) + 1 : 1 };
  }
}

const grounds = new WeakMap<object, Ground>();
/** Undefined when the map was never converted from Tiled */
export const groundOf = (map: StudioMap | undefined): Ground | undefined => {
  const meta = map?.tileMetadata as Partial<Meta> | null | undefined;
  if (!meta?.layerData || !meta.tileByTileId || !meta.width) return undefined;
  const known = grounds.get(meta);
  if (known) return known;
  const { width, height } = mapSize(map);
  const made = new Ground({ ...(meta as Meta), width, height });
  grounds.set(meta, made);
  return made;
};

// ---- the search -------------------------------------------------------------------------------------------------------------------------------

/** Some steps to one side: as many tiles as the ground allows */
export const straight = (ground: Ground, from: Tile, direction: Direction, count: number): Tile[] => {
  const tiles: Tile[] = [];
  let { x, y } = from;
  let height = ground.heightAt(x, y);
  while (tiles.length < count) {
    const to = ground.step(x, y, direction, height);
    if (!to || LEDGES.has(ground.tag(to.x, to.y))) break;
    height = ground.after(x, y, direction, to, height);
    ({ x, y } = to);
    tiles.push({ x, y });
  }
  return tiles;
};

const walkable = new WeakMap<Ground, Map<string, (tile: Tile) => boolean>>();
/**
 * Which tiles the player can get to on foot: from where one comes in (doors, the border to a linked map), and all of the largest part of the
 * map, as nobody knows every way in. The rest are pockets: between trees, inside of a roof
 */
export const reachable = (ground: Ground, entrances: Tile[]): ((tile: Tile) => boolean) => {
  if (!walkable.has(ground)) walkable.set(ground, new Map());
  const cache = walkable.get(ground) as Map<string, (tile: Tile) => boolean>;
  const name = entrances.map(({ x, y }) => `${x},${y}`).join();
  const known = cache.get(name);
  if (known) return known;
  const index = (x: number, y: number) => y * ground.width + x;
  const flood = (from: Tile[], seen: Set<number>) => {
    const tiles = new Set<number>();
    const open: (Tile & { height: Height })[] = [];
    const visit = (tile: Tile, height: Height) => {
      const key = index(tile.x, tile.y) * 2 + (height.z > 1 ? 1 : 0);
      if (seen.has(key)) return;
      seen.add(key);
      tiles.add(index(tile.x, tile.y));
      open.push({ ...tile, height });
    };
    from.forEach((tile) => ground.stands(tile.x, tile.y) && visit(tile, ground.heightAt(tile.x, tile.y)));
    for (let at = open.pop(); at; at = open.pop())
      for (const direction of DIRECTIONS) {
        const to = ground.step(at.x, at.y, direction, at.height);
        if (to && !LEDGES.has(ground.tag(to.x, to.y))) visit(to, ground.after(at.x, at.y, direction, to, at.height));
        const down = ground.jump(at.x, at.y, direction);
        if (down) visit(down, ground.heightAt(down.x, down.y));
      }
    return tiles;
  };
  const inside = flood(entrances, new Set());
  let largest = new Set<number>();
  const seen = new Set<number>();
  for (let y = 0; y < ground.height; y++)
    for (let x = 0; x < ground.width; x++) {
      const part = flood([{ x, y }], seen);
      if (part.size > largest.size) largest = part;
    }
  const made = ({ x, y }: Tile) => ground.valid(x, y) && (inside.has(index(x, y)) || largest.has(index(x, y)));
  cache.set(name, made);
  return made;
};

type Node = Tile & { height: Height; steps: number; turns: number; direction: Direction; before?: Node; key: number };
export type Way = { steps: Step[]; /** it leads through someone */ through: boolean };
const LEVEL: Height = { z: 1 };

/**
 * The way from a tile to the nearest of some others: fewest steps, straighter when there is a choice, round the people. When they leave no
 * way it goes through them
 * @returns undefined: there is no way
 */
export const findWay = (ground: Ground, from: Step, to: Tile[], people: Tile[] = []): Way | undefined => {
  const goals = to.filter(({ x, y }) => ground.within(x, y));
  if (!goals.length) return undefined;
  const index = (x: number, y: number) => ground.index(x, y);
  const blocked = new Set(people.filter(({ x, y }) => (x !== from.x || y !== from.y) && ground.within(x, y)).map(({ x, y }) => index(x, y)));
  const wanted = new Set(goals.map(({ x, y }) => index(x, y)));
  const exits = new Map<number, Partial<Record<Direction, Tile & { height: Height }>>>();
  const exitsOf = (x: number, y: number, height: Height, key: number) => {
    const known = exits.get(key);
    if (known) return known;
    const made: Partial<Record<Direction, Tile & { height: Height }>> = {};
    DIRECTIONS.forEach((direction) => {
      const to = ground.step(x, y, direction, height);
      if (!to || LEDGES.has(ground.tag(to.x, to.y))) return;
      made[direction] = { ...to, height: ground.after(x, y, direction, to, height) };
    });
    exits.set(key, made);
    return made;
  };
  const start = { x: from.x, y: from.y, height: ground.heightAt(from.x, from.y), steps: 0, turns: 0, direction: from.direction };

  const search = (ignore: boolean): Node | undefined => {
    const best = new Map<number, number>();
    const closed = new Set<number>();
    const heap = new Heap<Node>();
    const push = (node: Omit<Node, 'key'>) => {
      const key = index(node.x, node.y) * 2 + (node.height.z > 1 ? 1 : 0);
      if (closed.has(key)) return;
      const cost = node.steps * 1024 + node.turns;
      const known = best.get(key);
      if (known !== undefined && known <= cost) return;
      best.set(key, cost);
      const distance = Math.min(...goals.map(({ x, y }) => Math.abs(x - node.x) + Math.abs(y - node.y)));
      // fewest steps in all, then nearest to the goal, then fewest turns, then the first that was found
      heap.push([node.steps + distance, distance, Math.min(node.turns, 1023)], { ...node, key });
    };
    push(start);
    for (let node = heap.take(); node; node = heap.take()) {
      if (closed.has(node.key)) continue;
      closed.add(node.key);
      if (wanted.has(index(node.x, node.y))) return node;
      const { direction, steps, turns } = node;
      const open = exitsOf(node.x, node.y, node.height, node.key);
      for (const next of [direction, ...DIRECTIONS.filter((other) => other !== direction)]) {
        const to = open[next];
        if (to && (ignore || !blocked.has(index(to.x, to.y)))) push({ ...to, steps: steps + 1, turns: turns + (next === direction ? 0 : 1), direction: next, before: node });
      }
    }
    return undefined;
  };

  /** Two straight pieces, over level tiles only */
  const line = (x: number, y: number, key: number, pieces: [Direction, number][], ignore: boolean): Node[] | undefined => {
    const tiles: Node[] = [];
    for (const [direction, count] of pieces) {
      for (let i = 0; i < count; i++) {
        const known = exits.get(key);
        if (!known && key % 2) return undefined;
        const to = (known ?? exitsOf(x, y, LEVEL, key))[direction];
        if (!to || to.x !== x + BY[direction][0] || to.y !== y + BY[direction][1] || to.height.z !== 1 || to.height.bridge) return undefined;
        if (!ignore && blocked.has(index(to.x, to.y))) return undefined;
        ({ x, y } = to);
        key = index(x, y) * 2;
        tiles.push({ x, y, height: LEVEL, steps: 0, turns: 0, direction, key });
      }
    }
    return tiles;
  };
  const corner = (way: Node[], at: number, to: number, ignore: boolean) => {
    let turns = 0;
    for (let i = at + 2; i <= to; i++) if (way[i].direction !== way[i - 1].direction) turns++;
    if (turns < 2) return undefined;
    const { x, y, direction, key } = way[at];
    const [byX, byY] = [way[to].x - x, way[to].y - y];
    if (!byX || !byY || Math.abs(byX) + Math.abs(byY) !== to - at) return undefined;
    const both: [Direction, number][] = [[byX > 0 ? 6 : 4, Math.abs(byX)], [byY > 0 ? 2 : 8, Math.abs(byY)]];
    if (direction === both[1][0]) both.reverse();
    const piece = line(x, y, key, both, ignore) ?? line(x, y, key, [both[1], both[0]], ignore);
    return piece?.[piece.length - 1].key === way[to].key ? piece : undefined; // as high as before
  };

  const hopeless = !blocked.size || goals.every(({ x, y }) => blocked.has(index(x, y)));
  let ignore = hopeless;
  let end = search(ignore);
  if (!end && !ignore) end = search((ignore = true));
  if (!end) return undefined;
  let way: Node[] = [];
  for (let node: Node | undefined = end; node; node = node.before) way.unshift(node);
  for (let at = 0; at < way.length - 2; ) {
    let to = Math.min(at + REACH, way.length - 1);
    let piece: Node[] | undefined;
    while (to >= at + 2 && !(piece = corner(way, at, to, ignore))) to--;
    if (piece) {
      way = [...way.slice(0, at + 1), ...piece, ...way.slice(to + 1)];
      at = to;
    } else at++;
  }
  return { steps: way.slice(1).map(({ x, y, direction }) => ({ x, y, direction })), through: ignore && blocked.size > 0 };
};

/** Smallest first; what is equal comes out in the order it went in */
class Heap<T> {
  private readonly items: { rank: number[]; value: T }[] = [];
  private count = 0;

  private static before(a: number[], b: number[]) {
    for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] < b[i];
    return false;
  }
  push(rank: number[], value: T) {
    const item = { rank: [...rank, this.count++], value };
    let at = this.items.length;
    while (at > 0) {
      const parent = (at - 1) >> 1;
      if (!Heap.before(item.rank, this.items[parent].rank)) break;
      this.items[at] = this.items[parent];
      at = parent;
    }
    this.items[at] = item;
  }
  take(): T | undefined {
    const first = this.items[0];
    const last = this.items.pop();
    if (!first || !last || !this.items.length) return first?.value;
    let at = 0;
    for (let child = 1; child < this.items.length; child = at * 2 + 1) {
      if (child + 1 < this.items.length && Heap.before(this.items[child + 1].rank, this.items[child].rank)) child++;
      if (!Heap.before(this.items[child].rank, last.rank)) break;
      this.items[at] = this.items[child];
      at = child;
    }
    this.items[at] = last;
    return first.value;
  }
}
