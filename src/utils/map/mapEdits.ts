import { withStop, type StudioActivity, type StudioRound, type StudioRoundStop } from '@modelEntities/activity';
import type { StudioCharacterPlace } from '@modelEntities/characterPlace';
import type { StudioCrowd } from '@modelEntities/crowd';
import { newPlacement, peopleFile, type StudioDirection, type StudioEventPlacement, type StudioEventPlacements, type StudioMapArea, type StudioMapRect, type StudioMapSpot } from '@modelEntities/eventPlacements';
import { lineWordings, type StudioLine } from '@modelEntities/line';
import type { StudioCondition } from '@modelEntities/worldLogic';
import { cloneEntity } from '@utils/cloneEntity';
import { createEventState } from '@utils/entityCreation';
import { mapSceneTexts } from '@utils/lines/lineEdits';
import { mapJobTexts, newJob } from '@modelEntities/job';
import type { MapDraft, TextRow } from './mapDraft';
import { keepArrivals } from './mapJobs';

// What the map view can do, as edits of a MapDraft. A thing is named by its id: "p:map012:7" (placement), "c:tomas:p2"
// (a place of a character), "s:map012:s1" (spot), "a:map012:a1" (area).

export type Tile = { x: number; y: number };
export type MapSize = { width: number; height: number };
type ThingRef = { kind: 'p'; map: string; uid: number } | { kind: 'c'; character: string; key: string } | { kind: 's' | 'a'; map: string; key: string };

export const placementId = (map: string, uid: number) => `p:${map}:${uid}`;
export const placeId = (character: string, key: string) => `c:${character}:${key}`;
export const zoneId = (kind: 's' | 'a', map: string, key: string) => `${kind}:${map}:${key}`;
/** undefined for things that are only shown (RPG Maker events) */
export const thingRef = (id: string): ThingRef | undefined => {
  const [kind, owner, key] = id.split(':');
  if (kind === 'p') return { kind, map: owner, uid: Number(key) };
  if (kind === 'c') return { kind, character: owner, key };
  if (kind === 's' || kind === 'a') return { kind, map: owner, key };
  return undefined;
};

const inside = (value: number, size: number) => Math.min(Math.max(value, 0), Math.max(0, size - 1));
/** What Studio's cards edit has an outline in the game's own terms; a new sprite starts from the same defaults as a state */
export const plainAppearance = (direction: StudioDirection) => ({ ...createEventState('', '').appearance, direction });

// ---- placing ------------------------------------------------------------------------------------------------------------

export const addPlacement = (draft: MapDraft, map: string, place: Partial<StudioEventPlacement>) => {
  const file = draft.file(map);
  const uid = file.nextUid;
  draft.setFile(map, { csvFileId: peopleFile(file.mapId), nextUid: uid + 1, placements: [...file.placements, newPlacement(uid, place)] });
  return placementId(map, uid);
};

/** @param type "@sailor" */
export const placePerson = (draft: MapDraft, map: string, tile: Tile, type: string) => addPlacement(draft, map, { ...tile, who: type });
export const placeEvent = (draft: MapDraft, map: string, tile: Tile, event: string) => addPlacement(draft, map, { ...tile, event: event as StudioEventPlacement['event'] });

const line = (key: number, text: number): StudioLine => ({
  key, kind: 'talk', text, emotion: '', wordings: [], when: null, then: [], scene: null, repeat: 'always', priority: 'turns', owner: null, weight: 1, cooldown: 10,
});
/** A sign with its first line ready to be written */
export const placeSign = (draft: MapDraft, map: string, tile: Tile) => {
  const text = draft.file(map).nextTextId;
  const id = addPlacement(draft, map, { ...tile, behaviours: [newJob('sign')], lines: [line(1, text)], nextLineKey: 2 });
  draft.setFile(map, { nextTextId: text + 1 });
  draft.writeText(peopleFile(draft.file(map).mapId), text, '');
  return id;
};

/**
 * Puts a named character on a tile. `move`: the place with that key goes there. Otherwise a new place is added; it comes
 * first, so its "when" decides over the older ones.
 */
export const placeCharacter = (draft: MapDraft, map: string, tile: Tile, symbol: string, { move, when = null }: { move?: string; when?: StudioCondition | null } = {}) => {
  const character = draft.character(symbol);
  if (!character) return undefined;
  const mapId = draft.data.maps[map].id;
  if (move) {
    draft.setCharacter(symbol, { places: character.places.map((place) => (place.key === move ? { ...place, map: mapId, ...tile, spot: '' } : place)) });
    return placeId(symbol, move);
  }
  const key = `p${character.nextPlace}`;
  const place: StudioCharacterPlace = { key, map: mapId, ...tile, direction: 2, spot: '', when, event: '', movement: null };
  draft.setCharacter(symbol, { places: [place, ...character.places], nextPlace: character.nextPlace + 1 });
  return placeId(symbol, key);
};

const freeName = (name: string, taken: string[]) => {
  if (!taken.includes(name)) return name;
  const base = name.replace(/ \d+$/, '');
  let n = 2;
  while (taken.includes(`${base} ${n}`)) n++;
  return `${base} ${n}`;
};
export const addSpot = (draft: MapDraft, map: string, tile: Tile, name = 'spot', direction: StudioDirection = 2) => {
  const file = draft.file(map);
  const spot: StudioMapSpot = { key: `s${file.nextZone}`, name: freeName(name, [...file.spots, ...file.areas].map((zone) => zone.name)), ...tile, direction };
  draft.setFile(map, { spots: [...file.spots, spot], nextZone: file.nextZone + 1 });
  return zoneId('s', map, spot.key);
};
export const addArea = (draft: MapDraft, map: string, rects: StudioMapRect[], name = 'area', crowd?: StudioCrowd) => {
  const file = draft.file(map);
  const area: StudioMapArea = { key: `a${file.nextZone}`, name: freeName(name, [...file.spots, ...file.areas].map((zone) => zone.name)), rects, ...(crowd && { crowd }) };
  draft.setFile(map, { areas: [...file.areas, area], nextZone: file.nextZone + 1 });
  return zoneId('a', map, area.key);
};

// ---- changing -----------------------------------------------------------------------------------------------------------

export const changePlace = (draft: MapDraft, symbol: string, key: string, change: Partial<StudioCharacterPlace>) =>
  draft.setCharacter(symbol, { places: (draft.character(symbol)?.places ?? []).map((place) => (place.key === key ? { ...place, ...change } : place)) });
export const changeSpot = (draft: MapDraft, map: string, key: string, change: Partial<StudioMapSpot>) =>
  draft.setFile(map, { spots: draft.file(map).spots.map((spot) => (spot.key === key ? { ...spot, ...change } : spot)) });
export const changeArea = (draft: MapDraft, map: string, key: string, change: Partial<StudioMapArea>) =>
  draft.setFile(map, { areas: draft.file(map).areas.map((area) => (area.key === key ? { ...area, ...change } : area)) });

// ---- what people do where they are (H3.1) ---------------------------------------------------------------------------------

const roundOf = (draft: MapDraft, id: string): StudioRound | undefined => {
  const ref = thingRef(id);
  const activity: StudioActivity | undefined =
    ref?.kind === 'p' ? draft.file(ref.map).placements.find((p) => p.uid === ref.uid)?.activity : ref?.kind === 'c' ? draft.character(ref.character)?.places.find((p) => p.key === ref.key)?.activity : undefined;
  return activity?.kind === 'round' ? activity : undefined;
};
const setRound = (draft: MapDraft, id: string, change: (round: StudioRound) => StudioRound) => {
  const ref = thingRef(id);
  const round = roundOf(draft, id);
  if (!round) return;
  if (ref?.kind === 'p') draft.setPlacement(ref.map, ref.uid, { activity: change(round) });
  if (ref?.kind === 'c') changePlace(draft, ref.character, ref.key, { activity: change(round) });
};
/** A tile for a stop. On a spot it stays with the spot and looks where the spot does */
const stopAt = (draft: MapDraft, map: string, tile: Tile): Partial<StudioRoundStop> => {
  const spot = draft.file(map).spots.find(({ x, y }) => x === tile.x && y === tile.y);
  return { ...tile, spot: spot?.key, ...(spot && { direction: spot.direction }) };
};
export const addStop = (draft: MapDraft, map: string, id: string, tile: Tile) => setRound(draft, id, (round) => withStop(round, stopAt(draft, map, tile)));
export const changeStop = (draft: MapDraft, id: string, key: string, change: Partial<StudioRoundStop>) =>
  setRound(draft, id, (round) => ({ ...round, stops: round.stops.map((stop) => (stop.key === key ? { ...stop, ...change } : stop)) }));
export const moveStop = (draft: MapDraft, map: string, id: string, key: string, tile: Tile) => changeStop(draft, id, key, stopAt(draft, map, tile));
export const removeStop = (draft: MapDraft, id: string, key: string) => setRound(draft, id, (round) => ({ ...round, stops: round.stops.filter((stop) => stop.home || stop.key !== key) }));
/** Their own place stays the first one */
export const reorderStop = (draft: MapDraft, id: string, key: string, by: -1 | 1) =>
  setRound(draft, id, (round) => {
    const stops = [...round.stops];
    const at = stops.findIndex((stop) => stop.key === key);
    if (at < 1 || at + by < 1 || at + by >= stops.length) return round;
    [stops[at], stops[at + by]] = [stops[at + by], stops[at]];
    return { ...round, stops };
  });
/** A copy has a round of the same shape around its own place, on tiles; an area is only on its own map */
const copiedActivity = (activity: StudioActivity | undefined, by: Tile, sameMap: boolean, size: MapSize): StudioActivity | undefined => {
  if (activity?.kind === 'stroll') return sameMap ? activity : { ...activity, area: '' };
  if (activity?.kind !== 'round') return activity;
  return { ...activity, stops: activity.stops.map((stop) => (stop.home ? stop : { ...stop, x: inside(stop.x + by.x, size.width), y: inside(stop.y + by.y, size.height), spot: undefined })) };
};

/** Moves things by whole tiles; the group stops at the edge of the map together */
export const moveThings = (draft: MapDraft, ids: string[], by: Tile, size: MapSize) => {
  const refs = ids.map(thingRef).filter((ref): ref is ThingRef => !!ref);
  const boxes = refs.flatMap((ref) => tilesOf(draft, ref));
  if (!boxes.length) return;
  const dx = Math.min(Math.max(by.x, -Math.min(...boxes.map((box) => box.x))), size.width - Math.max(...boxes.map((box) => box.x + box.w)));
  const dy = Math.min(Math.max(by.y, -Math.min(...boxes.map((box) => box.y))), size.height - Math.max(...boxes.map((box) => box.y + box.h)));
  if (!dx && !dy) return;
  refs.forEach((ref) => {
    if (ref.kind === 'p') {
      const placement = draft.file(ref.map).placements.find((p) => p.uid === ref.uid);
      if (placement) draft.setPlacement(ref.map, ref.uid, { x: placement.x + dx, y: placement.y + dy });
    } else if (ref.kind === 'c') {
      // someone on a spot leaves it when they are moved by hand; the spot itself stays
      const place = resolvedPlace(draft, ref.character, ref.key);
      if (place) changePlace(draft, ref.character, ref.key, { x: place.x + dx, y: place.y + dy, spot: '' });
    } else if (ref.kind === 's') {
      const spot = draft.file(ref.map).spots.find((s) => s.key === ref.key);
      if (spot) changeSpot(draft, ref.map, ref.key, { x: spot.x + dx, y: spot.y + dy });
    } else {
      const area = draft.file(ref.map).areas.find((a) => a.key === ref.key);
      if (area) changeArea(draft, ref.map, ref.key, { rects: area.rects.map((rect) => ({ ...rect, x: rect.x + dx, y: rect.y + dy })) });
    }
  });
};

/** A place with the tile and facing of its spot, as the game sees it */
export const withSpot = (place: StudioCharacterPlace, file: StudioEventPlacements | undefined): StudioCharacterPlace => {
  const spot = place.spot ? file?.spots.find((s) => s.key === place.spot) : undefined;
  return spot ? { ...place, x: spot.x, y: spot.y, direction: spot.direction } : place;
};
const resolvedPlace = (draft: MapDraft, symbol: string, key: string) => {
  const place = draft.character(symbol)?.places.find((p) => p.key === key);
  const map = place && draft.mapSymbol(place.map);
  return place && withSpot(place, map ? draft.data.eventPlacements?.[map] : undefined);
};

const tilesOf = (draft: MapDraft, ref: ThingRef): StudioMapRect[] => {
  const one = (tile: Tile | undefined) => (tile ? [{ x: tile.x, y: tile.y, w: 1, h: 1 }] : []);
  if (ref.kind === 'p') return one(draft.file(ref.map).placements.find((p) => p.uid === ref.uid));
  if (ref.kind === 'c') return one(resolvedPlace(draft, ref.character, ref.key));
  if (ref.kind === 's') return one(draft.file(ref.map).spots.find((s) => s.key === ref.key));
  return draft.file(ref.map).areas.find((a) => a.key === ref.key)?.rects ?? [];
};

export const turnThings = (draft: MapDraft, ids: string[], direction: StudioDirection) =>
  ids.map(thingRef).forEach((ref) => {
    if (ref?.kind === 'p') {
      const placement = draft.file(ref.map).placements.find((p) => p.uid === ref.uid);
      draft.setPlacement(ref.map, ref.uid, { direction, appearance: placement?.appearance ? { ...placement.appearance, direction } : null });
    } else if (ref?.kind === 'c') {
      const place = resolvedPlace(draft, ref.character, ref.key);
      // the spot decides the facing: turning someone on it turns the spot
      const map = place?.spot ? draft.mapSymbol(place.map) : undefined;
      if (place?.spot && map && draft.file(map).spots.some((s) => s.key === place.spot)) changeSpot(draft, map, place.spot, { direction });
      changePlace(draft, ref.character, ref.key, { direction });
    } else if (ref?.kind === 's') changeSpot(draft, ref.map, ref.key, { direction });
  });

export const removeThings = (draft: MapDraft, ids: string[]) =>
  ids.map(thingRef).forEach((ref) => {
    if (!ref) return;
    if (ref.kind === 'c') return draft.setCharacter(ref.character, { places: (draft.character(ref.character)?.places ?? []).filter((place) => place.key !== ref.key) });
    const file = draft.file(ref.map);
    // doors that lead to it keep their tile
    if (ref.kind === 'p') keepArrivals(draft, ref.map, { door: ref.uid });
    if (ref.kind === 's') keepArrivals(draft, ref.map, { spot: ref.key });
    if (ref.kind === 'p') draft.setFile(ref.map, { placements: draft.file(ref.map).placements.filter((p) => p.uid !== ref.uid) });
    else if (ref.kind === 's') draft.setFile(ref.map, { spots: file.spots.filter((s) => s.key !== ref.key) });
    else draft.setFile(ref.map, { areas: file.areas.filter((a) => a.key !== ref.key) });
  });

export const reorderPlace = (draft: MapDraft, symbol: string, key: string, by: number) => {
  const places = [...(draft.character(symbol)?.places ?? [])];
  const at = places.findIndex((place) => place.key === key);
  if (at < 0 || at + by < 0 || at + by >= places.length) return;
  const [place] = places.splice(at, 1);
  places.splice(at + by, 0, place);
  draft.setCharacter(symbol, { places });
};

// ---- copy and paste --------------------------------------------------------------------------------------------------------

type Copied = { placement: StudioEventPlacement; texts: Record<number, TextRow> } | { spot: StudioMapSpot } | { area: StudioMapArea };
/** Things and their words, independent of the map they came from */
export type MapClipboard = { items: Copied[]; at: Tile; /** the map it was copied on */ from?: string };

/** Every text id a placement's words use */
const textsOf = ({ lines, behaviours }: Pick<StudioEventPlacement, 'lines' | 'behaviours'>) => {
  const ids = new Set<number>();
  mapJobTexts(behaviours, (id) => (ids.add(id), id));
  lines.forEach((l) => {
    lineWordings(l).forEach(({ text }) => ids.add(text));
    if (l.scene && 'blocks' in l.scene) mapSceneTexts(l.scene.blocks, (id) => (ids.add(id), id));
  });
  ids.delete(0); // "this person's own name", the same in every file
  return [...ids];
};

/** Named characters are one person each, so they are not copied: `left` counts them */
export const copyThings = (draft: MapDraft, ids: string[]): MapClipboard & { left: number } => {
  let left = 0;
  const items = ids.flatMap((id): Copied[] => {
    const ref = thingRef(id);
    if (!ref || ref.kind === 'c') {
      left++;
      return [];
    }
    const file = draft.file(ref.map);
    if (ref.kind === 'p') {
      const placement = file.placements.find((p) => p.uid === ref.uid);
      if (!placement) return [];
      const texts = Object.fromEntries(textsOf(placement).map((text) => [text, draft.readRow(peopleFile(file.mapId), text)]));
      const copied = cloneEntity(placement);
      // where its spots are now: the copy has tiles of its own
      if (copied.activity?.kind === 'round') copied.activity.stops.forEach((stop) => Object.assign(stop, file.spots.filter(({ key }) => key === stop.spot).map(({ x, y }) => ({ x, y }))[0]));
      return [{ placement: copied, texts }];
    }
    if (ref.kind === 's') return file.spots.filter((s) => s.key === ref.key).map((spot) => ({ spot: { ...spot } }));
    return file.areas.filter((a) => a.key === ref.key).map((area) => ({ area: cloneEntity(area) }));
  });
  const tiles = items.flatMap((item): Tile[] => ('placement' in item ? [item.placement] : 'spot' in item ? [item.spot] : item.area.rects));
  const ref = ids.map(thingRef).find((one) => one && one.kind !== 'c');
  return { items, left, from: ref && 'map' in ref ? ref.map : undefined, at: { x: Math.min(...tiles.map((tile) => tile.x)), y: Math.min(...tiles.map((tile) => tile.y)) } };
};

/** Pastes with the group's top left corner on `tile`; every copy has new keys and its own words. Returns the new ids */
export const pasteThings = (draft: MapDraft, map: string, clipboard: MapClipboard, tile: Tile, size: MapSize): string[] => {
  const by = { x: tile.x - clipboard.at.x, y: tile.y - clipboard.at.y };
  const move = ({ x, y }: Tile) => ({ x: inside(x + by.x, size.width), y: inside(y + by.y, size.height) });
  return clipboard.items.map((item) => {
    if ('spot' in item) return addSpot(draft, map, move(item.spot), item.spot.name, item.spot.direction);
    if ('area' in item) {
      const rects = item.area.rects.map((rect) => {
        const at = move(rect);
        return { ...at, w: Math.min(rect.w, size.width - at.x), h: Math.min(rect.h, size.height - at.y) };
      });
      return addArea(draft, map, rects, item.area.name, cloneEntity(item.area.crowd));
    }
    const file = draft.file(map);
    const ids = new Map(Object.keys(item.texts).map((id, i) => [Number(id), file.nextTextId + i]));
    const swap = (id: number) => ids.get(id) ?? id;
    const lines = cloneEntity(item.placement.lines).map((l) => ({
      ...l,
      text: l.text === null ? null : swap(l.text),
      wordings: l.wordings.map((wording) => ({ ...wording, text: swap(wording.text) })),
      scene: l.scene && 'blocks' in l.scene ? { ...l.scene, blocks: mapSceneTexts(l.scene.blocks, swap) } : l.scene,
    }));
    // two things with one alias would hide each other from the events that name them
    const at = move(item.placement);
    const activity = copiedActivity(cloneEntity(item.placement.activity), { x: at.x - item.placement.x, y: at.y - item.placement.y }, clipboard.from === map, size);
    const id = addPlacement(draft, map, { ...item.placement, ...at, activity, lines, behaviours: mapJobTexts(cloneEntity(item.placement.behaviours), swap), alias: '' });
    if (ids.size) draft.setFile(map, { nextTextId: file.nextTextId + ids.size });
    ids.forEach((to, from) => draft.writeRow(peopleFile(file.mapId), to, item.texts[from]));
    return id;
  });
};

// ---- between a card and an event graph --------------------------------------------------------------------------------------

/** An event that only is "a person with lines": one state that is always on, no graph */
export const simplePersonOf = (draft: Pick<MapDraft, 'data'>, placement: StudioEventPlacement) => {
  const event = placement.event ? draft.data.events?.[placement.event] : undefined;
  if (!event || !('character' in event) || (!event.character && !event.characterType)) return undefined;
  const states = event.states ?? [];
  if (Object.keys(event.commands).length || states.length > 1) return undefined;
  const state = states[0];
  const always = !state || ('all' in state.condition && !state.condition.all.length);
  return always ? { event, state } : undefined;
};

/** Is the event used by anything but this placement? Then it stays when the placement no longer needs it */
const usedElsewhere = (draft: MapDraft, event: string) =>
  Object.values(draft.data.eventPlacements ?? {}).some((file) => file.placements.some((p) => p.event === event)) ||
  Object.values(draft.data.characters ?? {}).some((character) => character.places.some((place) => place.event === event)) ||
  Object.values(draft.data.events).some((other) => Object.values(other.commands).some((command) => command?.type === 'call_event' && command.event === event));

/** "Make this a simple person": the card takes over and the empty event goes away. Returns the id of what stands there now */
export const makeSimple = (draft: MapDraft, map: string, uid: number): string | undefined => {
  const placement = draft.file(map).placements.find((p) => p.uid === uid);
  const simple = placement && simplePersonOf(draft, placement);
  if (!simple || !placement) return undefined;
  const { event, state } = simple;
  const { character, characterType } = event as { character: string; characterType: string };
  const moves = state?.movement ?? null;
  let id = placementId(map, uid);
  if (character) {
    draft.setFile(map, { placements: draft.file(map).placements.filter((p) => p.uid !== uid) });
    id = placeCharacter(draft, map, placement, character, { when: placement.here }) ?? id;
    const key = thingRef(id);
    if (key?.kind === 'c') {
      changePlace(draft, character, key.key, { direction: placement.direction, movement: moves, activity: placement.activity });
      // the new place came first; an older place without a condition must stay reachable, one with a condition decides first
      if (!placement.here) reorderPlace(draft, character, key.key, (draft.character(character)?.places.length ?? 1) - 1);
    }
  } else {
    const sprite = state?.appearance.appearance;
    const look = placement.appearance ?? (sprite && (sprite.isFromTileset || sprite.characterName) ? { ...state.appearance, direction: placement.direction } : null);
    draft.setPlacement(map, uid, { event: '', who: `@${characterType}`, movement: moves, appearance: look });
  }
  if (!usedElsewhere(draft, event.dbSymbol)) draft.removeEvent(event.dbSymbol);
  return id;
};

/** "Open full editor" for someone made from a card: they keep their words and get an event graph. Returns its symbol */
export const giveEvent = (draft: MapDraft, id: string, name: string): string | undefined => {
  const ref = thingRef(id);
  if (ref?.kind === 'p') {
    const placement = draft.file(ref.map).placements.find((p) => p.uid === ref.uid);
    if (!placement) return undefined;
    if (placement.event) return placement.event;
    const state = createEventState('default', 'Default');
    if (placement.movement) state.movement = placement.movement;
    const event = draft.newEvent(name, { characterType: placement.who.replace(/^@/, ''), states: [state] } as never);
    draft.setPlacement(ref.map, ref.uid, { event });
    return event;
  }
  if (ref?.kind === 'c') {
    const place = draft.character(ref.character)?.places.find((p) => p.key === ref.key);
    if (!place) return undefined;
    if (place.event) return place.event;
    const state = createEventState('default', 'Default');
    if (place.movement) state.movement = place.movement;
    const event = draft.newEvent(name, { character: ref.character, states: [state] } as never);
    changePlace(draft, ref.character, ref.key, { event });
    return event;
  }
  return undefined;
};
