import type { Tile } from '@utils/map/mapEdits';
import { BY, isLedge, isWater, type Ground } from '@utils/map/paths';

// "The party gathers" (P2): which tiles round a place they take. **The rules exist twice**, here and in World::Own.tiles of the PSDK fork
// (4_Systems_831_World_Own_Pokemon.rb): change both. custom/tests/render/gather.tsx writes random grounds, custom/tests/world/gather_studio.rb compares.

/** Steps from the middle at most */
export const REACH = 3;
/** Steps of a way round something nobody can stand on */
const ROUND = 7;
const SIDES = [2, 4, 6, 8] as const;
const key = ({ x, y }: Tile) => `${x},${y}`;

/** Tiles that can be walked to from one, whoever stands there: tile and steps (World::Paths.within) */
const within = (ground: Ground, from: Tile, most: number) => {
  const steps = new Map<string, Tile & { steps: number }>([[key(from), { ...from, steps: 0 }]]);
  const open = [{ ...from, steps: 0, height: ground.heightAt(from.x, from.y) }];
  for (let at = open.shift(); at; at = open.shift()) {
    if (at.steps === most) continue;
    for (const side of SIDES) {
      const to = ground.step(at.x, at.y, side, at.height);
      if (!to || !ground.valid(to.x, to.y) || isLedge(ground.tag(to.x, to.y)) || steps.has(key(to))) continue;
      steps.set(key(to), { x: to.x, y: to.y, steps: at.steps + 1 });
      open.push({ x: to.x, y: to.y, steps: at.steps + 1, height: ground.after(at.x, at.y, side, to, at.height) });
    }
  }
  return [...steps.values()];
};
const stands = (ground: Ground, { x, y }: Tile) => ground.valid(x, y) && ground.open(x, y, 0) && !isWater(ground.tag(x, y)) && !isLedge(ground.tag(x, y));

const around = (ground: Ground, at: Tile) => {
  const near = within(ground, at, REACH);
  if (near.length > 1) return near;
  const side = SIDES.map((direction) => ({ x: at.x + BY[direction][0], y: at.y + BY[direction][1] })).find((tile) => stands(ground, tile));
  if (!side) return [];
  return within(ground, side, ROUND)
    .map(({ x, y }) => ({ x, y, steps: Math.abs(x - at.x) + Math.abs(y - at.y) }))
    .filter(({ steps }) => steps <= REACH);
};
/** The nearest first; of those a ring rather than a row, beside and above the place rather than below it, left before right */
const rank = (at: Tile, { x, y, steps }: Tile & { steps: number }) => {
  const [byX, byY] = [x - at.x, y - at.y];
  return [steps, Math.max(Math.abs(byX), Math.abs(byY)), byY > 0 ? 1 : 0, Math.abs(byY), byX];
};

export type Surroundings = {
  /** tiles somebody or something stands on, the player's too */
  taken: Tile[];
  /** those of the player's Pokémon that are there already, which are among them as well */
  own: Tile[];
  /** doors and the tile in front of each */
  doors: Tile[];
};
/** Free tiles for the party, in the order in which they are taken: first those with a free tile between two of them, none right below the place or somebody; then the rest */
export const gatherTiles = (ground: Ground, at: Tile, { taken, own, doors }: Surroundings): Tile[] => {
  const closed = new Set([at, ...taken, ...doors].map(key));
  const standing = new Set([at, ...taken].map(key));
  const free = around(ground, at)
    .filter((tile) => !closed.has(key(tile)))
    .map((tile) => ({ tile: { x: tile.x, y: tile.y }, rank: rank(at, tile) }))
    .sort((a, b) => a.rank.map((part, i) => part - b.rank[i]).find((by) => by) ?? 0)
    .map(({ tile }) => tile);
  const apart: Tile[] = [];
  free.forEach((tile) => {
    if (standing.has(key({ x: tile.x, y: tile.y - 1 }))) return;
    if ([...own, ...apart].every((other) => Math.abs(other.x - tile.x) > 1 || Math.abs(other.y - tile.y) > 1)) apart.push(tile);
  });
  return [...apart, ...free.filter((tile) => !apart.includes(tile))];
};
