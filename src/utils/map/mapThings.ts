import type { StudioCharacter } from '@modelEntities/character';
import type { StudioCharacterPlace } from '@modelEntities/characterPlace';
import type { StudioEventState } from '@modelEntities/event/event';
import { isSign, type StudioEventPlacement, type StudioMapArea, type StudioMapRect, type StudioMapSpot } from '@modelEntities/eventPlacements';
import type { StudioMap } from '@modelEntities/map';
import type { StudioMapLink, StudioMapLinkCardinal } from '@modelEntities/mapLink';
import type { StudioCondition } from '@modelEntities/worldLogic';
import type { ProjectData } from '@src/GlobalStateProvider';
import type { WorldLogicData } from '@components/worldLogic/worldLogicData';
import type { Answer } from '@utils/lines/situation';
import { placeId, placementId, withSpot, zoneId, type MapSize } from './mapEdits';

// Everything that stands on a map, read from the project for the map view.

type Base = { id: string; name: string; x: number; y: number; direction: number };
export type PersonThing = Base & { kind: 'person'; placement: StudioEventPlacement };
export type SignThing = Base & { kind: 'sign'; placement: StudioEventPlacement };
export type EventThing = Base & { kind: 'event'; placement: StudioEventPlacement };
export type CharacterThing = Base & { kind: 'character'; character: StudioCharacter; place: StudioCharacterPlace; order: number };
export type SpotThing = Base & { kind: 'spot'; spot: StudioMapSpot };
export type AreaThing = Base & { kind: 'area'; area: StudioMapArea };
/** RPG Maker events and Story events people: shown, changed in their own editors */
export type OldThing = Base & { kind: 'old'; from: 'rmxp' | 'story'; sprite: string; about: string };
export type MapThing = PersonThing | SignThing | EventThing | CharacterThing | SpotThing | AreaThing | OldThing;
export type StandingThing = PersonThing | SignThing | EventThing | CharacterThing;

export const isZone = (thing: MapThing): thing is SpotThing | AreaThing => thing.kind === 'spot' || thing.kind === 'area';
export const isStanding = (thing: MapThing): thing is StandingThing => thing.kind !== 'old' && !isZone(thing);

export const KIND_LABELS: Record<MapThing['kind'], string> = { person: 'Background person', sign: 'Sign', event: 'Event', character: 'Character', spot: 'Spot', area: 'Area', old: 'Older event' };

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
    if (isSign(placement)) return { ...base, kind: 'sign', name: 'Sign' };
    if (placement.who) return { ...base, kind: 'person', name: data.speakerName(placement.who) };
    return { ...base, kind: 'event', name: eventName(placement.event) };
  });
  const spots = (file?.spots ?? []).map((spot): MapThing => ({ id: zoneId('s', map.dbSymbol, spot.key), kind: 'spot', name: spot.name || spot.key, x: spot.x, y: spot.y, direction: spot.direction, spot }));
  const areas = (file?.areas ?? []).map((area): MapThing => ({ id: zoneId('a', map.dbSymbol, area.key), kind: 'area', name: area.name || area.key, x: area.rects[0].x, y: area.rects[0].y, direction: 2, area }));
  return [...areas, ...spots, ...placed, ...characterThings(projectData, map, data)];
};

// ---- as if ----------------------------------------------------------------------------------------------------------------

const eventStates = (projectData: ProjectData, symbol: string): StudioEventState[] => projectData.events?.[symbol]?.states ?? [];

/** Everything that decides who is on the map: here-when, the places of its characters (on other maps too), states of events */
export const presenceConditions = (projectData: ProjectData, things: MapThing[]): (StudioCondition | null)[] =>
  things.flatMap((thing) => {
    if (thing.kind === 'character') return thing.character.places.map((place) => place.when);
    if (!isStanding(thing)) return [];
    return [thing.placement.here, ...(thing.placement.event ? eventStates(projectData, thing.placement.event).map((state) => state.condition) : [])];
  });

/** The place a character is at: the first whose "when" holds (same as the game) */
export const activePlace = (character: StudioCharacter, holds: Answer) => character.places.find((place) => holds(place.when));

export type Look = { sprite: string; tile: boolean };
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
  const presence = thing.kind === 'character' ? activePlace(thing.character, holds)?.key === thing.place.key : holds(thing.placement.here);
  const known = !event || !!projectData.events?.[event] || !!(thing.kind === 'character' || thing.placement.who);
  return { here: presence && known && (!states.length || !!state), look: { sprite, tile } };
};

// ---- the ground -----------------------------------------------------------------------------------------------------------

type TileMetadata = { width: number; height: number; tileByTileId: { passage?: number }[][]; layerData: number[][] };
export const mapSize = (map: StudioMap | undefined): MapSize => {
  const tiles = map?.tileMetadata as Partial<TileMetadata> | null | undefined;
  return { width: tiles?.width || 20, height: tiles?.height || 15 };
};
/** Can nobody stand there? (passages layer of Tiled; undefined when the map was never converted) */
export const isWall = (map: StudioMap | undefined, x: number, y: number): boolean | undefined => {
  const tiles = map?.tileMetadata as Partial<TileMetadata> | null | undefined;
  if (!tiles?.layerData || !tiles.tileByTileId || !tiles.width) return undefined;
  const layers = tiles.layerData[y * tiles.width + x];
  if (!layers) return undefined;
  return layers.some((id) => tiles.tileByTileId?.[id]?.some((part) => part && typeof part.passage === 'number' && (part.passage & 15) === 15));
};

/** Maps shown beside this one in the game, with their place in tiles (Maps › links) */
export const neighbours = (projectData: ProjectData, map: StudioMap): { map: StudioMap; rect: StudioMapRect }[] => {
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
      return [{ map: other, rect: { ...place[side](size, offset), w: size.width, h: size.height } }];
    }),
  );
};
