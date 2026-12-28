import type { StudioConversation, StudioConversationBlock, StudioWalkBlock, StudioWalkTarget } from '@modelEntities/conversation';
import { innerLists, walkConversationBlocks } from '@modelEntities/conversation';
import type { StudioDirection } from '@modelEntities/eventPlacements';
import type { StudioDoorTarget } from '@modelEntities/job';
import type { StudioMap } from '@modelEntities/map';
import type { ProjectData } from '@src/GlobalStateProvider';
import { arrivalOf, mapById } from '@utils/map/mapJobs';
import type { Tile } from '@utils/map/mapEdits';
import { withSpot } from '@utils/map/mapEdits';
import { BY, findWay, groundOf, straight, type Ground, type Step } from '@utils/map/paths';

// Where people are at each step of a scene (Habitat H5.1), as far as that is certain without playing it: somebody with one place who is
// always there, somebody who was put on a tile. Used to say how long a walk takes and what cannot work. The stage (H5.3) draws it.

type Data = Partial<Pick<ProjectData, 'maps' | 'characters' | 'eventPlacements' | 'conversations'>>;
type Standing = Step & { map: StudioMap };
/** gone: has left the scene; undefined: nobody knows */
type Whereabouts = Standing | 'gone' | undefined;
export type MomentNote = {
  /** tiles and seconds of a walk */
  walk?: { tiles: number; seconds: number };
  problem?: string;
  /** not wrong, but the author should know */
  hint?: string;
};

/** Frames per tile, as in the game (World::Stage::SPEEDS) */
const FRAMES: Record<StudioWalkBlock['pace'], number> = { slow: 32, walk: 16, run: 8 };
const known = (at: Whereabouts): at is Standing => !!at && at !== 'gone';
const same = (a: Tile, b: Tile) => a.x === b.x && a.y === b.y;
const tileText = ({ x, y }: Tile) => `(${x}, ${y})`;

const ways = new WeakMap<Ground, Map<string, Step[] | null>>();
/** Without people: they come and go. Kept, as a scene is looked at again after every word that is typed */
const wayBetween = (ground: Ground, from: Step, goals: Tile[]) => {
  if (!ways.has(ground)) ways.set(ground, new Map());
  const cache = ways.get(ground) as Map<string, Step[] | null>;
  const key = [from.x, from.y, from.direction, ...goals.flatMap(({ x, y }) => [x, y])].join();
  if (!cache.has(key)) {
    if (cache.size > 2000) cache.clear();
    cache.set(key, findWay(ground, from, goals)?.steps ?? null);
  }
  return cache.get(key) ?? undefined;
};

/** What is to know about the steps of a scene, by block id */
export const sceneMoments = (conversation: StudioConversation, data: Data, nameOf: (who: string) => string): Map<string, MomentNote> => {
  const notes = new Map<string, MomentNote>();
  if (!data.maps) return notes;
  const project = data as ProjectData;
  const note = (id: string, more: MomentNote) => notes.set(id, { ...notes.get(id), ...more });
  /** "this person" is the main character, when there is one */
  const keyOf = (who: string) => (who === 'this' || !who ? conversation.character || 'this' : who);

  /** Where they stand before the scene does anything with them: only somebody whose first place has no When is always there */
  const home = (who: string): Standing | undefined => {
    const first = data.characters?.[who]?.places[0];
    const map = first && !first.when ? mapById(project, first.map) : undefined;
    if (!first || !map) return undefined;
    const { x, y, direction } = withSpot(first, data.eventPlacements?.[map.dbSymbol]);
    return { map, x, y, direction };
  };
  const targets = new Set<string>();
  walkConversationBlocks(conversation.blocks, (block) => block.kind === 'jump' && targets.add(block.target));

  type State = { at: Map<string, Whereabouts>; /** other scenes or ways may have moved anybody */ unsure: boolean; /** map of the scene */ map?: StudioMap };
  const where = (state: State, who: string): Whereabouts => (state.at.has(who) ? state.at.get(who) : state.unsure || who.startsWith('+') ? undefined : home(who));
  const arrival = (at: StudioDoorTarget): Standing | undefined => {
    const to = arrivalOf(project, at);
    return to && { map: to.map, x: to.x, y: to.y, direction: (to.direction || 2) as StudioDirection };
  };
  const wall = (map: StudioMap, { x, y }: Tile) => {
    const ground = groundOf(map);
    return !!ground && !ground.open(x, y, 0);
  };
  const gone = (state: State, id: string, who: string) => {
    if (who.startsWith('+') && !state.at.has(who) && !state.unsure) return note(id, { problem: `${nameOf(who)} is not there yet: add “${nameOf(who)} appears” before this step.` });
    if (where(state, who) === 'gone') note(id, { problem: `${nameOf(who)} is gone at this point: add “appears” before it, or leave this step out.` });
    return undefined;
  };
  /** Two people on one tile look like one */
  const crowded = (state: State, who: string, to: Standing) =>
    [...state.at].find(([other, at]) => other !== who && known(at) && at.map === to.map && same(at, to))?.[0];
  const onTile = (state: State, id: string, who: string, to: Standing) => {
    if (wall(to.map, to)) return note(id, { problem: `The tile ${tileText(to)} is a wall.` });
    const other = crowded(state, who, to);
    if (other) note(id, { problem: `${nameOf(other)} stands on this tile already.` });
    return undefined;
  };

  const goals = (state: State, to: StudioWalkTarget, from: Standing): { map: StudioMap; tiles: Tile[] } | undefined => {
    if (to.kind === 'place') {
      const at = arrival(to.at);
      return at && { map: at.map, tiles: [at] };
    }
    const other = to.kind === 'person' ? where(state, keyOf(to.who)) : undefined;
    if (to.kind !== 'person' || !known(other)) return undefined;
    const ground = groundOf(other.map);
    const sides = (Object.values(BY) as [number, number][]).map(([x, y]) => ({ x: other.x + x, y: other.y + y })).filter((tile) => !ground || ground.open(tile.x, tile.y, 0));
    const [byX, byY] = BY[other.direction];
    const front = { x: other.x + byX, y: other.y + byY };
    // in front of them; nobody is told when it has to be another side
    if (to.side === 'front' && ground && wayBetween(ground, from, [front])) return { map: other.map, tiles: [front] };
    return { map: other.map, tiles: sides };
  };

  const walk = (state: State, block: StudioWalkBlock) => {
    const who = keyOf(block.who);
    gone(state, block.id, who);
    const from = where(state, who);
    const { to } = block;
    if (!to) return;
    if (to.kind === 'out') return void state.at.set(who, 'gone');
    state.at.set(who, undefined);
    if (to.kind === 'behind') return;
    if (to.kind === 'place') {
      const at = arrival(to.at);
      if (!at) return;
      state.at.set(who, at);
      state.map = at.map;
      onTile(state, block.id, who, at);
      if (known(from) && from.map !== at.map) return void note(block.id, { problem: `${nameOf(who)} is on another map: add “${nameOf(who)} appears” first, or “Go to”.` });
    }
    const ground = known(from) ? groundOf(from.map) : undefined;
    if (!known(from) || !ground) return;
    if (to.kind === 'steps') {
      const tiles = straight(ground, from, to.direction, to.count);
      const done = tiles.length;
      const end = { ...(tiles[done - 1] ?? from), direction: to.direction };
      if (done < to.count) note(block.id, { problem: `Only ${done} of ${to.count} steps: then there is something in the way.` });
      state.at.set(who, { ...end, map: from.map });
      return void note(block.id, { walk: { tiles: done, seconds: (done * FRAMES[block.pace]) / 60 } });
    }
    const goal = goals(state, to, from);
    if (!goal?.tiles.length || goal.map !== from.map) return;
    const way = wayBetween(ground, from, goal.tiles);
    if (!way) {
      if (!notes.get(block.id)?.problem) note(block.id, { problem: `There is no way from ${tileText(from)} to there: the game puts them there at once.` });
      return;
    }
    const last = way[way.length - 1] ?? from;
    state.at.set(who, { ...last, map: from.map });
    note(block.id, { walk: { tiles: way.length, seconds: (way.length * FRAMES[block.pace]) / 60 } });
  };

  const play = (blocks: StudioConversationBlock[], before: State): State => {
    let state = before;
    for (const block of blocks) {
      // "back to" may come here from anywhere
      if (block.label && targets.has(block.label)) state = { at: new Map(), unsure: true };
      switch (block.kind) {
        case 'walk':
          walk(state, block);
          break;
        case 'turn': {
          const who = keyOf(block.who);
          gone(state, block.id, who);
          const at = where(state, who);
          if (known(at) && 'direction' in block.look) state.at.set(who, { ...at, direction: block.look.direction });
          break;
        }
        case 'hop':
          gone(state, block.id, keyOf(block.who));
          break;
        case 'person': {
          const who = keyOf(block.who);
          if (block.do === 'disappear') {
            gone(state, block.id, who);
            state.at.set(who, 'gone');
            break;
          }
          const at = block.to?.kind === 'place' ? arrival(block.to.at) : undefined;
          state.at.set(who, undefined);
          if (!at) break;
          const standing = { ...at, direction: block.direction || at.direction };
          onTile(state, block.id, who, standing);
          state.at.set(who, standing);
          state.map = at.map;
          break;
        }
        case 'go_to': {
          const at = block.to ? arrival(block.to) : undefined;
          // everybody is where their places say again, and extras stay behind
          state = { at: new Map(at ? [['player', at]] : []), unsure: false, map: at?.map };
          break;
        }
        case 'scene':
          state = { at: new Map(), unsure: true, map: state.map };
          break;
        case 'end':
          return state;
        default: {
          const lists = innerLists(block);
          if (!lists.length) break;
          const ends = lists.map((list) => play(list, { ...state, at: new Map(state.at) }));
          const everyone = new Set(ends.flatMap(({ at }) => [...at.keys()]));
          const agree = (who: string) => {
            const [first, ...others] = ends.map((end) => where(end, who));
            const fits = others.every((other) => other === first || (known(first) && known(other) && first.map === other.map && same(first, other)));
            return fits ? first : undefined;
          };
          state = { at: new Map([...everyone].map((who) => [who, agree(who)])), unsure: ends.some(({ unsure }) => unsure), map: ends.every(({ map }) => map === ends[0].map) ? ends[0].map : undefined };
        }
      }
    }
    return state;
  };
  const end = play(conversation.blocks, { at: new Map(), unsure: false });
  staying(conversation, keyOf, end, home, nameOf, note);
  return notes;
};

/** Somebody who leaves for good, but whose place says "always here": the classic mistake. Said at the step that takes them away */
const staying = (
  conversation: StudioConversation,
  keyOf: (who: string) => string,
  end: { at: Map<string, Whereabouts> },
  home: (who: string) => Standing | undefined,
  nameOf: (who: string) => string,
  note: (id: string, more: MomentNote) => void,
) => {
  const last = new Map<string, string>();
  walkConversationBlocks(conversation.blocks, (block) => {
    if ((block.kind === 'person' && block.do === 'disappear') || (block.kind === 'walk' && block.to?.kind === 'out')) last.set(keyOf(block.who), block.id);
  });
  last.forEach((id, who) => {
    const place = home(who);
    if (place && end.at.get(who) === 'gone') note(id, { hint: `${nameOf(who)}’s place still holds after the scene: they are back there as soon as nobody looks. If they should stay away, give that place a When.` });
  });
};
