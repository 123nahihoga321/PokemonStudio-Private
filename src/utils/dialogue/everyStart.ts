import { innerLists, type StudioConversation, type StudioConversationBlock } from '@modelEntities/conversation';
import { thingKind, type StudioDirection } from '@modelEntities/eventPlacements';
import { jobOf } from '@modelEntities/job';
import type { StudioMap } from '@modelEntities/map';
import type { ProjectData } from '@src/GlobalStateProvider';
import type { Tile } from '@utils/map/mapEdits';
import { mapSize } from '@utils/map/mapGround';
import { arrivalOf, inFront, mapById } from '@utils/map/mapJobs';
import { neighbours } from '@utils/map/mapThings';
import { BY, groundOf, reachable, type Step } from '@utils/map/paths';
import { sceneStarts, tilesOfPlace } from '@utils/memory/sceneStarts';
import { ConversationIds } from './blockTree';
import { newStep, placeTarget } from './stageEdits';
import { PLAYER, stageMoments, standOnSide, type StageStart } from './stageMoments';
import { comesAlong, eachMapOnce, homeOf, stageStart, type StageWhere, type StoryMoment } from './stageStart';

// "Try every start" (Habitat H5.3c): a talk begins from up to four sides, an area is entered on any of its tiles, so a step that is fine from one tile may end
// in a wall from another. Here a scene is played from each tile where it can really begin, with every answer, by the rules of the stage (stageMoments.ts).
// That the game begins on these tiles, and what happens there: custom/tests/world/every_start_checks.rb.

export type StartPoint = { id: string; where: StageWhere; tile: Step; start: StageStart };
/** One reason for the scene to begin: a talk with somebody, or walking into a place */
export type StartGroup = {
  id: string;
  /** "beside Doran", "in the yard" */
  name: string;
  map?: StudioMap;
  points: StartPoint[];
  /** tiles that were left out, as nobody can walk there */
  apart: number;
  /** why there is nothing to try */
  note?: string;
};
export type StartTrouble = { block: string; problem: string; /** the answers it needs, by block id */ assume: Record<string, number> };
/** One step, and from where it does not work */
export type StepTrouble = { block: string; problem: string; points: string[] };
export type StartCure = { tile: Tile; map: StudioMap; make: (ids: ConversationIds) => StudioConversationBlock[] };
export type StartReport = {
  done: number;
  of: number;
  troubles: ReadonlyMap<string, StartTrouble[]>;
  steps: StepTrouble[];
  /** not every combination of answers was tried */
  partly: boolean;
  /** steps to put first, after which it works from everywhere */
  cure?: StartCure;
  finished: boolean;
};

/** Plays from one tile; more questions than that are tried one by one, not in every combination */
const PLAYS = 40;
/** Tiles that are tried as the cure */
const CURES = 8;
const SIDES: StudioDirection[] = [2, 4, 6, 8];
const same = (a: Tile, b: Tile) => a.x === b.x && a.y === b.y;

// ---- where it can begin -----------------------------------------------------------------------------------------------------------------------------------

/** Where the player comes onto a map: out of doors, from other maps, over the border */
const entrances = (projectData: ProjectData, map: StudioMap): Step[] => {
  const arrivals = Object.values(projectData.eventPlacements ?? {}).flatMap(({ placements }) =>
    placements.flatMap((one) => {
      const at = thingKind(one) === 'door' ? arrivalOf(projectData, jobOf(one.behaviours, 'door')?.to ?? null) : undefined;
      return at?.map === map ? [{ x: at.x, y: at.y, direction: SIDES.find((side) => side === at.direction) ?? 2 }] : [];
    }),
  );
  return arrivals.filter((one, i) => arrivals.findIndex((other) => same(one, other) && one.direction === other.direction) === i);
};
/** Can the player walk to a tile? Where nothing is known of the ground: yes */
const walksTo = (projectData: ProjectData, map: StudioMap) => {
  const ground = groundOf(map);
  if (!ground) return () => true;
  const { width, height } = mapSize(map);
  const own = (projectData.eventPlacements?.[map.dbSymbol]?.placements ?? []).filter((one) => thingKind(one) === 'door').map(inFront);
  const border = neighbours(projectData, map).flatMap(({ rect }) =>
    Array.from({ length: width * height }, (_, i) => ({ x: i % width, y: Math.floor(i / width) })).filter(
      (tile) => (!tile.x || !tile.y || tile.x === width - 1 || tile.y === height - 1) && SIDES.some((side) => within(rect, { x: tile.x + BY[side][0], y: tile.y + BY[side][1] })),
    ),
  );
  return reachable(ground, [...entrances(projectData, map), ...own, ...border]);
};
const within = (rect: { x: number; y: number; w: number; h: number }, { x, y }: Tile) => x >= rect.x && y >= rect.y && x < rect.x + rect.w && y < rect.y + rect.h;

/** The tiles on which the player walks into a place, and the side they come from: by a step, down a ledge, over the border, out of a door */
const waysInto = (projectData: ProjectData, map: StudioMap, tiles: Tile[]): Step[] => {
  const ground = groundOf(map);
  const inside = new Set(tiles.map(({ x, y }) => `${x},${y}`));
  const outside = ({ x, y }: Tile) => !inside.has(`${x},${y}`);
  const { width, height } = mapSize(map);
  const linked = neighbours(projectData, map);
  const steps = tiles.flatMap((tile) =>
    SIDES.filter((direction) => {
      const [byX, byY] = BY[direction];
      const before = { x: tile.x - byX, y: tile.y - byY };
      if (before.x < 0 || before.y < 0 || before.x >= width || before.y >= height) return linked.some(({ rect }) => within(rect, before)) && (!ground || (ground.stands(tile.x, tile.y) && ground.open(tile.x, tile.y, (10 - direction) as StudioDirection)));
      if (!ground) return outside(before);
      if (!ground.stands(tile.x, tile.y)) return false;
      // stairs and slopes lead up or down as well
      const from = byX ? [before, { x: before.x, y: before.y - 1 }, { x: before.x, y: before.y + 1 }] : [before];
      const walked = from.some((one) => {
        const to = outside(one) && ground.valid(one.x, one.y) ? ground.step(one.x, one.y, direction, ground.heightAt(one.x, one.y)) : undefined;
        return !!to && same(to, tile);
      });
      const top = { x: before.x - byX, y: before.y - byY };
      const jumped = outside(top) && ground.valid(top.x, top.y) ? ground.jump(top.x, top.y, direction) : undefined;
      return walked || (!!jumped && same(jumped, tile));
    }).map((direction) => ({ ...tile, direction })),
  );
  const doors = entrances(projectData, map).filter((one) => !outside(one) && !steps.some((step) => same(step, one) && step.direction === one.direction));
  return [...steps, ...doors];
};

/**
 * Every tile a scene can begin on at a moment of the story
 * @param scene name of a scene of World › Scenes; '': the one of a line, which only a talk starts
 * @param self "this person" where nobody is talked to
 */
export const startGroups = (moment: StoryMoment, scene: string, people: { who: string; name: string; label: string }[], self: string, along: string[], center?: Tile): StartGroup[] => {
  const { projectData } = moment;
  const peopleHere = eachMapOnce(moment);
  const begin = (where: StageWhere, who: string, talked: boolean) => {
    const start = stageStart(moment, where, who, along, talked, peopleHere);
    return start && center ? { ...start, center } : start;
  };

  const talks = people.map(({ who, name, label }): StartGroup => {
    const group = { id: `talk:${who}`, name: `beside ${people.filter((one) => one.name === name).length > 1 ? label : name}`, points: [], apart: 0 };
    if (along.includes(who) || comesAlong(moment, who)) return { ...group, note: `${name} comes along with the player at this moment: they can be talked to anywhere.` };
    const home = homeOf(moment, who);
    const at = home && peopleHere(home.map).find(({ key, here }) => key === who && here);
    if (!home || !at) return { ...group, note: `${name} is not there at this moment of the story. Another moment: “As if” at the top.` };
    const { map } = home;
    const comes = walksTo(projectData, map);
    const sides = SIDES.flatMap((side) => {
      const tile = standOnSide(map, peopleHere(map), at, side);
      return tile && (groundOf(map)?.stands(tile.x, tile.y) ?? true) ? [{ side, tile }] : [];
    });
    const points = sides.filter(({ tile }) => comes(tile)).flatMap(({ side, tile }) => {
      const where = { nextTo: who, side };
      const start = begin(where, who, true);
      return start ? [{ id: `${group.id}:${side}`, where, tile, start }] : [];
    });
    return { ...group, map, points, apart: sides.length - points.length, ...(!points.length && { note: `The player cannot stand beside ${name}.` }) };
  });

  const alone = (scene ? sceneStarts(projectData.worldStates).filter((start) => start.scene === scene) : []).map((start): StartGroup => {
    const { where } = start;
    const name = where?.kind === 'inside' ? `in ${moment.data.places.find(({ id }) => id === where.place)?.label ?? where.place}` : where ? `on ${moment.data.mapName(where.map)}` : `“${start.name}”`;
    const group = { id: `start:${start.uid}`, name, points: [], apart: 0 };
    if (where?.kind !== 'inside') return { ...group, note: where ? 'It starts wherever the player comes onto this map, which can be anywhere on it.' : 'It starts by itself, wherever the player is then.' };
    const place = tilesOfPlace(projectData, where.place);
    const map = place && mapById(projectData, place.map);
    if (!place || !map) return { ...group, note: 'This place does not exist any more.' };
    const comes = walksTo(projectData, map);
    const taken = ({ x, y }: Tile) => peopleHere(map).some((one) => one.here && one.solid && same(one, { x, y }));
    const into = waysInto(projectData, map, place.tiles).filter((tile) => !taken(tile));
    // something else has to be true as well: that can happen while they stand anywhere in it
    const standing = start.only ? place.tiles.filter((tile) => !taken(tile) && !into.some((one) => same(one, tile)) && (groundOf(map)?.stands(tile.x, tile.y) ?? true)).map((tile): Step => ({ ...tile, direction: 2 })) : [];
    const all = [...into, ...standing];
    const points = all.filter(comes).flatMap((tile) => {
      const at = { place: { map: map.id, ...tile } };
      const begun = begin(at, self, false);
      return begun ? [{ id: `${group.id}:${tile.x},${tile.y},${tile.direction}`, where: at, tile, start: begun }] : [];
    });
    return { ...group, map, points, apart: new Set(all.filter((tile) => !comes(tile)).map(({ x, y }) => `${x},${y}`)).size, ...(!points.length && { note: 'The player cannot walk in there.' }) };
  });
  return [...talks, ...alone];
};

// ---- playing it ----------------------------------------------------------------------------------------------------------------------------------------------

type Project = Parameters<typeof stageMoments>[1];
type Tried = { troubles: StartTrouble[]; partly: boolean };
/** What does not work from one tile, each step once: with every answer, and as many combinations of them as there is time for. It pauses after each play */
function* playsFrom(conversation: StudioConversation, project: Project, start: StageStart): Generator<undefined, Tried> {
  const troubles = new Map<string, StartTrouble>();
  const known = new Set<string>();
  const taken = new Set<string>();
  /** answers nobody gave yet come first */
  const fresh: Record<string, number>[] = [{}];
  const others: Record<string, number>[] = [];
  let plays = 0;
  for (let assume = fresh.shift(); assume && plays < PLAYS; assume = fresh.shift() ?? others.shift()) {
    plays++;
    const { moments, forks } = stageMoments(conversation, project, start, assume);
    const answers = Object.fromEntries(forks.map(({ block, path }) => [block.id, path]));
    known.add(JSON.stringify(answers));
    forks.forEach(({ block, path }) => taken.add(`${block.id}:${path}`));
    moments.forEach(({ problem, block }) => {
      if (!problem || troubles.has(block.id)) return;
      const before: Record<string, number> = {};
      for (const fork of forks) {
        if (fork.block.id === block.id) break;
        before[fork.block.id] = fork.path;
      }
      troubles.set(block.id, { block: block.id, problem, assume: before });
    });
    const before: Record<string, number> = {};
    forks.forEach(({ block, path }) => {
      innerLists(block).forEach((_, other) => {
        if (other === path) return;
        const next = { ...before, [block.id]: other };
        const name = JSON.stringify(next);
        if (known.has(name)) return;
        known.add(name);
        (taken.has(`${block.id}:${other}`) ? others : fresh).push(next);
      });
      before[block.id] = path;
    });
    yield undefined;
  }
  return { troubles: [...troubles.values()], partly: fresh.length + others.length > 0 };
}
/** The same in one go */
export const troublesFrom = (conversation: StudioConversation, project: Project, start: StageStart): Tried => {
  const work = playsFrom(conversation, project, start);
  for (;;) {
    const { done, value } = work.next();
    if (done) return value;
  }
};

const stepsOf = (troubles: ReadonlyMap<string, StartTrouble[]>): StepTrouble[] => {
  const steps = new Map<string, StepTrouble>();
  troubles.forEach((all, point) =>
    all.forEach(({ block, problem }) => {
      const step = steps.get(block);
      if (step) step.points.push(point);
      else steps.set(block, { block, problem, points: [point] });
    }),
  );
  return [...steps.values()];
};

/**
 * The player walks to a tile first; who is talked to turns to them again
 * @param talk every start is a talk: else there is nobody to look at in some
 */
const walkFirst = (project: Project, { start, tile }: StartPoint, talk: boolean): StartCure => {
  const self = start.peopleOn(start.map).find(({ key }) => key === start.self);
  return {
    tile,
    map: start.map,
    make: (ids) => [
      ...newStep('walk', { who: PLAYER, to: placeTarget(project, start.map, tile), ...(talk && { look: { who: 'this', away: false } }) })(ids),
      ...(talk && !self?.fixed ? newStep('turn', { who: 'this', look: { who: PLAYER, away: false } })(ids) : []),
    ],
  };
};

/**
 * Tries them one after the other; whoever asks decides how much is done at once (undefined: nothing new to tell yet). The last report has the cure, if there is one: tried from everywhere as well
 */
export function* tryStarts(conversation: StudioConversation, project: Project, groups: StartGroup[]): Generator<StartReport | undefined, void> {
  const points = groups.flatMap((group) => group.points);
  const troubles = new Map<string, StartTrouble[]>();
  let partly = false;
  const report = (more: Partial<StartReport> = {}): StartReport => ({ done: troubles.size, of: points.length, troubles, steps: stepsOf(troubles), partly, finished: false, ...more });
  for (const point of points) {
    const tried = yield* playsFrom(conversation, project, point.start);
    troubles.set(point.id, tried.troubles);
    partly ||= tried.partly;
    yield report();
  }
  // what is wrong from everywhere is not a matter of where it starts
  const always = new Set(stepsOf(troubles).filter((step) => step.points.length === points.length).map(({ block }) => block));
  const fine = points.filter(({ id }) => troubles.get(id)?.every(({ block }) => always.has(block)));
  if (fine.length && fine.length < points.length) {
    const far = (one: StartPoint) => points.reduce((sum, { tile, start }) => sum + (start.map === one.start.map ? Math.abs(tile.x - one.tile.x) + Math.abs(tile.y - one.tile.y) : 0), 0);
    const best = [...fine].sort((a, b) => far(a) - far(b)).filter((one, i, all) => all.findIndex((other) => other.start.map === one.start.map && same(other.tile, one.tile)) === i);
    for (const one of best.slice(0, CURES)) {
      const cure = walkFirst(project, one, points.every(({ where }) => 'nextTo' in where));
      const blocks = [...cure.make(new ConversationIds(conversation)), ...conversation.blocks];
      let works = true;
      for (const point of points) {
        const tried = yield* playsFrom({ ...conversation, blocks }, project, point.start);
        works = tried.troubles.every(({ block }) => always.has(block));
        if (!works) break;
      }
      if (works) return void (yield report({ cure, finished: true }));
    }
  }
  yield report({ finished: true });
}
