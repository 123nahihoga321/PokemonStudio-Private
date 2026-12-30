import type { StudioActivityPose } from '@modelEntities/activity';
import type { StudioCharacter } from '@modelEntities/character';
import type { StudioCharacterPlace } from '@modelEntities/characterPlace';
import type { StudioEventState } from '@modelEntities/event/event';
import { thingKind, type StudioEventPlacement, type StudioMapArea, type StudioMapRect, type StudioMapSpot } from '@modelEntities/eventPlacements';
import { THING_KINDS, type JobOf, type StudioJob } from '@modelEntities/job';
import type { StudioMap } from '@modelEntities/map';
import type { StudioMapLink, StudioMapLinkCardinal } from '@modelEntities/mapLink';
import type { StudioCondition } from '@modelEntities/worldLogic';
import type { ProjectData } from '@src/GlobalStateProvider';
import type { WorldLogicData } from '@components/worldLogic/worldLogicData';
import type { Answer } from '@utils/lines/situation';
import { companionsOf } from '@utils/memory/companions';
import { placeId, placementId, withSpot, zoneId, type MapSize } from './mapEdits';
import { isWall, mapSize } from './mapGround';
import { arrivalOf } from './mapJobs';

// Everything that stands on a map, read from the project for the map view.

type Base = { id: string; name: string; x: number; y: number; direction: number };
export type PersonThing = Base & { kind: 'person'; placement: StudioEventPlacement };
export type SignThing = Base & { kind: 'sign'; placement: StudioEventPlacement };
/** A door or an item on the ground: a thing with one job (H2.2) */
export type DoorThing = Base & { kind: 'door'; placement: StudioEventPlacement; job: JobOf<'door'> };
export type ItemThing = Base & { kind: 'item'; placement: StudioEventPlacement; job: JobOf<'item'> };
/** A bed, a bench, a campfire (H3.2a) */
export type RestThing = Base & { kind: 'rest'; placement: StudioEventPlacement; job: JobOf<'rest'> };
export type EventThing = Base & { kind: 'event'; placement: StudioEventPlacement };
export type CharacterThing = Base & { kind: 'character'; character: StudioCharacter; place: StudioCharacterPlace; order: number };
export type SpotThing = Base & { kind: 'spot'; spot: StudioMapSpot };
export type AreaThing = Base & { kind: 'area'; area: StudioMapArea };
/** RPG Maker events: shown, changed in their own editor */
export type OldThing = Base & { kind: 'old'; sprite: string; about: string };
export type MapThing = PersonThing | SignThing | DoorThing | ItemThing | RestThing | EventThing | CharacterThing | SpotThing | AreaThing | OldThing;
export type StandingThing = PersonThing | SignThing | DoorThing | ItemThing | RestThing | EventThing | CharacterThing;

export const isZone = (thing: MapThing): thing is SpotThing | AreaThing => thing.kind === 'spot' || thing.kind === 'area';
/** Somebody who can have something to do at their place (H3.1) */
export const isDoer = (thing: MapThing | undefined): thing is PersonThing | EventThing | CharacterThing => thing?.kind === 'person' || thing?.kind === 'character' || thing?.kind === 'event';
/** A sign, a door, an item or a place to rest: no person, no event graph */
export const isThing = (thing: MapThing): thing is SignThing | DoorThing | ItemThing | RestThing => (THING_KINDS as readonly string[]).includes(thing.kind);
export const isStanding = (thing: MapThing): thing is StandingThing => thing.kind !== 'old' && !isZone(thing);

export const KIND_LABELS: Record<MapThing['kind'], string> = { person: 'Background person', sign: 'Sign', door: 'Door', item: 'Item', rest: 'Place to rest', event: 'Event', character: 'Character', spot: 'Spot', area: 'Area', old: 'Older event' };

/** Named characters who have a place on the map, one thing per place there */
const characterThings = (projectData: ProjectData, map: StudioMap, data: WorldLogicData): CharacterThing[] =>
  Object.values(projectData.characters ?? {}).flatMap((character) =>
    character.places.flatMap((source, order): CharacterThing[] => {
      if (source.map !== map.id) return [];
      const place = withSpot(source, projectData.eventPlacements?.[map.dbSymbol]);
      return [{ id: placeId(character.dbSymbol, place.key), kind: 'character', name: data.speakerName(character.dbSymbol), x: place.x, y: place.y, direction: place.direction, character, place: source, order }];
    }),
  );

export const mapThings = (projectData: ProjectData, map: StudioMap, data: WorldLogicData, eventName: (symbol: string) => string): MapThing[] => {
  const file = projectData.eventPlacements?.[map.dbSymbol];
  const placed = (file?.placements ?? []).map((placement): MapThing => {
    const base = { id: placementId(map.dbSymbol, placement.uid), x: placement.x, y: placement.y, direction: placement.direction, placement };
    const [job] = placement.behaviours;
    if (thingKind(placement) === 'sign') return { ...base, kind: 'sign', name: 'Sign' };
    if (thingKind(placement) && job.kind === 'door') {
      const to = arrivalOf(projectData, job.to);
      return { ...base, kind: 'door', job, name: to ? `Door to ${data.mapName(to.map.id)}` : 'Door' };
    }
    if (thingKind(placement) && job.kind === 'item') return { ...base, kind: 'item', job, name: `${job.item ? data.itemName(job.item) : 'Item'}${job.count > 1 ? ` × ${job.count}` : ''}${job.hidden ? ' (hidden)' : ''}` };
    if (thingKind(placement) && job.kind === 'rest') return { ...base, kind: 'rest', job, name: job.sameDay ? 'Place to wait' : 'Place to rest' };
    if (placement.who) {
      const trainer = placement.behaviours.find((entry): entry is JobOf<'trainer'> => entry.kind === 'trainer')?.trainer; // "Youngster Joey"
      return { ...base, kind: 'person', name: [data.speakerName(placement.who), trainer && data.trainerName(trainer)].filter(Boolean).join(' ') };
    }
    return { ...base, kind: 'event', name: eventName(placement.event) };
  });
  const spots = (file?.spots ?? []).map((spot): MapThing => ({ id: zoneId('s', map.dbSymbol, spot.key), kind: 'spot', name: spot.name || spot.key, x: spot.x, y: spot.y, direction: spot.direction, spot }));
  const areas = (file?.areas ?? []).map((area): MapThing => ({ id: zoneId('a', map.dbSymbol, area.key), kind: 'area', name: area.name || area.key, x: area.rects[0].x, y: area.rects[0].y, direction: 2, area }));
  return [...areas, ...spots, ...placed, ...characterThings(projectData, map, data)];
};

// ---- as if ----------------------------------------------------------------------------------------------------------------

const eventStates = (projectData: ProjectData, symbol: string): StudioEventState[] => projectData.events?.[symbol]?.states ?? [];

export const jobsOfThing = (thing: MapThing | undefined): StudioJob[] => (!thing || !isStanding(thing) ? [] : thing.kind === 'character' ? thing.character.behaviours : thing.placement.behaviours);

/** Someone who blocks the path and leaves once it is free: when. undefined when they do not (H2.2) */
export const leavesWhen = (jobs: StudioJob[], place = '') => {
  const job = jobs.find((entry): entry is JobOf<'blocks'> => entry.kind === 'blocks' && (!entry.place || entry.place === place));
  return job?.after === 'leaves' ? job.until ?? undefined : undefined;
};
const left = (jobs: StudioJob[], holds: Answer, place = '') => {
  const until = leavesWhen(jobs, place);
  return !!until && holds(until);
};

/** Everything that decides who is on the map: here-when, the places of its characters (on other maps too), states of events */
export const presenceConditions = (projectData: ProjectData, things: MapThing[]): (StudioCondition | null)[] =>
  things.flatMap((thing) => {
    if (thing.kind === 'character') {
      const places = thing.character.places.flatMap((place) => [place.when, leavesWhen(thing.character.behaviours, place.key) ?? null]);
      return companionsOf(projectData).has(thing.character.dbSymbol) ? [...places, withPlayer(thing.character)] : places;
    }
    if (!isStanding(thing)) return [];
    return [thing.placement.here, leavesWhen(thing.placement.behaviours) ?? null, ...(thing.placement.event ? eventStates(projectData, thing.placement.event).map((state) => state.condition) : [])];
  });

/** Do they come along with the player? Then their places do not count (H5.2) */
export const withPlayer = ({ dbSymbol }: Pick<StudioCharacter, 'dbSymbol'>): StudioCondition => ({ kind: 'with_player', who: dbSymbol });

/** The place a character is at: the first whose "when" holds and whose path they did not leave (same as the game) */
export const activePlace = (character: StudioCharacter, holds: Answer) => (holds(withPlayer(character)) ? undefined : character.places.find((place) => holds(place.when) && !left(character.behaviours, holds, place.key)));

/** What else depends on the moment: doors that are locked, trainers and shops with a "when" */
export const jobConditions = (thing: MapThing | undefined): (StudioCondition | null)[] =>
  jobsOfThing(thing).flatMap((job) => {
    if (job.kind === 'sign' || job.kind === 'item') return [];
    if (job.kind === 'blocks') return [job.until];
    return [job.when, ...(job.kind === 'trainer' && job.rematch && 'when' in job.rematch ? [job.rematch.when] : [])];
  });

export type Look = { sprite: string; tile: boolean; /** what they are seen in at their place instead (H3.1) */ pose?: StudioActivityPose };
const NO_LOOK: Look = { sprite: '', tile: false };
/** What someone looks like in a situation, and whether they are there at all */
export const appearanceOf = (projectData: ProjectData, thing: MapThing, holds: Answer): { here: boolean; look: Look } => {
  if (thing.kind === 'old') return { here: true, look: { sprite: thing.sprite, tile: false } };
  if (isZone(thing)) return { here: true, look: NO_LOOK };
  const event = thing.kind === 'character' ? thing.place.event : thing.placement.event;
  const states = event ? eventStates(projectData, event) : [];
  const state = states.find((s) => holds(s.condition));
  const own = thing.kind === 'character' ? null : thing.placement.appearance;
  const fallback = () => {
    if (thing.kind === 'character') return thing.character.sprite;
    const source = event ? projectData.events?.[event] : undefined;
    const character = source && 'character' in source ? projectData.characters?.[source.character] : undefined;
    if (character) return character.sprite;
    const type = thing.placement.who.replace(/^@/, '') || (source && 'characterType' in source ? source.characterType : '');
    const sprites = projectData.characterTypes?.[type]?.sprites.filter(Boolean) ?? [];
    return sprites.length ? sprites[thing.placement.uid % sprites.length] : ''; // same pick as the game
  };
  const look = own?.appearance ?? state?.appearance.appearance;
  const tile = !!look?.isFromTileset;
  const sprite = tile ? '' : (look && !look.isFromTileset && look.characterName) || fallback();
  const presence = thing.kind === 'character' ? activePlace(thing.character, holds)?.key === thing.place.key : holds(thing.placement.here) && !left(thing.placement.behaviours, holds);
  const known = !event || !!projectData.events?.[event] || !!(thing.kind === 'character' || thing.placement.who);
  const activity = thing.kind === 'character' ? thing.place.activity : thing.placement.activity;
  const pose = activity?.kind === 'pose' ? activity.pose : activity?.kind === 'round' ? activity.stops[0].pose : undefined;
  return { here: presence && known && (!states.length || !!state), look: { sprite, tile, ...(pose?.picture && { pose }) } };
};

// ---- the ground -----------------------------------------------------------------------------------------------------------

export { isWall, mapSize };

/** Maps shown beside this one in the game, with their place in tiles (Maps › links) */
export const neighbours = (projectData: ProjectData, map: StudioMap): { side: StudioMapLinkCardinal; map: StudioMap; rect: StudioMapRect }[] => {
  const link = Object.values(projectData.mapLinks ?? {}).find((entry: StudioMapLink) => entry.mapId === map.id);
  if (!link) return [];
  const here = mapSize(map);
  const place: Record<StudioMapLinkCardinal, (size: MapSize, offset: number) => { x: number; y: number }> = {
    north: (size, offset) => ({ x: offset, y: -size.height }),
    south: (_, offset) => ({ x: offset, y: here.height }),
    east: (_, offset) => ({ x: here.width, y: offset }),
    west: (size, offset) => ({ x: -size.width, y: offset }),
  };
  const sides: [StudioMapLinkCardinal, StudioMapLink['northMaps']][] = [['north', link.northMaps], ['east', link.eastMaps], ['south', link.southMaps], ['west', link.westMaps]];
  return sides.flatMap(([side, links]) =>
    links.flatMap(({ mapId, offset }) => {
      const other = Object.values(projectData.maps).find((entry) => entry.id === mapId);
      if (!other) return [];
      const size = mapSize(other);
      return [{ side, map: other, rect: { ...place[side](size, offset), w: size.width, h: size.height } }];
    }),
  );
};
