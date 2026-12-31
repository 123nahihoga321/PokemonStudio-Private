import type { StudioCrowd } from '@modelEntities/crowd';
import type { StudioMapArea } from '@modelEntities/eventPlacements';
import type { StudioMap } from '@modelEntities/map';
import type { StudioCondition } from '@modelEntities/worldLogic';
import type { ProjectData } from '@src/GlobalStateProvider';
import type { WorldLogicData } from '@components/worldLogic/worldLogicData';
import { situationFor } from '@utils/checkpoints/checkpointFacts';
import { answerIn, collectFacts, type Answer } from '@utils/lines/situation';
import { DAY, timeText, turnsOfDay, type DaySource } from './dayStrip';
import { withSpot, type Tile } from './mapEdits';
import { isWall, mapSize } from './mapGround';
import { BY, groundOf, type Direction } from './paths';
import { partsOf } from './ways';

// Crowds on the map view (Habitat H3.4): how many are there, where somebody can be, and an example of who might be there. The ground counts as in World::Crowds of the
// PSDK fork (826), and so does the mix; custom/tests/world/crowds_studio.rb compares the two. Where each of them stands is drawn anew at each visit, so the picture
// here is one of many.

/** The first number whose "when" holds */
export const crowdNumber = ({ numbers }: StudioCrowd, holds: Answer): number => numbers.find(({ when }) => holds(when))?.count ?? 0;
export const crowdMost = ({ numbers }: StudioCrowd) => Math.max(0, ...numbers.map(({ count }) => count));
export const crowdConditions = (area: StudioMapArea): (StudioCondition | null)[] => (area.crowd?.numbers ?? []).map(({ when }) => when);

const SIDES: Direction[] = [2, 4, 6, 8];
const id = ({ x, y }: Tile) => `${x},${y}`;

/** Doors and the tiles around them, everybody and everything that is placed and the tile they look at: the crowd leaves them free */
const keptFree = (projectData: ProjectData, map: StudioMap) => {
  const file = projectData.eventPlacements?.[map.dbSymbol];
  const kept = new Set<string>();
  const keep = ({ x, y }: Tile, sides: readonly number[]) => {
    kept.add(id({ x, y }));
    SIDES.filter((side) => sides.includes(side)).forEach((side) => kept.add(id({ x: x + BY[side][0], y: y + BY[side][1] })));
  };
  file?.placements.forEach((one) => keep(one, one.behaviours[0]?.kind === 'door' && !one.who ? SIDES : [one.direction]));
  Object.values(projectData.characters ?? {}).forEach(({ places }) => places.filter((place) => place.map === map.id).map((place) => withSpot(place, file)).forEach((place) => keep(place, [place.direction])));
  return kept;
};

/** Tiles of an area somebody of a crowd can be put on: ground one can walk to from most of it, not kept free, nor in a passage one tile wide */
export const crowdTiles = (projectData: ProjectData, map: StudioMap, area: StudioMapArea): Tile[] => {
  const size = mapSize(map);
  const ground = groundOf(map);
  const parts = ground && partsOf(ground);
  // a map that was never converted: only what Tiled says of walls, if anything
  const part = (x: number, y: number) => (parts ? parts.at(x, y) : x >= 0 && y >= 0 && x < size.width && y < size.height && !isWall(map, x, y) ? 1 : 0);
  const kept = keptFree(projectData, map);
  const byPart = new Map<number, Tile[]>();
  const seen = new Set<string>();
  area.rects.forEach((rect) => {
    for (let y = rect.y; y < rect.y + rect.h; y++)
      for (let x = rect.x; x < rect.x + rect.w; x++) {
        const at = part(x, y);
        const name = at ? id({ x, y }) : '';
        if (!at || seen.has(name) || kept.has(name) || !(part(x - 1, y) || part(x + 1, y)) || !(part(x, y - 1) || part(x, y + 1))) continue;
        seen.add(name);
        const tiles = byPart.get(at);
        if (tiles) tiles.push({ x, y });
        else byPart.set(at, [{ x, y }]);
      }
  });
  return [...byPart.values()].reduce<Tile[]>((most, tiles) => (tiles.length > most.length ? tiles : most), []);
};

/** A row of numbers from 0 to 1 that is always the same */
const drawn = (seed: number) => {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

/** Types in the order people are added: at any number the mix is as close as can be to the shares */
export const crowdMix = (people: StudioCrowd['people'], count: number, random: () => number): string[] => {
  const total = people.reduce((sum, { share }) => sum + share, 0);
  const due = people.map(() => random());
  return Array.from({ length: people.length ? count : 0 }, () => {
    people.forEach(({ share }, i) => (due[i] += share / total));
    const next = due.indexOf(Math.max(...due));
    due[next] -= 1;
    return people[next].type;
  });
};

export type CrowdPerson = Tile & { type: string; sprite: string; direction: Direction };
/** Who might be there, as many as there can ever be: the first of them when it is fewer */
export const crowdExample = (projectData: ProjectData, crowd: StudioCrowd, tiles: Tile[], seed = 1): CrowdPerson[] => {
  const random = drawn(seed);
  const known = crowd.people.filter(({ type }) => projectData.characterTypes?.[type.slice(1)]);
  const types = crowdMix(known, crowdMost(crowd), random);
  const free = new Map(tiles.map((tile) => ({ tile, at: random() })).sort((a, b) => a.at - b.at).map(({ tile }) => [id(tile), tile]));
  const looks = new Map<string, number>();
  let alone: Tile | undefined;
  return types.flatMap((type, i): CrowdPerson[] => {
    const stands = crowd.does === 'stand' || (crowd.does === 'both' && Math.floor(i / 2) % 2 === 1);
    const from = alone;
    const side = from && stands && random() < 0.6 ? SIDES.find((way) => free.has(id({ x: from.x + BY[way][0], y: from.y + BY[way][1] }))) : undefined;
    const tile = from && side ? { x: from.x + BY[side][0], y: from.y + BY[side][1] } : free.values().next().value;
    if (!tile) return [];
    free.delete(id(tile));
    alone = stands && !side ? tile : undefined;
    const look = looks.get(type) ?? 0;
    looks.set(type, look + 1);
    const sprites = projectData.characterTypes[type.slice(1)].sprites.filter(Boolean);
    return [{ ...tile, type, sprite: sprites[look % sprites.length] ?? '', direction: side ? ((10 - side) as Direction) : SIDES[Math.floor(random() * 4)] }];
  });
};

/** The crowd of an area at a moment, for the map view and the stage */
export type CrowdHere = { area: StudioMapArea; crowd: StudioCrowd; /** now */ number: number; /** those who fit, as an example */ people: CrowdPerson[]; /** tiles for them */ room: number };
/** Everything but the number: that changes with the hour */
export const crowdsOf = (projectData: ProjectData, map: StudioMap): Omit<CrowdHere, 'number'>[] =>
  (projectData.eventPlacements?.[map.dbSymbol]?.areas ?? []).flatMap((area) => {
    if (!area.crowd) return [];
    const tiles = crowdTiles(projectData, map, area);
    return [{ area, crowd: area.crowd, people: crowdExample(projectData, area.crowd, tiles, map.id * 1000 + (Number(area.key.slice(1)) || 0)), room: tiles.length }];
  });

/** How many are there from midnight to midnight, with everything but the hour as in "As if" */
export const crowdDay = (crowd: StudioCrowd, { projectData, data, checkpoint, changes = {} }: DaySource): { from: number; to: number; count: number }[] => {
  const conditions = crowd.numbers.map(({ when }) => when);
  const facts = collectFacts(conditions, data, projectData.quests ?? {});
  const situation = { ...situationFor(checkpoint, facts, () => [], data.hours), ...changes };
  const turns = turnsOfDay(conditions, data);
  const blocks: { from: number; to: number; count: number }[] = [];
  turns.forEach((from, i) => {
    const count = crowdNumber(crowd, answerIn({ ...situation, time: timeText(from) }, facts, data));
    const to = turns[i + 1] ?? DAY;
    const last = blocks[blocks.length - 1];
    if (last?.count === count) last.to = to;
    else blocks.push({ from, to, count });
  });
  return blocks;
};

// ---- what would not work ------------------------------------------------------------------------------------------------------

/** More than this on a map, or in one picture, is much for a small PC (SPEED_CHECK.md) */
export const MANY_ON_MAP = 100;
export const MANY_ON_SCREEN = 30;
const SCREEN = { width: 20, height: 15 };

/** Most people of all crowds in one picture, if they were spread evenly over their areas */
export const mostOnScreen = (crowds: { most: number; tiles: Tile[] }[], size: { width: number; height: number }): number => {
  // sums of everything above and to the left, so that a picture is four look-ups
  const width = size.width + 1;
  const sums = new Float64Array(width * (size.height + 1));
  crowds.forEach(({ most, tiles }) => tiles.forEach(({ x, y }) => (sums[(y + 1) * width + x + 1] += most / tiles.length)));
  for (let y = 1; y <= size.height; y++) for (let x = 1; x < width; x++) sums[y * width + x] += sums[(y - 1) * width + x] + sums[y * width + x - 1] - sums[(y - 1) * width + x - 1];
  let most = 0;
  for (let top = 0; top <= Math.max(0, size.height - SCREEN.height); top++)
    for (let left = 0; left <= Math.max(0, size.width - SCREEN.width); left++) {
      const [right, bottom] = [Math.min(size.width, left + SCREEN.width), Math.min(size.height, top + SCREEN.height)];
      most = Math.max(most, sums[bottom * width + right] - sums[top * width + right] - sums[bottom * width + left] + sums[top * width + left]);
    }
  return most;
};

const isAlways = (when: StudioCondition | null) => !when || ('all' in when && !when.all.length);
type Add = (text: string, level?: 'warning' | 'info') => void;
export const crowdProblems = (projectData: ProjectData, map: StudioMap, area: StudioMapArea, data: WorldLogicData, add: Add) => {
  const { crowd } = area;
  if (!crowd) return;
  if (!crowd.people.length) return add('The crowd has nobody in it yet: pick who.');
  crowd.people.forEach(({ type }) => {
    const known = projectData.characterTypes?.[type.slice(1)];
    if (!known) add(type ? `The background type ${type.slice(1)} was deleted: the others of the crowd take their place.` : 'The crowd has a kind that is not picked yet.');
    else if (!known.sprites.some(Boolean)) add(`${data.speakerName(type)} has no picture: nobody would see them. Characters › ${data.speakerName(type)}.`);
    else if (!known.lines.length) add(`${data.speakerName(type)} has nothing to say yet.`, 'info');
  });
  const closed = crowd.numbers.findIndex(({ when }) => isAlways(when));
  if (closed >= 0 && closed < crowd.numbers.length - 1) add('How many: a number without a “when” is not the last one, so those below it never count.');
  const most = crowdMost(crowd);
  if (!most) return add('How many: always 0, so nobody is ever there.', 'info');
  const room = crowdTiles(projectData, map, area).length;
  if (!room) return add('No room for the crowd: every tile is a wall, in front of a door or a person, or in a passage one tile wide.');
  if (most > room) add(`Room for only ${room} of ${most} people.`);
  else if (most > room / 2) add(`${most} people on ${room} tiles: it will be hard to get through.`, 'info');
  return undefined;
};
/** Too many for a small PC, all crowds and placed people of the map together. id: the largest crowd says it */
export const crowdLoad = (projectData: ProjectData, map: StudioMap, placed: number): { key: string; text: string } | undefined => {
  const crowds = (projectData.eventPlacements?.[map.dbSymbol]?.areas ?? []).flatMap((area) => (area.crowd?.people.length ? [{ key: area.key, most: crowdMost(area.crowd), area }] : [])).filter(({ most }) => most);
  if (!crowds.length) return undefined;
  const { key } = crowds.reduce((largest, one) => (one.most > largest.most ? one : largest));
  const all = crowds.reduce((sum, { most }) => sum + most, 0) + placed;
  if (all > MANY_ON_MAP) return { key, text: `Up to ${all} people on this map, with everybody who is placed: above ${MANY_ON_MAP} a small PC may slow down. F8 in the game measures it.` };
  const screen = Math.round(mostOnScreen(crowds.map(({ most, area }) => ({ most, tiles: crowdTiles(projectData, map, area) })), mapSize(map)));
  return screen > MANY_ON_SCREEN ? { key, text: `Up to ${screen} people of crowds in one picture: above ${MANY_ON_SCREEN} a small PC may slow down. F8 in the game measures it.` } : undefined;
};
