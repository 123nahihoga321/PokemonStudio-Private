import type { StudioExtra, StudioPoseBlock } from '@modelEntities/conversation';
import { crowdKey, isCrowdKey, splitCrowdKey } from '@modelEntities/crowd';
import { isPlacedKey, placedKey, splitPlacedKey, zoneSubject } from '@modelEntities/eventPlacements';
import type { StudioDirection } from '@modelEntities/eventPlacements';
import type { StudioMap } from '@modelEntities/map';
import type { ProjectData } from '@src/GlobalStateProvider';
import type { WorldLogicData } from '@components/worldLogic/worldLogicData';
import { answerIn, collectFacts, type Answer, type Fact, type Situation } from '@utils/lines/situation';
import { crowdNumber, crowdsOf } from '@utils/map/crowds';
import { activePlace, appearanceOf, isStanding, isThing, mapThings, neighbours, presenceConditions, withPlayer, type Look, type MapThing } from '@utils/map/mapThings';
import { mapById } from '@utils/map/mapJobs';
import { withSpot, type Tile } from '@utils/map/mapEdits';
import { nearBorder } from '@utils/map/linkedMaps';
import { isOwn } from '@modelEntities/ownPokemon';
import { fitsOf, type KnownPokemon } from '@utils/checkpoints/partyAnswers';
import { sideTo, standBeside, standOnSide, type StageOwn, type StagePerson, type StageStart } from './stageMoments';
import { ownName } from './stepLabels';
import type { Step } from '@utils/map/paths';

// The people a scene on the stage begins with (Habitat H5.3): everyone as the map view shows them at a moment of the story, and the player
// where "Play this scene" starts.

/** Who someone on the map is for a scene: a character, or somebody placed there, and of which background type */
const identity = (projectData: ProjectData, map: StudioMap, thing: MapThing): { key: string; type?: string } => {
  if (thing.kind === 'character') return { key: thing.character.dbSymbol };
  if (!('placement' in thing)) return { key: thing.id };
  if (isThing(thing)) return { key: placedKey(map.dbSymbol, thing.placement.uid), ...(thing.kind === 'door' && { type: 'door' }) };
  const event = projectData.events?.[thing.placement.event];
  if (event && 'character' in event && event.character) return { key: event.character };
  const type = thing.placement.who || (event && 'characterType' in event && event.characterType ? `@${event.characterType}` : '');
  return { key: placedKey(map.dbSymbol, thing.placement.uid), ...(type && { type }) };
};

/** Everybody and everything that stands on a map, each once: a character with several places here is at the one that counts now */
export const stagePeople = (projectData: ProjectData, map: StudioMap, things: MapThing[], looks: ReadonlyMap<string, { here: boolean; look: Look }>): StagePerson[] => {
  const all = new Map<string, StagePerson>();
  things.filter(isStanding).forEach((thing) => {
    const { key, type } = identity(projectData, map, thing);
    const { here = false, look = { sprite: '', tile: false } } = looks.get(thing.id) ?? {};
    if (all.has(key) && !here) return;
    const direction = ([2, 4, 6, 8] as const).find((side) => side === thing.direction) ?? 2;
    const moves = thing.kind === 'character' ? thing.place.movement : 'placement' in thing ? thing.placement.movement : null;
    all.set(key, { key, name: thing.name, sprite: look.sprite, ...(look.tile && { tile: true }), ...(type && { type }), ...(moves?.directionFix && { fixed: true }), ...(look.pose && { pose: { ...look.pose, id: 'here', kind: 'pose', do: 'take', who: key, wait: false } satisfies StudioPoseBlock }), kind: isThing(thing) || (!look.sprite && thing.kind === 'event') ? 'thing' : 'person', here, solid: !!look.sprite || look.tile, x: thing.x, y: thing.y, direction });
  });
  return [...all.values()];
};

/**
 * Examples of the people in the crowds of a map (H3.4), as the map view draws them: in the game they are somewhere else at each visit, so nobody has to walk round them
 * here. The first of a kind is the one "Play this scene" and "the nearest sailor" can mean.
 */
export const crowdPeople = (projectData: ProjectData, map: StudioMap, data: WorldLogicData, holds: Answer): StagePerson[] =>
  crowdsOf(projectData, map).flatMap(({ area, crowd, people }) => {
    const place = zoneSubject(map.dbSymbol, area.key);
    const known = new Set<string>();
    return people.slice(0, crowdNumber(crowd, holds)).map(({ type, sprite, x, y, direction }, i): StagePerson => {
      const key = known.has(type) ? `${place}#${i}` : crowdKey(place, type);
      known.add(type);
      return { key, name: data.speakerName(type), sprite, type, x, y, direction, kind: 'person', here: true, solid: false };
    });
  });

/** What a moment of the story says about the people of any map */
export type StoryMoment = {
  projectData: ProjectData;
  data: WorldLogicData;
  eventName: (symbol: string) => string;
  /** the value of each fact somebody asks for */
  situation: (facts: Fact[]) => Situation;
  /** tiles the game shows of a map beside this one (maplinkerOffset); else those of a new project */
  strip?: Tile;
  /** the player's Pokémon then (`ownOnStage`, P2) */
  own?: StagePokemon[];
};
/** One of the player's Pokémon and what is known of it; nothing: the moment says nothing of a party */
export type StagePokemon = StageOwn & { known?: KnownPokemon };
/** Six without a picture, for a moment of which nobody knows the party */
const SIX = Array.from({ length: 6 }, (_, i): StagePokemon => ({ key: `own:${i + 1}`, name: `${i + 1}`, sprite: '', fallen: false, names: [], party: true }));
/** The player's Pokémon at a moment: those of its checkpoint, else six numbers (P2) */
export const ownOnStage = (projectData: ProjectData, known: KnownPokemon[] | undefined, nameOf: (specie: string) => string): StagePokemon[] => {
  const party = (known ?? []).filter(({ where }) => where === 'party');
  if (!party.length) return SIX;
  return [...party, ...(known ?? []).filter(({ where }) => where !== 'party')].map((one, i): StagePokemon => {
    const forms = projectData.pokemon?.[one.specie]?.forms ?? [];
    const resources = (forms.find(({ form }) => form === one.form) ?? forms[0])?.resources as { character?: string } | undefined;
    return { key: `own:${i + 1}`, name: nameOf(one.specie), sprite: resources?.character ?? '', fallen: one.health === 'fallen', names: one.names, party: one.where === 'party', known: one };
  });
};
const answersFor = ({ projectData, data, situation }: StoryMoment, things: MapThing[], map?: StudioMap): Answer => {
  const facts = collectFacts(presenceConditions(projectData, things), data, projectData.quests ?? {});
  return answerIn({ ...situation(facts), ...(map && { map: String(map.id) }) }, facts, data);
};
export const peopleOn = (moment: StoryMoment, map: StudioMap): StagePerson[] => {
  const things = mapThings(moment.projectData, map, moment.data, moment.eventName);
  const holds = answersFor(moment, things, map);
  return [...stagePeople(moment.projectData, map, things, new Map(things.map((thing) => [thing.id, appearanceOf(moment.projectData, thing, holds)]))), ...crowdPeople(moment.projectData, map, moment.data, holds)];
};

/** Is somebody of the map beside this one on it too? One place near the border is enough, wherever they are now (World::Places.install_character) */
const comesOver = ({ projectData, strip }: StoryMoment, near: ReturnType<typeof neighbours>[number], one: StagePerson) => {
  const places = (projectData.characters?.[one.key]?.places ?? []).filter(({ map }) => map === near.map.id);
  return [...places.map((place) => withSpot(place, projectData.eventPlacements?.[near.map.dbSymbol])), ...(places.length ? [] : [one])].some((tile) => nearBorder(near, tile, strip));
};
/** Everybody the game has on a map: its own people, and those near the border on the maps beside it, on tiles beyond its edge (World::Places.install) */
export const peopleAround = (moment: StoryMoment, map: StudioMap): StagePerson[] => {
  const all = new Map(peopleOn(moment, map).map((one) => [one.key, one]));
  neighbours(moment.projectData, map).forEach((near) =>
    peopleOn(moment, near.map).forEach((one) => {
      if (!comesOver(moment, near, one)) return;
      const key = one.key.includes('#') || moment.projectData.characters?.[one.key] ? one.key : `${near.map.dbSymbol}:${one.key}`;
      if (all.has(key) && (all.get(key)?.here || !one.here)) return;
      all.set(key, { ...one, key, x: one.x + near.rect.x, y: one.y + near.rect.y });
    }),
  );
  return [...all.values()];
};

/** Characters as the ones asked about here: all their places count, wherever they are */
const asThing = (projectData: ProjectData, who: string): MapThing[] => {
  const character = projectData.characters?.[who];
  return character ? [{ kind: 'character', id: '', name: '', x: 0, y: 0, direction: 2, character, place: character.places[0], order: 0 }] : [];
};
/** Does somebody come along with the player at this moment? */
export const comesAlong = (moment: StoryMoment, who: string) => {
  const things = asThing(moment.projectData, who);
  return things.length > 0 && answersFor(moment, things)(withPlayer({ dbSymbol: moment.projectData.characters[who].dbSymbol }));
};
/** Where somebody is at this moment, else their first place (World::ScenePlay.home_of) */
export const homeOf = (moment: StoryMoment, who: string): (Step & { map: StudioMap }) | undefined => {
  const { projectData } = moment;
  if (isCrowdKey(who)) {
    const map = projectData.maps?.[splitCrowdKey(who)[0]];
    const one = map && peopleOn(moment, map).find(({ key }) => key === who);
    return one && { map, x: one.x, y: one.y, direction: one.direction };
  }
  if (isPlacedKey(who)) {
    const [symbol, uid] = splitPlacedKey(who);
    const placement = projectData.eventPlacements?.[symbol]?.placements.find((one) => one.uid === uid);
    const map = projectData.maps?.[symbol];
    return placement && map && { map, x: placement.x, y: placement.y, direction: placement.direction };
  }
  const things = asThing(projectData, who);
  const character = projectData.characters?.[who];
  const place = things.length ? activePlace(character, answersFor(moment, things)) ?? character.places[0] : undefined;
  const map = place && mapById(projectData, place.map);
  if (!place || !map) {
    // someone who is on a map only as an event of older kind
    const file = Object.values(projectData.eventPlacements ?? {}).find(({ placements }) => placements.some((one) => { const event = projectData.events?.[one.event]; return !!event && 'character' in event && event.character === who; }));
    const other = file && projectData.maps?.[file.dbSymbol];
    const one = other && peopleOn(moment, other).find(({ key }) => key === who);
    return one && other && { map: other, x: one.x, y: one.y, direction: one.direction };
  }
  const { x, y, direction } = withSpot(place, projectData.eventPlacements?.[map.dbSymbol]);
  return { map, x, y, direction };
};

/** peopleAround, looked up once for each map */
export const eachMapOnce = (moment: StoryMoment) => {
  const known = new Map<StudioMap, StagePerson[]>();
  return (map: StudioMap) => {
    if (!known.has(map)) known.set(map, peopleAround(moment, map));
    return known.get(map) as StagePerson[];
  };
};

/** Where the player begins: on a tile, or beside somebody, as "Play this scene" does it */
export type StageWhere = { nextTo: string; /** on this side of them; else the one they look to */ side?: StudioDirection } | { place: { map: number; x: number; y: number; direction: number } };
/**
 * @param talked the player talks to "this person", who looks at them then; false: it starts by itself
 * @param everyone the people of each map, when several starts share them
 */
export const stageStart = (moment: StoryMoment, where: StageWhere, self: string, along: string[], talked = true, everyone = eachMapOnce(moment)): StageStart | undefined => {
  const { projectData, data } = moment;
  const home = 'nextTo' in where ? homeOf(moment, where.nextTo) : undefined;
  const place = 'place' in where ? where.place : undefined;
  const map = home?.map ?? (place && mapById(projectData, place.map));
  if (!map) return undefined;
  const beside = home && (everyone(map).find(({ key, here }) => here && 'nextTo' in where && key === where.nextTo) ?? home);
  const direction = ([2, 4, 6, 8] as const).find((side) => side === place?.direction) ?? 2;
  const side = 'nextTo' in where ? where.side : undefined;
  const player = beside ? (side && standOnSide(map, everyone(map), beside, side)) ?? standBeside(map, everyone(map), beside) : { x: place?.x ?? 0, y: place?.y ?? 0, direction };
  const one = talked && !along.includes(self) ? everyone(map).find(({ key, here, kind, fixed }) => key === self && here && kind === 'person' && !fixed) : undefined;
  const turned = one && sideTo(one, player);
  return {
    map,
    player,
    self,
    ...(turned && { turned }),
    along,
    peopleOn: everyone,
    farFrom: (on, who) => {
      const at = who && !who.startsWith('@') && !who.startsWith('+') && who !== 'this' ? homeOf(moment, who) : undefined;
      const near = at && neighbours(projectData, on).find((other) => other.map === at.map);
      return near && everyone(near.map).some(({ key, here }) => here && key === who) && !nearBorder(near, at, moment.strip) ? data.mapName(near.map.id) : undefined;
    },
    nameOf: (who) => (isOwn(who) ? ownName(who, data) : data.speakerName(who)),
    own: moment.own,
    chooses: (block) => moment.own?.find((one) => one.party && (block.fallen || !one.fallen) && (!one.known || fitsOf(block.asks, one.known, data)))?.key,
    lookOf: (who) => projectData.characters?.[who]?.sprite,
    extraLook: (extra) => extraPicture(projectData, extra),
  };
};
const extraPicture = (projectData: ProjectData, { look }: StudioExtra) => {
  if ('picture' in look) return look.picture;
  if ('type' in look) return projectData.characterTypes?.[look.type]?.sprites.find(Boolean) ?? '';
  const resources = projectData.pokemon?.[look.creature]?.forms[0]?.resources as { character?: string; characterShiny?: string } | undefined;
  return (look.shiny && resources?.characterShiny) || resources?.character || '';
};
