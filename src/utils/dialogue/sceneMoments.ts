import type { StudioCameraBlock, StudioConversation, StudioConversationBlock, StudioGatherBlock, StudioWalkBlock, StudioWalkTarget } from '@modelEntities/conversation';
import { EVERYONE, innerLists, peopleIn, walkConversationBlocks } from '@modelEntities/conversation';
import type { StudioDirection } from '@modelEntities/eventPlacements';
import { isOwn, OWN_PARTY } from '@modelEntities/ownPokemon';
import type { StudioDoorTarget } from '@modelEntities/job';
import type { StudioMap } from '@modelEntities/map';
import type { ProjectData } from '@src/GlobalStateProvider';
import type { StudioEffect } from '@modelEntities/worldLogic';
import { arrivalOf, mapById } from '@utils/map/mapJobs';
import { groundAround, tileOnMap, tileSeenFrom } from '@utils/map/linkedMaps';
import { neighbours } from '@utils/map/mapThings';
import { mapOfScene } from '@utils/memory/sceneStarts';
import { companionsIn, companionsOf, joining } from '@utils/memory/companions';
import type { Tile } from '@utils/map/mapEdits';
import { withSpot } from '@utils/map/mapEdits';
import { BY, groundOf, straight, type Step } from '@utils/map/paths';
import { gatherTiles } from './gather';
import { inOrder } from './together';
import { secondsOf, wayThrough } from './walks';

// Where people are at each step of a scene (Habitat H5.1), as far as that is certain without playing it: somebody with one place who is
// always there, somebody who was put on a tile. Used to say how long a walk takes and what cannot work, whenever the scene is played. The
// stage (H5.3) knows the moment and who is where: see stageMoments.ts.

type Data = Partial<Pick<ProjectData, 'maps' | 'mapLinks' | 'characters' | 'characterTypes' | 'eventPlacements' | 'conversations' | 'events' | 'quests' | 'worldStates'>>;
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

const known = (at: Whereabouts): at is Standing => !!at && at !== 'gone';
const same = (a: Tile, b: Tile) => a.x === b.x && a.y === b.y;
const tileText = ({ x, y }: Tile) => `(${x}, ${y})`;
const capital = (words: string) => words.charAt(0).toUpperCase() + words.slice(1);

/** What is to know about the steps of a scene, by block id */
export const sceneMoments = (conversation: StudioConversation, data: Data, nameOf: (who: string) => string): Map<string, MomentNote> => {
  const notes = new Map<string, MomentNote>();
  if (!data.maps) return notes;
  const project = data as ProjectData;
  const note = (id: string, more: MomentNote) => notes.set(id, { ...notes.get(id), ...more });
  /** "this person" is the main character, when there is one */
  const keyOf = (who: string) => (who === 'this' || !who ? conversation.character || 'this' : who);

  /** Whoever comes along with the player at some time may be anywhere (H5.2) */
  const along = new Set([...companionsOf(data), ...companionsIn(conversation, conversation.character)]);

  /** Where the player walks for it to start (H5.3) */
  const startId = conversation.dbSymbol ? mapOfScene(data, conversation.dbSymbol) : undefined;
  const startMap = startId === undefined ? undefined : mapById(project, startId);

  /** The first place of somebody, when it has no When: they are always there */
  const place = (who: string): Standing | undefined => {
    const first = data.characters?.[who]?.places[0];
    const map = first && !first.when ? mapById(project, first.map) : undefined;
    if (!first || !map) return undefined;
    const { x, y, direction } = withSpot(first, data.eventPlacements?.[map.dbSymbol]);
    return { map, x, y, direction };
  };
  /** Where they stand before the scene does anything with them */
  const home = (who: string) => (along.has(who) ? undefined : place(who));
  const targets = new Set<string>();
  walkConversationBlocks(conversation.blocks, (block) => block.kind === 'jump' && targets.add(block.target));

  type State = { at: Map<string, Whereabouts>; /** other scenes or ways may have moved anybody */ unsure: boolean; /** map of the scene */ map?: StudioMap; /** another map is shown without the player (H5.3d); 'unsure': perhaps */ away?: StudioMap | 'unsure' };
  const where = (state: State, who: string): Whereabouts => (state.at.has(who) ? state.at.get(who) : state.unsure || who.startsWith('+') ? undefined : home(who));
  const arrival = (at: StudioDoorTarget): Standing | undefined => {
    const to = arrivalOf(project, at);
    return to && { map: to.map, x: to.x, y: to.y, direction: (to.direction || 2) as StudioDirection };
  };
  const wall = (map: StudioMap, { x, y }: Tile) => {
    const ground = groundOf(map);
    return !!ground && !ground.open(x, y, 0);
  };
  /** One Pokémon has several names here (the chosen one may be the first), so only this is certain: nothing brought any of them in (P2) */
  const noneIn = (state: State) => !state.unsure && ![...state.at].some(([who, at]) => isOwn(who) && at !== 'gone');
  const gone = (state: State, id: string, who: string) => {
    if (isOwn(who)) return noneIn(state) ? note(id, { problem: who === OWN_PARTY ? 'Nobody of the party is in the picture yet: put “The party gathers” before this step.' : `${capital(nameOf(who))} is not in the picture yet: put “appears” or “The party gathers” before this step.` }) : undefined;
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

  const besides = (one: StudioMap, other: StudioMap) => [one, other].some((map, i, both) => neighbours(project, map).some((next) => next.map === both[1 - i]));
  /** Only the player stays on one map; everybody else can walk over the border to the one beside it */
  const groundFor = (who: string, map: StudioMap) => (who === 'player' ? groundOf(map) : groundAround(project, map));
  /** The way between two maps that lie side by side. Which of them the game has at that moment is not certain: the way it finds on either */
  const across = (from: Standing, via: NonNullable<StudioWalkBlock['via']>, goal: { map: StudioMap; tiles: Tile[] }): { map: StudioMap; way: Step[] } | undefined => {
    for (const map of [goal.map, from.map]) {
      const ground = groundAround(project, map);
      const seen = (tile: Tile, on: StudioMap) => tileSeenFrom(project, map, { ...tile, map: on.id });
      const begin = seen(from, from.map);
      const way = ground && begin && wayThrough(ground, { ...begin, direction: from.direction }, via.flatMap((tile) => tileSeenFrom(project, map, tile) ?? []), goal.tiles.flatMap((tile) => seen(tile, goal.map) ?? [])).steps;
      if (way) return { map, way };
    }
    return undefined;
  };
  /** Where a tile beyond the edge really is */
  const standing = (map: StudioMap, at: Step): Standing => ({ ...at, ...tileOnMap(project, map, at) });

  const goals = (state: State, to: StudioWalkTarget, from: Standing): { map: StudioMap; tiles: Tile[] } | undefined => {
    if (to.kind === 'place') {
      const at = arrival(to.at);
      return at && { map: at.map, tiles: [at] };
    }
    const other = to.kind === 'person' ? where(state, keyOf(to.who)) : undefined;
    if (to.kind !== 'person' || !known(other)) return undefined;
    const ground = groundAround(project, other.map);
    const sides = (Object.values(BY) as [number, number][]).map(([x, y]) => ({ x: other.x + x, y: other.y + y })).filter((tile) => !ground || ground.open(tile.x, tile.y, 0));
    const [byX, byY] = BY[other.direction];
    const front = { x: other.x + byX, y: other.y + byY };
    // in front of them; nobody is told when it has to be another side
    if (to.side === 'front' && ground && wayThrough(ground, from, [], [front]).steps) return { map: other.map, tiles: [front] };
    return { map: other.map, tiles: sides };
  };

  const walk = (state: State, block: StudioWalkBlock) => {
    const who = keyOf(block.who);
    gone(state, block.id, who);
    if (isOwn(who)) return; // where it is, only the stage knows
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
      if (!state.away) state.map = at.map;
      onTile(state, block.id, who, at);
      if (known(from) && from.map !== at.map && !besides(from.map, at.map)) return void note(block.id, { problem: `${nameOf(who)} is on another map: add “${nameOf(who)} appears” first, or “Go to”.` });
    }
    const ground = known(from) ? groundFor(who, from.map) : undefined;
    if (!known(from) || !ground) return;
    if (to.kind === 'steps') {
      const tiles = straight(ground, from, to.direction, to.count);
      const done = tiles.length;
      const end = { ...(tiles[done - 1] ?? from), direction: to.direction };
      if (done < to.count) note(block.id, { problem: `Only ${done} of ${to.count} steps: then there is something in the way.` });
      state.at.set(who, standing(from.map, end));
      return void note(block.id, { walk: { tiles: done, seconds: secondsOf(done, block.pace) } });
    }
    const goal = goals(state, to, from);
    if (!goal?.tiles.length) return;
    if (goal.map !== from.map) {
      const over = who === 'player' ? undefined : across(from, block.via ?? [], goal);
      if (!over) return;
      state.at.set(who, standing(over.map, over.way[over.way.length - 1] ?? from));
      return void note(block.id, { walk: { tiles: over.way.length, seconds: secondsOf(over.way.length, block.pace) } });
    }
    // without people: they come and go
    const { steps: way, missed } = wayThrough(ground, from, (block.via ?? []).flatMap((tile) => tileSeenFrom(project, from.map, tile) ?? []), goal.tiles);
    if (missed.length) note(block.id, { problem: `There is no way through ${missed.map(tileText).join(', ')}: the game leaves ${missed.length > 1 ? 'these tiles' : 'this tile'} out.` });
    if (!way) {
      if (!notes.get(block.id)?.problem) note(block.id, { problem: `There is no way from ${tileText(from)} to there: the game puts them there at once.` });
      return;
    }
    const last = way[way.length - 1] ?? from;
    state.at.set(who, standing(from.map, last));
    note(block.id, { walk: { tiles: way.length, seconds: secondsOf(way.length, block.pace) } });
  };

  /** Who comes along goes to the player by themselves; who stays behind is where they are */
  const change = (state: State, effects: StudioEffect[]) => joining(effects, conversation.character || 'this').forEach(({ who, joins }) => joins && state.at.set(who, undefined));

  /** The party gathers (P2): somewhere it can be seen, with room for six */
  const gather = (state: State, { id, around }: StudioGatherBlock) => {
    const player = where(state, 'player');
    const map = state.away === 'unsure' ? undefined : state.away ?? (known(player) ? player.map : state.map ?? startMap ?? home(conversation.character)?.map);
    const at = around?.kind === 'place' ? arrival(around.at) : around ? where(state, keyOf(around.who)) : undefined;
    state.at.set(OWN_PARTY, undefined);
    if (!known(at)) return;
    if (around?.kind === 'place' && map && at.map !== map && data.mapLinks && !besides(map, at.map)) return void note(id, { problem: 'This place is not on the map the scene is on: nobody comes out. Use “Go to” first.' });
    const ground = groundOf(at.map);
    const free = ground && gatherTiles(ground, at, { taken: [], own: [], doors: [] }).length;
    if (free !== undefined && free < 6) note(id, { problem: free ? `There is room for only ${free} here: with a larger party the others stay out.` : 'Nobody can stand around this place: the party stays out.' });
  };

  /** The game has one map at a time, and those linked to it: the camera cannot look at another (H5.1; "Elsewhere" is H5.3) */
  const camera = (state: State, { id, do: action, to }: StudioCameraBlock) => {
    const player = where(state, 'player');
    if (state.away === 'unsure') return;
    const map = state.away ?? (known(player) ? player.map : state.map ?? startMap ?? home(conversation.character)?.map);
    const at = to?.kind === 'place' && action !== 'back' ? arrival(to.at) : undefined;
    if (!at || !map || at.map === map || !data.mapLinks) return;
    if (besides(map, at.map)) return;
    note(id, { problem: state.away ? 'This is not on the map that is shown now: the game leaves this step out. Use another “meanwhile” first.' : 'The camera cannot look at another map than the one the player is on: the game leaves this step out. Use “meanwhile, somewhere else”, or “Go to” first.' });
  };

  /** Steps that need the player, while a place is only shown */
  const absent = (block: StudioConversationBlock) => {
    if (block.kind === 'choice') note(block.id, { problem: 'The player is not there to answer: put “back to the player” before the question.' });
    if (block.kind === 'battle') note(block.id, { problem: 'The player is not there to fight: the game goes back to them first. Put “back to the player” before it.' });
    if (peopleIn(block).includes('player')) note(block.id, { problem: 'The player is not there: the place is only shown, and the game leaves this step out. Put “back to the player” before it.' });
  };
  /** Does a scene, or one it plays, show another place, or come back from one? */
  const showsElsewhere = (scene: string, inside: string[] = []): boolean => {
    let found = false;
    walkConversationBlocks((!inside.includes(scene) && data.conversations?.[scene]?.blocks) || [], (block) => (found ||= block.kind === 'elsewhere' || (block.kind === 'scene' && showsElsewhere(block.scene, [...inside, scene]))));
    return found;
  };

  const play = (blocks: StudioConversationBlock[], before: State): State => {
    let state = before;
    for (const block of blocks) {
      // "back to" may come here from anywhere
      if (block.label && targets.has(block.label)) state = { at: new Map(), unsure: true, away: 'unsure' };
      if (state.away && state.away !== 'unsure') {
        absent(block);
        if ('who' in block && block.who === 'player') continue;
      }
      if (block.kind === 'effects' || block.kind === 'line') change(state, block.effects);
      switch (block.kind) {
        case 'camera':
          camera(state, block);
          break;
        case 'pose':
          gone(state, block.id, keyOf(block.who));
          break;
        case 'walk':
          walk(state, block);
          break;
        case 'gather':
          gather(state, block);
          break;
        case 'turn': {
          if (block.who === EVERYONE) break;
          const who = keyOf(block.who);
          gone(state, block.id, who);
          if (isOwn(who)) break;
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
            if (who === OWN_PARTY) [...state.at.keys()].filter(isOwn).forEach((one) => state.at.set(one, 'gone'));
            state.at.set(who, 'gone');
            break;
          }
          const at = block.to?.kind === 'place' ? arrival(block.to.at) : undefined;
          state.at.set(who, undefined);
          if (!at) break;
          const standing = { ...at, direction: block.direction || at.direction };
          onTile(state, block.id, who, standing);
          if (!isOwn(who)) state.at.set(who, standing);
          if (!state.away) state.map = at.map;
          break;
        }
        case 'elsewhere':
          state = { ...state, at: new Map(state.at), away: block.do === 'back' ? undefined : (block.to && arrival(block.to)?.map) ?? state.away };
          break;
        case 'go_to': {
          const at = block.to ? arrival(block.to) : undefined;
          const player = where(state, 'player');
          const map = known(player) ? player.map : state.map ?? startMap;
          // on another map everybody is where their places say again, and extras stay behind; on the same one they stay where they are
          state = at && at.map === map ? { ...state, at: new Map(state.at).set('player', at), map, away: undefined } : { at: new Map(at ? [['player', at]] : []), unsure: false, map: at?.map };
          break;
        }
        case 'scene':
          state = { at: new Map(), unsure: true, map: state.map, away: showsElsewhere(block.scene) ? 'unsure' : state.away };
          break;
        case 'together': {
          const parts: StudioConversationBlock[] = [];
          inOrder(block.blocks, () => 60, (part) => parts.push(part)); // the lengths are not certain here
          state = play(parts, state);
          break;
        }
        case 'end':
          return state;
        default: {
          const lists = innerLists(block);
          if (!lists.length) break;
          if (block.kind === 'battle') state = { ...state, away: undefined };
          const ends = lists.map((list, i) => {
            const inside = { ...state, at: new Map(state.at) };
            if (block.kind === 'choice') change(inside, block.options[i].effects);
            return play(list, inside);
          });
          const everyone = new Set(ends.flatMap(({ at }) => [...at.keys()]));
          const agree = (who: string) => {
            const [first, ...others] = ends.map((end) => where(end, who));
            const fits = others.every((other) => other === first || (known(first) && known(other) && first.map === other.map && same(first, other)));
            return fits ? first : undefined;
          };
          state = { at: new Map([...everyone].map((who) => [who, agree(who)])), unsure: ends.some(({ unsure }) => unsure), map: ends.every(({ map }) => map === ends[0].map) ? ends[0].map : undefined, away: ends.every(({ away }) => away === ends[0].away) ? ends[0].away : 'unsure' };
        }
      }
    }
    return state;
  };
  const end = play(conversation.blocks, { at: new Map(), unsure: false });
  staying(conversation, keyOf, end, place, nameOf, note, along);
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
  along: Set<string>,
) => {
  const last = new Map<string, string>();
  const left = new Set<string>();
  walkConversationBlocks(conversation.blocks, (block) => {
    const effects = block.kind === 'effects' || block.kind === 'line' ? block.effects : block.kind === 'choice' ? block.options.flatMap((option) => option.effects) : [];
    joining(effects, conversation.character || 'this').forEach(({ who, joins }) => !joins && left.add(who));
    if ((block.kind === 'person' && block.do === 'disappear') || (block.kind === 'walk' && block.to?.kind === 'out')) last.set(keyOf(block.who), block.id);
  });
  last.forEach((id, who) => {
    if (along.has(who) && !left.has(who) && end.at.get(who) === 'gone')
      return note(id, { hint: `${nameOf(who)} comes along with the player at some time. If that is so here, they are back with the player after the scene: add “${nameOf(who)} stays behind”.` });
    const place = home(who);
    if (place && end.at.get(who) === 'gone') note(id, { hint: `${nameOf(who)}’s place still holds after the scene: they are back there as soon as nobody looks. If they should stay away, give that place a When.` });
  });
};
