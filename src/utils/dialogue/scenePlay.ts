import type { SceneBefore, StudioCheckpoint } from '@modelEntities/checkpoint';
import { needsOwn, peopleIn, walkConversationBlocks, type StudioConversation, type StudioConversationBlock } from '@modelEntities/conversation';
import { crowdKey, isCrowdKey, splitCrowdKey } from '@modelEntities/crowd';
import { isPlacedKey, placedKey, splitPlacedKey, thingKind, zoneSubject, type StudioEventPlacement, type StudioEventPlacements } from '@modelEntities/eventPlacements';
import type { StudioEffect } from '@modelEntities/worldLogic';
import type { ProjectData } from '@src/GlobalStateProvider';
import type { WorldLogicData } from '@components/worldLogic/worldLogicData';
import { situationFor, situationOf } from '@utils/checkpoints/checkpointFacts';
import { answerIn, collectFacts, type Situation } from '@utils/lines/situation';
import { crowdConditions, crowdNumber } from '@utils/map/crowds';
import { activePlace, presenceConditions, type MapThing } from '@utils/map/mapThings';
import type { MemoryUse } from '@utils/quests/questUsage';
import { findBlock, listAt, locate } from './blockTree';
import { beginOrder } from './together';
import { withPlayer } from '@utils/map/mapThings';

// "Play this scene" (H4.5b): who the scene is about, what steps before the first one left behind, and what the author should know
// before the game starts. The game finds the tile itself (World::ScenePlay): only it knows for sure where someone stands.

/** How a bed, a bench or a fire is called */
export const REST_PLACE = 'the place to rest';
type Data = Pick<ProjectData, 'characters' | 'conversations' | 'eventPlacements' | 'events' | 'maps'>;
type Conversations = Record<string, StudioConversation>;
type Blocks = StudioConversationBlock[];

/** Someone the player can stand next to. who: "lyra" or "map012#7"; label: the name, and where they stand when it may not be enough */
export type ScenePerson = { who: string; name: string; label: string };

/** What a placed one is called in lines and scenes: a character, a background type, or nobody (a sign, a door, an event) */
const roleOf = (data: Data, placement: StudioEventPlacement) => {
  if (placement.who) return placement.who;
  const event = data.events?.[placement.event];
  if (event && 'character' in event && event.character) return event.character;
  return event && 'characterType' in event && event.characterType ? `@${event.characterType}` : '';
};
const everyPlacement = (data: Data) => Object.values(data.eventPlacements ?? {}).flatMap((file) => file.placements.map((placement) => ({ file, placement })));

/** Everyone on a map who is this speaker: a character once, a background type once for each of them */
export const peopleOf = (data: Data, names: WorldLogicData, key: string): ScenePerson[] => {
  const placed = (file: StudioEventPlacements, { uid, x, y, who, behaviours }: StudioEventPlacement): ScenePerson => {
    const name = who ? names.speakerName(who) : thingKind({ who, behaviours }) === 'rest' ? REST_PLACE : 'the sign';
    return { who: placedKey(file.dbSymbol, uid), name, label: `${name}, ${names.mapName(file.mapId)} (${x}, ${y})` };
  };
  if (isPlacedKey(key)) {
    const [symbol, uid] = splitPlacedKey(key);
    const file = data.eventPlacements?.[symbol];
    const placement = file?.placements.find((one) => one.uid === uid);
    return file && placement ? [placed(file, placement)] : [];
  }
  if (!key.startsWith('@')) {
    const stands = !!data.characters?.[key]?.places.length || everyPlacement(data).some(({ placement }) => roleOf(data, placement) === key);
    return stands ? [{ who: key, name: names.speakerName(key), label: names.speakerName(key) }] : [];
  }
  // one of a crowd (H3.4): whoever of them is nearest to its middle
  const crowds = Object.values(data.eventPlacements ?? {}).flatMap((file) =>
    file.areas.flatMap((area): ScenePerson[] => {
      if (!area.crowd?.people.some(({ type }) => type === key)) return [];
      return [{ who: crowdKey(zoneSubject(file.dbSymbol, area.key), key), name: names.speakerName(key), label: `${names.speakerName(key)}, one of the crowd in “${area.name || area.key}”, ${names.mapName(file.mapId)}` }];
    }),
  );
  // made with an event: it has no name of its own, so it cannot be told from the others
  return [...everyPlacement(data).flatMap(({ file, placement }) => (placement.who === key ? [placed(file, placement)] : [])), ...crowds];
};

/** Who plays a scene of World › Scenes when the player talks to them, through other scenes too */
export const talkersOfScene = (data: Data, names: WorldLogicData, scene: string, byScene: Map<string, MemoryUse[]>, more: string[] = []): ScenePerson[] => {
  const keys: string[] = [];
  const seen = new Set<string>();
  const visit = (name: string) => {
    if (seen.has(name)) return;
    seen.add(name);
    const uses = byScene.get(name) ?? [];
    uses.forEach((use) => {
      if (use.source === 'character') keys.push(use.name);
      if (use.source === 'type') keys.push(`@${use.name}`);
      if (use.source === 'map' && use.thing !== undefined) keys.push(placedKey(use.name, use.thing));
      if (use.source === 'event') {
        const event = data.events?.[use.name];
        if (event && 'character' in event && event.character) keys.push(event.character);
      }
    });
    uses.forEach((use) => use.source === 'conversation' && visit(use.name));
  };
  visit(scene);
  const people = [...new Set([...keys, ...more])].flatMap((key) => peopleOf(data, names, key));
  return people.filter(({ who }, i) => people.findIndex((other) => other.who === who) === i);
};
/** The same, its main character last */
export const peopleOfScene = (data: Data, names: WorldLogicData, scene: string, byScene: Map<string, MemoryUse[]>): ScenePerson[] => {
  const main = data.conversations?.[scene]?.character;
  return talkersOfScene(data, names, scene, byScene, main ? [main] : []);
};

// ---- from a step ---------------------------------------------------------------------------------------------------------------

/** Is another place shown behind these steps? */
const isElsewhere = (left: SceneBefore) => {
  const last = [...(left.stage ?? [])].reverse().find(({ kind }) => kind === 'elsewhere');
  return last?.kind === 'elsewhere' && last.do === 'show';
};
/** The game goes back to the player by itself before a battle and “Go to” (H5.3d) */
const backFirst = (left: SceneBefore, id: string): SceneBefore =>
  isElsewhere(left) ? { ...left, stage: [...(left.stage ?? []), { id, kind: 'elsewhere', do: 'back', to: null, seconds: 0, name: false }] } : left;
/** Changes one sees afterwards: who comes along, how late it is */
const isSeen = ({ kind }: StudioEffect) => kind === 'companion' || kind === 'time' || kind === 'clock';
/** What one step leaves behind for those after it. A scene inside the scene: what its own steps leave (not inside its answers) */
const leave = (left: SceneBefore, block: StudioConversationBlock, conversations: Conversations, inside: string[], map?: number): SceneBefore => {
  switch (block.kind) {
    case 'go_to':
      if (!block.to) return left;
      // on the same map only the player goes somewhere else, and the camera with them
      if ((left.goTo?.map ?? map) === block.to.map) return { ...left, goTo: block.to, stage: backFirst(left, block.id).stage?.filter((one) => one.kind !== 'camera' && !('who' in one && one.who === 'player')) };
      // on another one people are where their places say again; who came along is there too
      return { ...left, goTo: block.to, stage: left.stage?.flatMap((one) => (one.kind === 'together' ? beginOrder(one.blocks).filter(({ kind }) => kind === 'effects') : one.kind === 'effects' ? one : [])) };
    case 'effects':
    case 'line': {
      const effects = block.effects.filter(isSeen);
      return effects.length ? { ...left, stage: [...(left.stage ?? []), { id: block.id, kind: 'effects', effects }] } : left;
    }
    case 'walk':
    case 'turn':
    case 'person':
    case 'pose':
    case 'camera':
    case 'elsewhere':
    case 'gather':
      // done at once when the game starts. Extras belong to the scene they are in: those of a scene inside this one are not known out here
      return inside.length && peopleIn(block).some((who) => who.startsWith('+')) ? left : { ...left, stage: [...(left.stage ?? []), block] };
    case 'battle':
      return backFirst(left, block.id);
    case 'choose_pokemon': // whom it is about: what follows it is not needed
      return { ...left, chosen: { ...block, chosen: [], cancelled: [], nobody: [] } };
    case 'together': {
      // people and the camera by the game, in the order it all would have been over; the rest as anywhere
      const seen = inside.length ? block.blocks.filter((part) => !peopleIn(part).some((who) => who.startsWith('+'))) : block.blocks;
      // of the changes only those one sees; the empty ones stay, as others may hang on them
      const known = seen.map((part) => (part.kind === 'effects' ? { ...part, effects: part.effects.filter(isSeen) } : part));
      const moved = { ...left, stage: [...(left.stage ?? []), { ...block, blocks: known }] };
      return beginOrder(block.blocks).reduce((now, part) => (['screen', 'picture', 'sound', 'line'].includes(part.kind) ? leave(now, part, conversations, inside, map) : now), moved as SceneBefore);
    }
    case 'screen':
      if (block.do === 'bars' || block.do === 'bars_away') return { ...left, bars: block.do === 'bars' ? true : undefined };
      if (block.do === 'dark' || block.do === 'tone') return { ...left, screen: block };
      return block.do === 'normal' ? { ...left, screen: undefined } : left;
    case 'picture':
      return { ...left, picture: block.do === 'show' && block.file ? block : undefined };
    case 'sound':
      if (block.do === 'map_music') return { ...left, music: undefined };
      if (block.channel !== 'bgm' || block.do === 'cry') return left;
      return block.do === 'stop' ? { ...left, music: { ...block, file: '' } } : block.file ? { ...left, music: block } : left;
    case 'scene':
      return inside.includes(block.scene) ? left : (conversations[block.scene]?.blocks ?? []).reduce((now, inner) => leave(now, inner, conversations, [...inside, block.scene], map), left);
    default:
      return left;
  }
};

/** The map somebody is on, when there is only one it can be */
export const onlyMapOf = (data: Pick<Data, 'characters' | 'eventPlacements'>, who: string): number | undefined => {
  if (isCrowdKey(who)) return data.eventPlacements?.[splitCrowdKey(who)[0]]?.mapId;
  if (isPlacedKey(who)) return data.eventPlacements?.[splitPlacedKey(who)[0]]?.mapId;
  const maps = new Set(data.characters?.[who]?.places.map((place) => place.map));
  return maps.size === 1 ? [...maps][0] : undefined;
};
/**
 * What the steps on the way to a block left: those in front of it, and in front of the question, "if" or battle it is inside of
 * @param map the one the scene starts on, when that is known
 */
export const leftBefore = (blocks: Blocks, id: string, conversations: Conversations, map?: number): SceneBefore => {
  const way: Blocks[] = [];
  for (let at = locate(blocks, id); at; ) {
    const outer = at.list && locate(blocks, at.list.block);
    way.unshift(at.items.slice(0, at.index));
    // inside of “has chosen” somebody was chosen
    if (outer && at.list?.path === 0 && outer.items[outer.index].kind === 'choose_pokemon') way.unshift([outer.items[outer.index]]);
    at = outer || undefined;
  }
  const left = way.flat().reduce((now, block) => leave(now, block, conversations, [], map), {} as SceneBefore);
  return Object.fromEntries(Object.entries(left).filter(([, value]) => value !== undefined && !(Array.isArray(value) && !value.length)));
};

/** A part of “at the same time” cannot be the beginning: the step it is in */
const wholeOf = (blocks: Blocks, id: string) => {
  const list = locate(blocks, id)?.list;
  return list && findBlock(blocks, list.block)?.kind === 'together' ? list.block : id;
};
/** The block "from here" begins with: the first of the chosen steps, or the first behind the chosen answer */
export const firstOf = (blocks: Blocks, chosen: { ids: string[]; path?: number }): string | undefined =>
  chosen.path === undefined ? wholeOf(blocks, chosen.ids[0]) : listAt(blocks, { block: chosen.ids[0], path: chosen.path })?.[0]?.id;

// ---- what to know before it starts -----------------------------------------------------------------------------------------------

/** Is there a step like this in it, or in a scene it plays? */
const hasStep = (fits: (block: StudioConversationBlock) => boolean, blocks: Blocks, conversations: Conversations, inside: string[] = []): boolean => {
  let found = false;
  walkConversationBlocks(blocks, (block) => {
    found ||= fits(block) || (block.kind === 'scene' && !inside.includes(block.scene) && hasStep(fits, conversations[block.scene]?.blocks ?? [], conversations, [...inside, block.scene]));
  });
  return found;
};
export const hasBattle = (blocks: Blocks, conversations: Conversations) => hasStep(({ kind }) => kind === 'battle', blocks, conversations);
/** The player chooses a Pokémon in it (P1.3) */
export const hasChoosing = (blocks: Blocks, conversations: Conversations) => hasStep(({ kind }) => kind === 'choose_pokemon', blocks, conversations);
/** The player's own Pokémon are in it (P2) */
export const hasOwn = (blocks: Blocks, conversations: Conversations) => hasStep(needsOwn, blocks, conversations);

/** Has the player a Pokémon at that moment? */
export const hasParty = (checkpoint: StudioCheckpoint | undefined, changes: Situation = {}) =>
  !!(checkpoint?.party ?? checkpoint?.taken?.party)?.length || Object.entries({ ...situationOf(checkpoint), ...changes }).some(([id, value]) => /^(pokemon|asked):/.test(id) && !!value);

/** Is someone on a map at that moment? undefined: that is up to luck or a script */
export const isAround = (data: ProjectData, names: WorldLogicData, who: string, checkpoint: StudioCheckpoint | undefined, changes: Situation = {}): boolean | undefined => {
  if (isCrowdKey(who)) {
    const [map, key] = splitCrowdKey(who);
    const area = data.eventPlacements?.[map]?.areas.find((one) => one.key === key);
    if (!area?.crowd) return undefined;
    const asked = collectFacts(crowdConditions(area), names, data.quests ?? {});
    if (asked.some(({ id }) => /^(chance|script|map|inside)(:|$)/.test(id))) return undefined;
    return crowdNumber(area.crowd, answerIn({ ...situationFor(checkpoint, asked, () => [], names), ...changes }, asked, names)) > 0;
  }
  const character = isPlacedKey(who) ? undefined : data.characters?.[who];
  const [symbol, uid] = isPlacedKey(who) ? splitPlacedKey(who) : ['', 0];
  const placement = data.eventPlacements?.[symbol]?.placements.find((one) => one.uid === uid);
  if (!character?.places.length && !placement) return undefined;
  const thing = { id: '', name: '', x: 0, y: 0, direction: 2, ...(character ? { kind: 'character', character, place: character.places[0], order: 0 } : { kind: 'person', placement }) } as MapThing;
  const facts = collectFacts(presenceConditions(data, [thing]), names, data.quests ?? {}, who);
  if (facts.some(({ id }) => /^(chance|script|map|inside)(:|$)/.test(id))) return undefined;
  const holds = answerIn({ ...situationFor(checkpoint, facts, () => [who], names), ...changes }, facts, names);
  return character ? holds(withPlayer(character)) || !!activePlace(character, holds) : holds(placement?.here ?? null);
};
