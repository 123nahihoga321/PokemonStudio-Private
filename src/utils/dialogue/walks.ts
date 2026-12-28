import type { StudioWalkBlock } from '@modelEntities/conversation';
import type { Tile } from '@utils/map/mapEdits';
import { findWay, type Ground, type Step } from '@utils/map/paths';

// How somebody of a scene gets somewhere: what the notes at the steps (sceneMoments.ts) and the stage (stageMoments.ts) have in common.

/** Frames per tile, as in the game (World::Stage::SPEEDS) */
const FRAMES: Record<StudioWalkBlock['pace'], number> = { slow: 32, walk: 16, run: 8 };
export const secondsOf = (tiles: number, pace: StudioWalkBlock['pace']) => (tiles * FRAMES[pace]) / 60;

const ways = new WeakMap<Ground, Map<string, Step[] | null>>();
/** Kept, as a scene is looked at again after every word that is typed */
const wayBetween = (ground: Ground, from: Step, goals: Tile[], people: Tile[]) => {
  if (!ways.has(ground)) ways.set(ground, new Map());
  const cache = ways.get(ground) as Map<string, Step[] | null>;
  const key = `${[from.x, from.y, from.direction, ...goals.flatMap(({ x, y }) => [x, y])].join()}|${people.map(({ x, y }) => `${x},${y}`).join()}`;
  if (!cache.has(key)) {
    if (cache.size > 2000) cache.clear();
    cache.set(key, findWay(ground, from, goals, people)?.steps ?? null);
  }
  return cache.get(key) ?? undefined;
};

export type WayThrough = {
  /** all of the way; undefined: there is none to the goals */
  steps?: Step[];
  /** the way up to the last tile that was asked for and reached: they get that far even when `steps` is missing */
  reached: Step[];
  /** tiles of `via` nobody can get to: the game leaves them out */
  missed: Tile[];
};
/** The way through some tiles to the nearest of some others, piece by piece, as World::Stage::Walk takes it */
export const wayThrough = (ground: Ground, from: Step, via: Tile[], goals: Tile[], people: Tile[] = []): WayThrough => {
  const missed: Tile[] = [];
  let reached: Step[] = [];
  let at = from;
  via.forEach((tile) => {
    const piece = wayBetween(ground, at, [tile], people);
    if (!piece) return void missed.push(tile);
    reached = [...reached, ...piece];
    at = piece[piece.length - 1] ?? at;
  });
  const last = wayBetween(ground, at, goals, people);
  return { steps: last && [...reached, ...last], reached, missed };
};
