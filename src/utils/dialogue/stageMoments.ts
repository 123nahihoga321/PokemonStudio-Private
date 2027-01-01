import type { StudioConversation, StudioConversationBlock, StudioChoosePokemonBlock, StudioElsewhereBlock, StudioExtra, StudioGatherBlock, StudioLook, StudioPersonBlock, StudioPoseBlock, StudioScreenBlock, StudioTogetherBlock, StudioTurnBlock, StudioWalkBlock } from '@modelEntities/conversation';
import { canBePart, EVERYONE, innerLists } from '@modelEntities/conversation';
import { isOwn, OWN_CHOSEN, OWN_FIRST, OWN_PARTY, ownNamed, ownUid } from '@modelEntities/ownPokemon';
import type { StudioDirection } from '@modelEntities/eventPlacements';
import type { StudioDoorTarget } from '@modelEntities/job';
import type { StudioMap } from '@modelEntities/map';
import type { StudioEffect } from '@modelEntities/worldLogic';
import type { ProjectData } from '@src/GlobalStateProvider';
import type { MapSize, Tile } from '@utils/map/mapEdits';
import { mapSize } from '@utils/map/mapGround';
import { arrivalOf } from '@utils/map/mapJobs';
import { groundAround, isInside, tileOnMap } from '@utils/map/linkedMaps';
import { neighbours } from '@utils/map/mapThings';
import { BY, Ground, groundOf, straight, type Step } from '@utils/map/paths';
import { joining } from '@utils/memory/companions';
import { gatherTiles } from './gather';
import { inOrder } from './together';
import { secondsOf, wayThrough } from './walks';

// A scene on the stage (Habitat H5.3): from one moment of the story, one start and one answer to every question, who stands where after
// each step, and how they get there. The rules are those of World::Stage and the interpreter's world_stage_… methods in the PSDK fork
// (4_Systems_818_World_Stage.rb): change both. custom/tests/render/scene_moments.tsx writes scenes and moments,
// custom/tests/world/moments_checks.rb plays them in the game's code and compares.
//
// Told in the order of the steps. Whoever walks "meanwhile" is at the end of their way in the next moment already: when exactly they get
// there is only seen by playing (stageTimeline.ts).

/** Someone on the map, whether the scene has to do with them or not */
export type StagePerson = Step & {
  /** what scenes call them: "player", "doran", "map012#7", "+guard" (of a scene inside this one "other+guard"), else the id of the thing */
  key: string;
  name: string;
  /** file in graphics/characters; '': none (the player: nobody knows which one is played) */
  sprite: string;
  /** a tile of the map as their picture */
  tile?: boolean;
  /** background type, "@sailor"; "door" */
  type?: string;
  kind: 'player' | 'person' | 'thing';
  /** false: not on this map now */
  here: boolean;
  /** they have a picture: nobody walks through them */
  solid: boolean;
  /** "keeps its direction": they do not turn to the player who talks to them */
  fixed?: boolean;
  pose?: StudioPoseBlock;
  /** one of the player's own Pokémon (P2) */
  own?: StageOwn;
};
/** A Pokémon of the player at this moment of the story (P2): a scene can show it. key: "own:1", the same one whatever a step calls it */
export type StageOwn = { key: string; name: string; sprite: string; fallen: boolean; /** its names in the story, by uid */ names: number[]; party: boolean };
export type StageCamera = Tile | { who: string };
/** Everything there is to see between two steps */
export type StageSnap = {
  map: StudioMap;
  /** everyone of the map as it was before the scene; `people` has those the scene did something with */
  before: ReadonlyMap<string, StagePerson>;
  people: ReadonlyMap<string, StagePerson>;
  /** who comes along with the player, first the one right behind them */
  along: readonly string[];
  camera: StageCamera;
  screen?: StudioScreenBlock;
  picture?: string;
  /** black bars at the top and bottom (H5.4) */
  bars?: boolean;
  music?: string;
  /** who a name means, once the scene had to do with them: "@sailor" is the same sailor until its end */
  named: ReadonlyMap<string, string>;
  /** another place is shown without the player: the map they are on (H5.3d) */
  elsewhere?: StudioMap;
  /** the Pokémon the player has chosen, as in StageOwn.key (P2) */
  chosen?: string;
};
export type StageWay = { who: string; from: Step; steps: Step[]; pace: StudioWalkBlock['pace']; /** they are gone at its end */ out: boolean; /** behind somebody who walks */ behind: boolean; /** there is no way: the game puts them there at once */ put?: boolean };
export type StageMoment = {
  block: StudioConversationBlock;
  before: StageSnap;
  after: StageSnap;
  /** whom the step is about, as in StagePerson.key */
  who?: string;
  /** who walks in this step; the first one is whom the step is about */
  ways: StageWay[];
  problem?: string;
  /** “at the same time”: what each of its parts does, in the order in which they change something (H5.4) */
  parts?: StageMoment[];
};
export type StageStart = {
  map: StudioMap;
  player: Step;
  /** who "this person" is, as in `key`; '': nobody */
  self: string;
  /** the side "this person" has turned to because the player talked to them */
  turned?: StudioDirection;
  along: string[];
  /** everyone who has a place on a map, also those who are not there now; and who stands near the border on a map beside it (peopleAround) */
  peopleOn: (map: StudioMap) => StagePerson[];
  /** the map beside this one somebody is on, too far from the border to be here as well */
  farFrom?: (map: StudioMap, who: string) => string | undefined;
  /** how somebody is called; '': nobody knows */
  nameOf: (who: string) => string;
  /** the picture of a character who has no place on the map; undefined: there is no such character */
  lookOf: (who: string) => string | undefined;
  /** the picture of an extra */
  extraLook: (extra: StudioExtra) => string;
  /** the player's Pokémon (P2), the party first and in its order, without eggs */
  own?: StageOwn[];
  /** who it is when the player chooses one in this step: the first that fits, as in “Play this scene” */
  chooses?: (block: StudioChoosePokemonBlock) => string | undefined;
  /** tiles between the left and top edge of the screen and what the camera looks at (Game_Player::CENTER_X, CENTER_Y) */
  center?: Tile;
};
export type StagePlay = {
  start: StageSnap;
  moments: Map<string, StageMoment>;
  /** the steps that are played, in order */
  order: string[];
  /** questions, "if" and battles on the way, and what was taken for each */
  forks: { block: StudioConversationBlock; path: number }[];
};

/** What the camera shows, in tiles (Game_Map::NUM_TILE_VIEW_X and _Y) */
export const VIEW: MapSize = { width: 20, height: 15 };
export const CENTER: Tile = { x: (VIEW.width - 1) / 2, y: (VIEW.height - 1) / 2 };
/** Tiles around the screen where a picture still shows (World::Places::MARGIN) */
const MARGIN = 1;
export const PLAYER = 'player';
/** The first in the party: they are numbered in its order */
export const FIRST_OWN = 'own:1';

export const personAt = (snap: StageSnap, key: string) => snap.people.get(key) ?? snap.before.get(key);
/** Everyone who can be seen on the map, those who come along included */
export const everyoneAt = (snap: StageSnap): StagePerson[] => {
  const all = [...snap.before.values()].map((one) => snap.people.get(one.key) ?? one);
  snap.people.forEach((one) => !snap.before.has(one.key) && all.push(one));
  return all.filter(({ here }) => here);
};
/** Of several, the one the player is nearest to: "@sailor" */
const nearest = (snap: StageSnap, all: StagePerson[]) => {
  const from = personAt(snap, PLAYER) ?? { x: 0, y: 0 };
  const far = ({ x, y }: Tile) => Math.abs(x - from.x) + Math.abs(y - from.y);
  return all.reduce<StagePerson | undefined>((best, one) => (best && far(best) <= far(one) ? best : one), undefined);
};
/** What a new step calls somebody (the way back from StagePerson.key). undefined: a step cannot say whom of several it means */
export const callOf = (snap: StageSnap, key: string, self: string): string | undefined => {
  const own = personAt(snap, key)?.own;
  if (own) {
    if (snap.chosen === key) return OWN_CHOSEN;
    if (own.names.length) return ownNamed(own.names[0]);
    return own.key === FIRST_OWN ? OWN_FIRST : undefined;
  }
  if (key === PLAYER || key.startsWith('+')) return key;
  if (!key.includes('#')) return key;
  if (key === self) return 'this';
  const { type } = personAt(snap, key) ?? {};
  if (!type?.startsWith('@')) return undefined;
  const known = snap.named.get(type) ?? nearest(snap, everyoneAt(snap).filter((one) => one.type === type))?.key;
  return known === key ? type : undefined;
};
/** What the camera looks at, in tiles (between two tiles while somebody walks) */
export const lookedAt = (snap: StageSnap): Tile => {
  const { camera } = snap;
  return 'who' in camera ? personAt(snap, camera.who) ?? personAt(snap, PLAYER) ?? { x: 0, y: 0 } : camera;
};

/** Why a step about the whole party is left out */
const NOBODY = 'Nobody of the party is in the picture at this moment: the game leaves this step out. Put “The party gathers” before it.';
const same = (a: Tile, b: Tile) => a.x === b.x && a.y === b.y;
const tileText = ({ x, y }: Tile) => `(${x}, ${y})`;
const back = (direction: number) => (10 - direction) as StudioDirection;
/** The side on which something is, seen from a tile (Game_Character#turn_toward_character) */
export const sideTo = (from: Tile, to: Tile): StudioDirection | undefined => {
  const [byX, byY] = [to.x - from.x, to.y - from.y];
  if (!byX && !byY) return undefined;
  return Math.abs(byX) > Math.abs(byY) ? (byX > 0 ? 6 : 4) : byY > 0 ? 2 : 8;
};
const beside = ({ x, y }: Tile, direction: StudioDirection, tiles = 1): Tile => ({ x: x + BY[direction][0] * tiles, y: y + BY[direction][1] * tiles });
const SIDES = [2, 4, 6, 8] as const;

/** Can the player stand on a tile? */
const freeFor = (map: StudioMap, people: StagePerson[]) => {
  const ground = groundOf(map);
  const size = mapSize(map);
  return (tile: Tile) => tile.x >= 0 && tile.y >= 0 && tile.x < size.width && tile.y < size.height && (!ground || ground.open(tile.x, tile.y, 0)) && !people.some((one) => one.here && one.solid && same(one, tile));
};
/** The tile on one side of somebody, looking at them; across a counter two tiles away. undefined: nobody can stand there (World::ScenePlay.on_side) */
export const standOnSide = (map: StudioMap, people: StagePerson[], at: Tile, side: StudioDirection): Step | undefined => {
  const free = freeFor(map, people);
  const near = beside(at, side);
  const far = beside(at, side, 2);
  const to = groundOf(map)?.counter(near.x, near.y) && free(far) ? far : near;
  return free(to) ? { ...to, direction: back(side) } : undefined;
};
/** The nearest free tile to somebody, in front of them first; across a counter (World::ScenePlay.beside) */
export const standBeside = (map: StudioMap, people: StagePerson[], at: Step): Step => {
  const ground = groundOf(map);
  const free = freeFor(map, people);
  const [dx, dy] = BY[at.direction] ?? BY[2];
  const around = [-4, -3, -2, -1, 0, 1, 2, 3, 4].flatMap((x) => [-4, -3, -2, -1, 0, 1, 2, 3, 4].map((y) => ({ x, y }))).filter(({ x, y }) => x || y);
  const rank = ({ x, y }: Tile) => [Math.abs(x) + Math.abs(y), -(x * dx + y * dy)];
  around.sort((a, b) => rank(a)[0] - rank(b)[0] || rank(a)[1] - rank(b)[1]);
  const across = ground?.counter(at.x + dx, at.y + dy) ? { x: dx * 2, y: dy * 2 } : undefined;
  const by = [...(across ? [across] : []), ...around].find(({ x, y }) => free({ x: at.x + x, y: at.y + y })) ?? { x: 0, y: 0 };
  const to = { x: at.x + by.x, y: at.y + by.y };
  return { ...to, direction: sideTo(to, at) ?? back(at.direction) };
};

type Follower = { who: string; leader: string; /** how many are between them and the leader, plus one */ place: number; /** length of the leader's trail when they began */ from: number };
type State = StageSnap & {
  /** tiles somebody left since the scene has to do with them */
  trails: ReadonlyMap<string, readonly Tile[]>;
  followers: readonly Follower[];
  /** who keeps looking to a side, or at whom (by their keys), also after that one has left */
  looking: ReadonlyMap<string, StudioLook>;
  /** set out "meanwhile", nobody waited since */
  busy: ReadonlySet<string>;
  /** the scene has ended, or went back to a heading */
  over: boolean;
  /** while another place is shown: how the player and those with them stood, and the tile the camera goes "back" to */
  away?: { home: StudioMap; player: StagePerson; along: readonly string[]; seen: readonly StagePerson[]; tile: Tile };
  /** everyone who comes along with the player, also those the scene has to itself now ($world.companions): their places do not count */
  company: readonly string[];
  /** maps that were shown before, as the scene left them: until its end, or until the player goes somewhere else */
  others: ReadonlyMap<StudioMap, Scenery>;
};
/** All a scene knows about one map */
type Scenery = Pick<State, 'map' | 'before' | 'people' | 'named' | 'trails' | 'followers' | 'looking'>;

type Project = Pick<ProjectData, 'maps' | 'mapLinks' | 'eventPlacements' | 'conversations'>;
/**
 * @param assume which path of a question, "if" or battle is taken (position in innerLists), by block id
 */
export const stageMoments = (conversation: StudioConversation, project: Project, start: StageStart, assume: Record<string, number> = {}): StagePlay => {
  const data = project as ProjectData;
  const moments = new Map<string, StageMoment>();
  const order: string[] = [];
  const forks: StagePlay['forks'] = [];

  const baseOf = (map: StudioMap) => new Map(start.peopleOn(map).map((one) => [one.key, one]));
  const player = (at: Step): StagePerson => ({ ...at, key: PLAYER, name: 'Player', sprite: '', kind: 'player', here: true, solid: true });

  /** Whoever comes along walks in the player's steps; before the first one they stand behind them */
  const line = (state: State): State => {
    const leader = personAt(state, PLAYER);
    if (!state.along.length || !leader) return state;
    const people = new Map(state.people);
    const trail = state.trails.get(PLAYER) ?? [];
    const ground = groundOf(state.map);
    state.along.forEach((key, i) => {
      const own = personAt(state, key) ?? somebody(key);
      if (!own) return;
      if (!leader.here) return void people.set(key, { ...own, here: false }); // nobody walks behind somebody who is not shown
      // the player only looks somewhere else: nobody moves
      const front = i ? people.get(state.along[i - 1]) ?? leader : leader;
      if (state.people.has(key) && own.here && !own.solid && Math.abs(own.x - front.x) + Math.abs(own.y - front.y) === 1) return;
      const left = trail[trail.length - 1 - i];
      const behind = beside(leader, back(leader.direction), i + 1 - trail.length);
      const tile = left ?? (ground && !ground.open(behind.x, behind.y, 0) ? leader : behind);
      people.set(key, { ...own, x: tile.x, y: tile.y, direction: sideTo(tile, i ? personAt({ ...state, people }, state.along[i - 1]) ?? leader : leader) ?? leader.direction, here: true, solid: false });
    });
    return { ...state, people };
  };
  /** Someone who is not on this map at all */
  const somebody = (key: string): StagePerson | undefined => {
    const sprite = start.lookOf(key);
    return sprite === undefined ? undefined : { key, name: start.nameOf(key), sprite, x: 0, y: 0, direction: 2, kind: 'person', here: false, solid: true };
  };

  // ---- who ------------------------------------------------------------------------------------------------------------------------------------

  /** Which of the player's Pokémon a step means (World::Own.meant). One with a name nobody knows of is there by that name only */
  const ownOf = (chosen: string | undefined, who: string): StageOwn | undefined => {
    const all = start.own ?? [];
    const uid = ownUid(who);
    if (uid !== undefined) return all.find(({ names }) => names.includes(uid)) ?? { key: `own:name${uid}`, name: start.nameOf(who) || 'named', sprite: '', fallen: false, names: [uid], party: false };
    const party = all.filter((one) => one.party);
    // a When may have found one before: the first is the example for it
    return (who === OWN_CHOSEN ? all.find(({ key }) => key === chosen) : undefined) ?? party[0];
  };
  const keyOf = (who: string, scope: string, chosen?: string) => (who === 'this' || !who ? start.self : who.startsWith('+') ? `${scope}${who}` : isOwn(who) ? ownOf(chosen, who)?.key ?? who : who);
  /** Who a step means, when they are there (Interpreter#world_scene_person) */
  const find = (state: State, who: string, scope: string): StagePerson | undefined => {
    const key = keyOf(who, scope, state.chosen);
    const known = state.named.get(key);
    const one = known !== undefined ? personAt(state, known) : key.startsWith('@') ? nearest(state, everyoneAt(state).filter(({ type }) => type === key)) : personAt(state, key);
    return one?.here ? one : undefined;
  };
  const nameOf = (who: string, scope: string) => {
    if (isOwn(who)) return start.nameOf(who).replace(/^the/, 'The') || 'This Pokémon';
    const key = keyOf(who, scope);
    if (key === PLAYER) return 'The player';
    if (key.includes('+')) return (scope ? data.conversations?.[scope] : conversation)?.cast?.find((extra) => key.endsWith(`+${extra.key}`))?.name ?? key;
    return (key && start.nameOf(key)) || 'This person';
  };

  /** Why a step cannot find somebody */
  const missing = (state: State, who: string, scope: string) => {
    if (isOwn(who)) return `${nameOf(who, scope)} is not in the picture at this moment`;
    if (state.away && keyOf(who, scope) === PLAYER) return 'The player is not there: the place is only shown';
    const far = start.farFrom?.(state.map, keyOf(who, scope));
    return far ? `${nameOf(who, scope)} is on ${far}, too far from the border to be here as well` : `${nameOf(who, scope)} is not here at this moment`;
  };

  const put = (state: State, one: StagePerson): State => ({ ...state, people: new Map(state.people).set(one.key, one) });
  /** They are the scene's from here on (World::Stage.borrow): who came along stops where they are */
  const borrow = (state: State, one: StagePerson, who: string, scope: string): State => {
    const key = keyOf(who, scope, state.chosen);
    const next = state.named.has(key) ? state : { ...state, named: new Map(state.named).set(key, one.key) };
    // somebody who is with the player appears in another part of their map
    if (state.away?.along.includes(one.key) && state.map === state.away.home) return { ...next, away: { ...state.away, along: state.away.along.filter((other) => other !== one.key) } };
    return state.along.includes(one.key) ? { ...next, along: next.along.filter((other) => other !== one.key) } : next;
  };
  const lookTo = (state: State, one: StagePerson, look: StudioLook, scope: string): StagePerson => {
    if ('direction' in look) return { ...one, direction: look.direction };
    const other = find(state, look.who, scope);
    const side = other && sideTo(one, other);
    return side ? { ...one, direction: look.away ? back(side) : side } : one;
  };
  const keeping = (state: State, people: StagePerson[], { look, keep }: StudioTurnBlock, scope: string): State['looking'] => {
    const looking = new Map(state.looking);
    const other = 'who' in look ? find(state, look.who, scope) : undefined;
    const kept = !keep ? undefined : 'direction' in look ? look : other && { who: other.key, away: look.away };
    people.forEach(({ key }) => (kept ? looking.set(key, kept) : looking.delete(key)));
    return looking;
  };
  const without = <T,>(map: ReadonlyMap<string, T>, key: string): ReadonlyMap<string, T> => {
    if (!map.has(key)) return map;
    const next = new Map(map);
    next.delete(key);
    return next;
  };

  // ---- where ------------------------------------------------------------------------------------------------------------------------------------

  const linked = new Map<StudioMap, ReturnType<typeof neighbours>>();
  /** A place as it is on this map, also on one linked beside it (World::Stage.tile) */
  const tileOf = (state: State, to: StudioDoorTarget): (Tile & { direction: number }) | undefined => {
    const at = arrivalOf(data, to);
    if (!at) return undefined;
    if (at.map === state.map) return at;
    if (!linked.has(state.map)) linked.set(state.map, neighbours(data, state.map));
    const near = linked.get(state.map)?.find(({ map }) => map === at.map);
    return near && { x: at.x + near.rect.x, y: at.y + near.rect.y, direction: at.direction };
  };
  const grounds = new Map<StudioMap, Ground | undefined>();
  const aroundOf = (map: StudioMap) => {
    if (!grounds.has(map)) grounds.set(map, groundAround(data, map));
    return grounds.get(map);
  };
  /** On a map linked beside this one */
  const beyond = (state: State, tile: Tile) => !isInside(mapSize(state.map), tile);
  /** On a map beside this one whose ground nobody knows, as it was never converted */
  const blind = (state: State, tile: Tile) => beyond(state, tile) && !groundOf(tileOnMap(data, state.map, tile).map);
  /** Only the player stays on this map: the next one would be loaded */
  const groundFor = (state: State, one: StagePerson) => (one.key === PLAYER ? groundOf(state.map) : aroundOf(state.map));
  /** A wall, also one on the map beside this one */
  const wall = (state: State, { x, y }: Tile) => {
    const ground = aroundOf(state.map);
    return !!ground?.knows(x, y) && !ground.open(x, y, 0);
  };
  const standsOn = (state: State, tile: Tile, except: string) => everyoneAt(state).some((one) => one.key !== except && one.solid && same(one, tile));
  const open = (ground: Ground | undefined, state: State, tile: Tile) => {
    return !beyond(state, tile) && (!ground || ground.open(tile.x, tile.y, 0));
  };
  const sidesOf = (state: State, other: StagePerson, walker: string) => {
    const around = SIDES.map((side) => beside(other, side));
    const free = around.filter((tile) => !standsOn(state, tile, walker));
    return free.length ? free : around;
  };
  /** The tile next to somebody where someone is put (World::Stage::Target#fallback) */
  const entry = (state: State, other: StagePerson, walker: string): Tile => {
    const front = beside(other, other.direction);
    const ground = groundOf(state.map);
    return [front, ...sidesOf(state, other, walker)].find((tile) => open(ground, state, tile) && !standsOn(state, tile, walker)) ?? front;
  };
  /** What the camera shows, and a bit more */
  const inPicture = (state: State, { x, y }: Tile) => {
    const at = lookedAt(state);
    const { x: byX, y: byY } = start.center ?? CENTER;
    const [left, top] = [at.x - byX, at.y - byY];
    return x > left - 1 - MARGIN && x < left + VIEW.width + MARGIN && y > top - 1 - MARGIN && y < top + VIEW.height + MARGIN + 1;
  };
  /** Where somebody has left the picture (World::Stage.out_of_the_picture) */
  const isOutside = (state: State) => {
    const at = lookedAt(state);
    const { x: byX, y: byY } = start.center ?? CENTER;
    const [left, top] = [Math.floor(at.x - byX), Math.floor(at.y - byY)];
    return ({ x, y }: Tile) => x < left - MARGIN || x > left + VIEW.width + MARGIN || y < top - MARGIN || y > top + VIEW.height + MARGIN + 1;
  };
  /** The tiles just outside of the picture; where all of the map is in it: its doors and its edge */
  const waysOut = (state: State, walker: string): Tile[][] => {
    const { width, height } = mapSize(state.map);
    const ground = groundOf(state.map);
    const all = Array.from({ length: width * height }, (_, i) => ({ x: i % width, y: Math.floor(i / width) }));
    const left = isOutside(state);
    // the picture may end on the map beside this one
    const more = aroundOf(state.map)?.margin ?? 0;
    const around = more ? Array.from({ length: (width + more * 2) * (height + more * 2) }, (_, i) => ({ x: (i % (width + more * 2)) - more, y: Math.floor(i / (width + more * 2)) - more })) : all;
    const outside = around.filter((tile) => left(tile) && SIDES.some((side) => !left(beside(tile, side))));
    const doors = everyoneAt(state).filter(({ type }) => type === 'door');
    const edge = [...doors.map((door) => (open(ground, state, door) ? door : beside(door, door.direction))), ...all.filter(({ x, y }) => !x || !y || x === width - 1 || y === height - 1)];
    return [outside, edge.filter((tile) => open(ground, state, tile) && !standsOn(state, tile, walker))];
  };

  // ---- walking ----------------------------------------------------------------------------------------------------------------------------------

  /** Whom somebody goes round; who set out meanwhile is somewhere else by then */
  const inTheWay = (state: State, walker: string) => everyoneAt(state).filter((other) => other.key !== walker && other.solid && !state.busy.has(other.key));
  const leave = (state: State, one: StagePerson, tiles: readonly Tile[]): State => ({ ...state, trails: new Map(state.trails).set(one.key, [...(state.trails.get(one.key) ?? []), ...tiles.map(({ x, y }) => ({ x, y }))]) });
  /** Those behind somebody go where that one went; whoever is behind them too */
  const followOn = (state: State, leader: string, pace: StudioWalkBlock['pace'], out: boolean, ways: StageWay[]): State => {
    let next = state;
    state.followers.filter((one) => one.leader === leader).forEach((follower) => {
      const one = personAt(next, follower.who);
      const trail = next.trails.get(leader) ?? [];
      if (!one?.here) return;
      const last = out ? trail.length - 1 : trail.length - follower.place;
      if (last < follower.from) return;
      // from where they are to the first tile of the trail, then along it
      const known = trail.findIndex((tile, i) => i >= follower.from && same(tile, one));
      const tiles = trail.slice(known >= 0 ? known + 1 : follower.from, last + 1);
      const steps: Step[] = [];
      let at: Step = one;
      tiles.forEach((tile) => {
        const direction = sideTo(at, tile) ?? at.direction;
        if (Math.abs(tile.x - at.x) + Math.abs(tile.y - at.y) > 1) {
          const ground = groundFor(next, one);
          steps.push(...((ground && wayThrough(ground, at, [], [tile], inTheWay(next, one.key)).steps) ?? [{ ...tile, direction: at.direction }])); // no way: put there
        } else if (!same(at, tile)) steps.push({ ...tile, direction });
        at = steps[steps.length - 1] ?? at;
      });
      ways.push({ who: one.key, from: one, steps, pace, out, behind: true });
      next = leave(put(next, { ...one, ...at, here: !out, pose: undefined }), one, [one, ...steps.slice(0, -1)].slice(0, steps.length));
      if (out) next = leave(next, one, [at]);
      next = followOn(next, one.key, pace, out, ways);
    });
    return { ...next, followers: next.followers.filter((one) => one.leader !== leader) };
  };

  type Told = { state: State; ways?: StageWay[]; problem?: string };
  const walk = (now: State, block: StudioWalkBlock, scope: string): Told => {
    const { to } = block;
    const found = find(now, block.who, scope);
    if (!found) return { state: now, problem: `${missing(now, block.who, scope)}: the game leaves this step out. Put “appears” before it.` };
    if (!to) return { state: now };
    let state = borrow(now, found, block.who, scope);
    const one: StagePerson = { ...found, pose: undefined };
    const ground = groundFor(state, one);
    /** they stay, but the step was theirs */
    const nothing = (problem?: string): Told => ({ state, problem });

    if (to.kind === 'behind') {
      const leader = find(state, to.who, scope);
      if (!leader || leader.key === one.key) return nothing(`${missing(state, to.who, scope)}: nobody can walk behind them.`);
      state = borrow(state, leader, to.who, scope);
      for (let at: Follower | undefined = state.followers.find(({ who }) => who === leader.key); at; at = state.followers.find(({ who }) => who === at?.leader))
        if (at.leader === one.key) return nothing(`${nameOf(to.who, scope)} walks behind ${nameOf(block.who, scope)} already.`);
      const others = state.followers.filter(({ who }) => who !== one.key);
      const place = others.filter((other) => other.leader === leader.key).length + 1;
      const from = state.trails.get(leader.key)?.length ?? 0;
      state = { ...state, followers: [...others, { who: one.key, leader: leader.key, place, from }], looking: without(state.looking, one.key) };
      const tile = beside(leader, back(leader.direction), place);
      if (same(tile, one) || !open(ground, state, tile) || standsOn(state, tile, one.key)) return { state: put(state, one) };
      const steps = (ground && wayThrough(ground, one, [], [tile], inTheWay(state, one.key)).steps) ?? [{ ...tile, direction: one.direction }];
      const end = steps[steps.length - 1] ?? one;
      return { state: leave(put(state, { ...one, ...end }), one, [one, ...steps.slice(0, -1)]), ways: [{ who: one.key, from: found, steps, pace: 'walk', out: false, behind: true }] };
    }

    state = { ...state, followers: state.followers.filter(({ who }) => who !== one.key), looking: without(state.looking, one.key) };
    let problem: string | undefined;
    let goals: Tile[][] = [];
    /** where they are put when there is no way */
    let otherwise: Tile | undefined;
    let person: StagePerson | undefined;
    if (to.kind === 'place') {
      const tile = tileOf(state, to.at);
      if (!tile) return nothing('This place is not on the map the scene is on now: the game leaves this step out. Use “Go to” first.');
      goals = [[tile]];
      otherwise = tile;
      if (wall(state, tile)) problem = `The tile ${tileText(tile)} is a wall.`;
      else if (standsOn(state, tile, one.key)) problem = `Somebody stands on the tile ${tileText(tile)} already.`;
    } else if (to.kind === 'steps') {
      const tiles = ground ? straight(ground, one, to.direction, to.count) : Array.from({ length: to.count }, (_, i) => beside(one, to.direction, i + 1));
      otherwise = tiles[tiles.length - 1] ?? one;
      goals = [[otherwise]];
      if (tiles.length < to.count) problem = `Only ${tiles.length} of ${to.count} steps: then there is something in the way.`;
    } else if (to.kind === 'person') {
      person = find(state, to.who, scope);
      if (!person || person.key === one.key) return nothing(person ? 'They cannot walk to themselves.' : `${missing(state, to.who, scope)}: nobody can walk to them.`);
      goals = [...(to.side === 'front' ? [[beside(person, person.direction)]] : []), sidesOf(state, person, one.key)];
      otherwise = entry(state, person, one.key);
    } else {
      if (one.kind === 'player') return nothing('The player cannot leave the picture: take them somewhere with “Go to”.');
      goals = waysOut(state, one.key);
    }

    if (one.key === PLAYER && otherwise && beyond(state, otherwise)) problem ??= 'The player cannot walk over the border of two maps in a scene: use “Go to”.';

    const people = inTheWay(state, one.key);
    const via = to.kind === 'steps' ? [] : (block.via ?? []).flatMap(({ map, x, y }) => tileOf(state, { map, x, y, direction: 0, door: 0, spot: '' }) ?? []);
    let steps: Step[] = [];
    let nowhere = false;
    if (ground && !blind(state, one) && !(otherwise && blind(state, otherwise))) {
      let way = wayThrough(ground, one, via, goals[0], people);
      for (const more of goals.slice(1)) if (!way.steps && more.length) way = wayThrough(ground, one, via, more, people);
      if (way.missed.length) problem ??= `There is no way through ${way.missed.map(tileText).join(', ')}: the game leaves ${way.missed.length > 1 ? 'these tiles' : 'this tile'} out.`;
      steps = way.steps ?? way.reached;
      const at = steps[steps.length - 1] ?? one;
      if (!way.steps) {
        nowhere = true;
        problem ??= to.kind === 'out' ? 'There is no way out of the picture: the game takes them away at once.' : `There is no way from ${tileText(at)} to there: the game puts them there at once.`;
        if (otherwise && !same(otherwise, at)) steps = [...steps, { x: otherwise.x, y: otherwise.y, direction: at.direction }];
      }
    } else if (otherwise) steps = [{ x: otherwise.x, y: otherwise.y, direction: one.direction }]; // no ground is known: neither is the way

    const out = to.kind === 'out';
    let end: StagePerson = { ...one, ...(steps[steps.length - 1] ?? {}), here: !out };
    if (person) end = { ...end, direction: sideTo(end, person) ?? end.direction };
    if (block.look && !out) end = lookTo(put(state, end), end, block.look, scope);
    const ways: StageWay[] = [{ who: one.key, from: found, steps, pace: block.pace, out, behind: false, ...(nowhere && { put: true }) }];
    state = leave(put(state, end), one, [one, ...steps.slice(0, -1)].slice(0, steps.length));
    if (out) state = leave(state, one, [end]);
    if (steps.length || out) state = followOn(state, one.key, block.pace, out, ways);
    return { state: { ...state, busy: block.wait ? new Set() : new Set(state.busy).add(one.key) }, ways, problem };
  };

  // ---- coming and going -------------------------------------------------------------------------------------------------------------------------------

  const appear = (state: State, block: StudioPersonBlock, scope: string): Told => {
    const { to } = block;
    if (!to) return { state };
    const key = keyOf(block.who, scope, state.chosen);
    if (block.who === OWN_PARTY) return { state, problem: 'The whole party cannot appear on one tile: use “The party gathers”.' };
    if (state.away && key === PLAYER) return { state, problem: `${missing(state, PLAYER, scope)}. Put “back to the player” before it.` };
    let tile: Tile | undefined;
    let direction = 0;
    if (to.kind === 'place') {
      const at = tileOf(state, to.at);
      if (!at) return { state, problem: 'This place is not on the map the scene is on now: the game leaves this step out. Use “Go to” first.' };
      ({ direction } = at);
      tile = at;
    } else {
      const other = find(state, to.who, scope);
      if (!other) return { state, problem: `${missing(state, to.who, scope)}: nobody can appear beside them.` };
      tile = entry(state, other, state.named.get(key) ?? key);
      direction = SIDES.find((side) => same(beside(tile as Tile, side), other)) ?? 0;
    }
    const known = state.named.get(key);
    let one = known !== undefined ? personAt(state, known) : key.startsWith('@') ? find(state, block.who, scope) ?? nearest(state, [...state.before.values()].filter((other) => !other.here && other.type === key)) : personAt(state, key);
    if (!one && key.includes('+')) {
      const extra = (scope ? data.conversations?.[scope] : conversation)?.cast?.find((other) => key.endsWith(`+${other.key}`));
      const sprite = extra && start.extraLook(extra);
      one = extra && { key, name: extra.name, sprite: sprite ?? '', x: 0, y: 0, direction: 2, kind: 'picture' in extra.look ? 'thing' : 'person', here: false, solid: true };
    }
    if (!one && isOwn(block.who)) one = bodyOf(ownOf(state.chosen, block.who));
    one ??= somebody(key);
    if (!one) return { state, problem: `${nameOf(block.who, scope)} does not exist here: the game leaves this step out.` };
    const problem = to.kind === 'place' && wall(state, tile) ? `The tile ${tileText(tile)} is a wall.` : standsOn(state, tile, one.key) ? `Somebody stands on the tile ${tileText(tile)} already.` : undefined;
    const next = borrow(state, one, block.who, scope);
    // someone who was put somewhere: who walks behind them goes there as well
    const ways: StageWay[] = [];
    const moved = one.here ? followOn(leave(next, one, [one]), one.key, 'walk', false, ways) : next;
    // who comes along does not walk back along the way to there
    const trails = key === PLAYER ? without(moved.trails, PLAYER) : moved.trails;
    return { ways, state: { ...put({ ...moved, trails }, { ...one, x: tile.x, y: tile.y, direction: block.direction || ((direction || 2) as StudioDirection), here: true, solid: true }), looking: without(moved.looking, one.key), followers: moved.followers.filter(({ who }) => who !== one?.key) }, problem };
  };
  /** Somebody in the picture for one of the player's Pokémon (World::Own.body) */
  const bodyOf = (own: StageOwn | undefined): StagePerson | undefined => own && { key: own.key, name: own.name, sprite: own.sprite, x: 0, y: 0, direction: 2, kind: 'person', here: false, solid: true, own };
  /** Those of the party that are in the picture */
  const partyIn = (state: State) => (start.own ?? []).flatMap(({ key, party }) => { const one = party ? personAt(state, key) : undefined; return one?.here ? [one] : []; });
  /** “The party gathers” (world_stage_gather) */
  const gather = (state: State, { around, fallen }: StudioGatherBlock, scope: string): Told => {
    if (!around) return { state };
    const at = around.kind === 'place' ? tileOf(state, around.at) : find(state, around.who, scope);
    if (!at) return { state, problem: around.kind === 'place' ? 'This place is not on the map the scene is on now: the game leaves this step out. Use “Go to” first.' : `${missing(state, around.kind === 'person' ? around.who : '', scope)}: nobody can gather around them.` };
    const everyone = everyoneAt(state);
    const out = (start.own ?? []).filter((own) => own.party && (fallen || !own.fallen) && !personAt(state, own.key)?.here);
    const doors = everyone.filter(({ type }) => type === 'door').flatMap((door) => [door, beside(door, door.direction)]);
    // a map that was never converted: nobody knows its walls
    const ground = groundOf(state.map) ?? new Ground({ ...mapSize(state.map), tileByTileId: [], layerData: [] });
    const tiles = gatherTiles(ground, at, { taken: everyone.filter(({ solid }) => solid), own: everyone.filter(({ own }) => own), doors });
    const next = out.slice(0, tiles.length).reduce<State>((now, own, i) => {
      const one = { ...(bodyOf(own) as StagePerson), ...tiles[i], direction: sideTo(tiles[i], at) ?? 2, here: true };
      return { ...put(now, one), looking: without(now.looking, own.key), followers: now.followers.filter(({ who }) => who !== own.key) };
    }, state);
    return { state: next, ...(out.length > tiles.length && { problem: `There is room for ${tiles.length || 'nobody'}${tiles.length ? ` of ${out.length}` : ''} here: the others stay out.` }) };
  };
  const change = (state: State, effects: StudioEffect[]): State =>
    joining(effects, start.self).reduce((now, { who, joins }) => {
      const company = [...now.company.filter((key) => key !== who), ...(joins ? [who] : [])];
      // seen when the player is seen again
      if (now.away) return { ...now, company, away: { ...now.away, along: [...now.away.along.filter((key) => key !== who), ...(joins ? [who] : [])] } };
      const along = now.along.filter((key) => key !== who);
      if (joins) return { ...now, company, along: [...along, who], followers: now.followers.filter((one) => one.who !== who), looking: without(now.looking, who), named: without(now.named, who) };
      const one = personAt(now, who);
      return along.length === now.along.length || !one ? { ...now, company } : { ...put(now, { ...one, solid: true }), along, company };
    }, state);

  // ---- the steps ---------------------------------------------------------------------------------------------------------------------------------------

  /** Whoever walks meanwhile has arrived */
  const settled = (state: State): State => (state.busy.size ? { ...state, busy: new Set() } : state);

  /** Which way it goes on: as was assumed, else the first one after which the scene goes on */
  const pathOf = (block: StudioConversationBlock) => {
    const lists = innerLists(block);
    const asked = assume[block.id];
    if (asked !== undefined && lists[asked]) return asked;
    return Math.max(0, lists.findIndex((list) => !list.some(({ kind }) => kind === 'end' || kind === 'jump')));
  };

  // ---- somewhere else (World::Elsewhere) --------------------------------------------------------------------------------------------------------------------

  const sceneryOf = ({ map, before, people, named, trails, followers, looking }: State): Scenery => ({ map, before, people, named, trails, followers, looking });
  /** Everyone at their places, without those who are with the player by now */
  const placesOn = ({ company }: State, map: StudioMap) => new Map([...baseOf(map)].map(([key, one]) => [key, company.includes(key) ? { ...one, here: false } : one]));
  /** The map as the scene left it, or as it is at this moment; the one shown before stays as it is */
  const changeTo = (state: State, map: StudioMap): State => {
    if (map === state.map) return state;
    const others = new Map(state.others).set(state.map, sceneryOf(state));
    const known = others.get(map) ?? { map, before: placesOn(state, map), people: new Map(), named: new Map(), trails: new Map(), followers: [], looking: new Map() };
    others.delete(map);
    return { ...state, ...known, others };
  };
  const show = (state: State, { to }: StudioElsewhereBlock): Told => {
    const at = to && arrivalOf(data, to);
    const own = state.away?.player ?? personAt(state, PLAYER);
    if (!at || !own) return { state, problem: to ? 'This map does not exist: the game leaves this step out.' : undefined };
    const tile = { x: at.x, y: at.y };
    let next: State = settled(state);
    if (next.away) next = { ...next, away: { ...next.away, tile } };
    else {
      const seen = next.along.flatMap((key) => personAt(next, key) ?? []);
      next = { ...seen.reduce((now, one) => put(now, { ...one, here: false }), next), along: [], away: { home: state.map, player: own, along: state.along, seen, tile } };
    }
    next = changeTo(next, at.map);
    // they are only looked for where the camera is: "the nearest sailor"
    return { state: { ...put(next, { ...own, ...tile, here: false, solid: false }), camera: tile } };
  };
  const comeBack = (state: State): State => {
    const { away } = state;
    if (!away) return state;
    let next = changeTo(settled(state), away.home);
    next = { ...put(next, away.player), away: undefined, along: away.along, camera: { who: PLAYER } };
    // who was with them is again, or has stayed behind meanwhile and stands there until the scene is over
    const lent = new Set(next.named.values());
    next = away.seen.filter(({ key }) => !lent.has(key)).reduce((now, one) => put(now, { ...one, solid: !away.along.includes(one.key) }), next);
    const joined = away.along.filter((key) => !away.seen.some((one) => one.key === key));
    return joined.reduce((now, key) => ({ ...now, followers: now.followers.filter(({ who }) => who !== key), looking: without(now.looking, key), named: without(now.named, key) }), next);
  };

  const goTo = (now: State, to: StudioDoorTarget | null): Told => {
    // the player goes from where they really are; what was shown is forgotten
    const state: State = to && arrivalOf(data, to) ? { ...comeBack(now), others: new Map() } : now;
    const at = to && arrivalOf(data, to);
    const own = personAt(state, PLAYER);
    if (!at || !own) return { state, problem: to ? 'This map does not exist: the game leaves this step out.' : undefined };
    const placed = { ...own, x: at.x, y: at.y, direction: (at.direction || own.direction) as StudioDirection };
    const clean = { ...settled(state), camera: { who: PLAYER }, trails: without(state.trails, PLAYER) };
    // on the same map everybody stays where they are
    if (at.map === state.map) return { state: put(clean, placed) };
    return { state: { ...clean, along: state.company, map: at.map, before: placesOn(state, at.map), people: new Map([[PLAYER, placed]]), named: new Map(), trails: new Map(), followers: [], looking: new Map() } };
  };

  /** One step without what is inside of it */
  const step = (state: State, block: StudioConversationBlock, scope: string): Told => {
    switch (block.kind) {
      case 'walk':
        return walk(state, block, scope);
      case 'person': {
        if (block.do === 'appear') return appear(state, block, scope);
        if (block.who === OWN_PARTY) {
          const all = partyIn(state);
          return all.length ? { state: all.reduce<State>((now, one) => ({ ...put(now, { ...one, here: false }), followers: now.followers.filter(({ who }) => who !== one.key) }), state) } : { state, problem: NOBODY };
        }
        const one = find(state, block.who, scope);
        if (!one) return { state, problem: `${missing(state, block.who, scope)}: the game leaves this step out.` };
        return { state: { ...put(borrow(state, one, block.who, scope), { ...one, here: false }), followers: state.followers.filter(({ who }) => who !== one.key) } };
      }
      case 'turn': {
        if (block.who === EVERYONE) {
          const all = everyoneAt(state).filter((one) => one.kind === 'person' && inPicture(state, one) && !state.busy.has(one.key));
          const looking = keeping(state, all, block, scope);
          return { state: all.reduce<State>((now, one) => put(now, lookTo(now, one, block.look, scope)), { ...state, along: [], looking }) };
        }
        if (block.who === OWN_PARTY) {
          const all = partyIn(state);
          const looking = keeping(state, all, block, scope);
          return all.length ? { state: all.reduce<State>((now, one) => put(now, lookTo(now, one, block.look, scope)), { ...state, looking }) } : { state, problem: NOBODY };
        }
        const one = find(state, block.who, scope);
        if (!one) return { state, problem: `${missing(state, block.who, scope)}: the game leaves this step out.` };
        if ('who' in block.look && !find(state, block.look.who, scope)) return { state: borrow(state, one, block.who, scope), problem: `${missing(state, block.look.who, scope)}: nobody can look at them.` };
        const looking = keeping(state, [one], block, scope);
        return { state: { ...put(borrow(state, one, block.who, scope), lookTo(state, one, block.look, scope)), looking } };
      }
      case 'pose': {
        const one = find(state, block.who, scope);
        if (!one) return { state, problem: `${missing(state, block.who, scope)}: the game leaves this step out.` };
        return { state: put(borrow(state, one, block.who, scope), { ...one, pose: block.do === 'take' && block.picture ? block : undefined }) };
      }
      case 'hop': {
        if (block.who === OWN_PARTY) return partyIn(state).length ? { state: { ...state, followers: state.followers.filter(({ who }) => !partyIn(state).some(({ key }) => key === who)) } } : { state, problem: NOBODY };
        const one = find(state, block.who, scope);
        return one ? { state: { ...borrow(state, one, block.who, scope), followers: state.followers.filter(({ who }) => who !== one.key) } } : { state, problem: `${missing(state, block.who, scope)}: the game leaves this step out.` };
      }
      case 'camera': {
        if (block.do === 'back') return { state: { ...state, camera: state.away?.tile ?? { who: PLAYER } } };
        if (!block.to) return { state };
        if (block.to.kind === 'person') {
          const one = find(state, block.to.who, scope);
          if (!one) return { state, problem: `${missing(state, block.to.who, scope)}: the camera has nothing to look at.` };
          return { state: { ...state, camera: block.do === 'follow' ? { who: one.key } : { x: one.x, y: one.y } } };
        }
        const tile = tileOf(state, block.to.at);
        return tile ? { state: { ...state, camera: { x: tile.x, y: tile.y } } } : { state, problem: state.away ? 'This is not on the map that is shown now: the game leaves this step out. Use another “meanwhile” first.' : 'The camera cannot look at another map than the one the player is on: the game leaves this step out. Use “meanwhile, somewhere else”, or “Go to” first.' };
      }
      case 'screen':
        if (block.do === 'bars' || block.do === 'bars_away') return { state: { ...state, bars: block.do === 'bars' } };
        return { state: block.do === 'dark' || block.do === 'tone' ? { ...state, screen: block } : block.do === 'normal' ? { ...state, screen: undefined } : state };
      case 'picture':
        return { state: { ...state, picture: block.do === 'show' && block.file ? block.file : undefined } };
      case 'sound':
        if (block.do === 'map_music') return { state: { ...state, music: undefined } };
        return { state: block.channel === 'bgm' && block.do !== 'cry' ? { ...state, music: block.do === 'stop' ? '' : block.file } : state };
      case 'line':
        return { state: change(settled(state), block.effects) };
      case 'effects':
        return { state: change(state, block.effects) };
      case 'go_to':
        return goTo(state, block.to);
      case 'gather':
        return gather(state, block, scope);
      case 'elsewhere':
        if (block.do === 'show') return show(state, block);
        return state.away ? { state: comeBack(state) } : { state, problem: 'The player is here already: the game leaves this step out.' };
      case 'battle':
        return state.away ? { state: comeBack(state), problem: 'The player is not there to fight: the game goes back to them first. Put “back to the player” before it.' } : { state: settled(state) };
      case 'wait':
      case 'choice':
      case 'choose_pokemon':
        return { state: settled(state) };
      default:
        return { state };
    }
  };

  const snapOf = ({ map, before, people, along, camera, screen, picture, bars, music, named, away, chosen }: State): StageSnap => ({ chosen, map, before, people, along, camera, screen, picture, ...(bars && { bars }), music, named, ...(away && { elsewhere: away.home }) });
  /** Those who keep looking at somebody turn with them */
  const looks = (state: State): State => {
    let next = state;
    state.looking.forEach((look, key) => {
      const one = personAt(next, key);
      if (!one?.here) return;
      if ('direction' in look) return void (next = put(next, { ...one, direction: look.direction }));
      const other = personAt(next, look.who);
      const side = other && sideTo(one, other);
      if (side) next = put(next, { ...one, direction: look.away ? back(side) : side });
    });
    return next;
  };

  /** Whom a step is about */
  const about = (block: StudioConversationBlock, told: Told, state: State, before: StageSnap, scope: string) =>
    'who' in block && block.who && block.who !== EVERYONE && block.who !== OWN_PARTY ? ((block.kind === 'walk' ? told.ways?.[0]?.who : undefined) ?? find(state, block.who, scope)?.key ?? find({ ...state, ...before }, block.who, scope)?.key) : undefined;
  const momentOf = (block: StudioConversationBlock, told: Told, before: StageSnap, state: State, scope: string): StageMoment => {
    const who = about(block, told, state, before, scope);
    return { block, before, after: snapOf(state), ...(who && { who }), ways: told.ways ?? [], ...(told.problem && { problem: told.problem }) };
  };
  /** “At the same time”: one part after the other, in the order in which they change something (World::Together.each_in_order in the game) */
  const together = (from: State, block: StudioTogetherBlock, scope: string): { state: State; parts: StageMoment[] } => {
    let state = from;
    const parts: StageMoment[] = [];
    const whole = (part: StudioConversationBlock) => ('wait' in part ? ({ ...part, wait: true } as StudioConversationBlock) : part);
    const length = (part: StudioConversationBlock) => {
      const [way] = step(state, whole(part), scope).ways ?? [];
      return way && !way.put ? Math.round(secondsOfWay(way) * 60) : 0;
    };
    inOrder(block.blocks.filter(canBePart), length, (part) => {
      const before = snapOf(state);
      const told = step(state, whole(part), scope);
      state = line(looks(told.state));
      parts.push(momentOf(part, told, before, state, scope));
    });
    return { state, parts };
  };

  /** @param inside scenes this one is played by; the steps of those inside are no steps of this page */
  const play = (blocks: StudioConversationBlock[], from: State, inside: string[]): State => {
    const scope = inside[inside.length - 1] ?? '';
    let state = from;
    for (const block of blocks) {
      if (state.over) return state;
      const before = snapOf(state);
      if (block.kind === 'together') {
        const all = together(state, block, scope);
        state = all.state;
        if (!inside.length) {
          all.parts.forEach((part) => moments.set(part.block.id, part));
          moments.set(block.id, { block, before, after: snapOf(state), ways: all.parts.flatMap(({ ways }) => ways), parts: all.parts });
          order.push(block.id);
        }
        continue;
      }
      const told = step(state, block, scope);
      state = line(looks(told.state));
      if (!inside.length) {
        moments.set(block.id, momentOf(block, told, before, state, scope));
        order.push(block.id);
      }
      const lists = innerLists(block);
      if (lists.length) {
        const path = pathOf(block);
        if (!inside.length) forks.push({ block, path });
        if (block.kind === 'choice') state = line(change(state, block.options[path]?.effects ?? []));
        if (block.kind === 'choose_pokemon' && path === 0) state = { ...state, chosen: start.chooses?.(block) ?? (start.own ?? []).find((own) => own.party)?.key };
        state = play(lists[path] ?? [], state, inside);
      }
      if (block.kind === 'end' || block.kind === 'jump') return { ...state, over: true };
      const other = block.kind === 'scene' && block.scene !== conversation.dbSymbol && !inside.includes(block.scene) ? data.conversations?.[block.scene] : undefined;
      if (other) {
        // its "end" ends only that one
        state = { ...play(other.blocks, state, [...inside, block.kind === 'scene' ? block.scene : '']), over: false };
        const moment = moments.get(block.id);
        if (moment && !inside.length) moments.set(block.id, { ...moment, after: snapOf(state) });
      }
    }
    return state;
  };

  const before = baseOf(start.map);
  const self = start.turned && before.get(start.self);
  const first = line({
    map: start.map, before, people: new Map([[PLAYER, player(start.player)], ...(self ? [[self.key, { ...self, direction: start.turned as StudioDirection }] as const] : [])]), along: start.along, camera: { who: PLAYER },
    named: new Map(), trails: new Map(), followers: [], looking: new Map(), busy: new Set(), over: false, others: new Map(), company: start.along,
  });
  play(conversation.blocks, first, []);
  return { start: snapOf(first), moments, order, forks };
};

/** How long a way takes */
export const secondsOfWay = ({ steps, pace }: StageWay) => secondsOf(steps.length, pace);
