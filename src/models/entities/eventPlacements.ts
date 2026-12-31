import { z } from 'zod';
import { ACTIVITY_VALIDATOR } from './activity';
import { POSITIVE_OR_ZERO_INT } from './common';
import { CROWD_VALIDATOR } from './crowd';
import { DB_SYMBOL_VALIDATOR } from './dbSymbol';
import { EVENT_APPEARANCE_VALIDATOR, EVENT_STATE_MOVEMENT_VALIDATOR } from './event/event';
import { JOB_VALIDATOR, THING_KINDS, type StudioThingKind } from './job';
import { LINE_VALIDATOR } from './line';
import { CONDITION_VALIDATOR } from './worldLogic';

// Who and what stands on a map: Data/Studio/eventPlacements/<map dbSymbol>.json, one file per map (Verdia milestone 2,
// people, signs, spots and areas since Habitat H2). Kept beside the map file so the map model stays upstream's.
// Words of placed people and signs: dialog file 740000 + map id. Runtime: World::Places (PSDK fork, 810 file).

export const MAP_PEOPLE_START_CSV_FILE_ID = 740000;
/** Texts 0 and 1 stay free, as in the files of characters (name, description) */
export const MAP_PEOPLE_FIRST_FREE_TEXT_ID = 2;

export const DIRECTION_VALIDATOR = z.union([z.literal(2), z.literal(4), z.literal(6), z.literal(8)]);
export type StudioDirection = z.infer<typeof DIRECTION_VALIDATOR>;

export const EVENT_PLACEMENT_VALIDATOR = z.object({
  /** stable per map, never reused: keys the saved data ("once" nodes, erased forever) and the heard marks of their words */
  uid: z.number().int().positive(),
  /** event graph it runs; empty = made from the card alone (H2) */
  event: z.union([DB_SYMBOL_VALIDATOR, z.literal('')]).default(''),
  x: POSITIVE_OR_ZERO_INT,
  y: POSITIVE_OR_ZERO_INT,
  z: POSITIVE_OR_ZERO_INT.default(0),
  direction: DIRECTION_VALIDATOR.default(2),
  /** name other events and nodes use to find it on the map ("lyra") */
  alias: z.string().regex(/^([a-z0-9_-]+)?$/, 'Use lowercase letters, digits, - and _').default(''),
  appearance: EVENT_APPEARANCE_VALIDATOR.nullable().default(null),
  /** background type standing here: "@sailor"; empty = a thing or an event */
  who: z.string().default(''),
  /** they are only here while this holds (null = always) */
  here: CONDITION_VALIDATOR.nullable().default(null),
  /** how they move, when no event graph decides it (null = stand still) */
  movement: EVENT_STATE_MOVEMENT_VALIDATOR.nullable().default(null),
  /** what they do here (H3.1); absent: movement says how they move */
  activity: ACTIVITY_VALIDATOR.optional(),
  /** jobs: a thing has one (sign, door, item), a person any number (H2.2: job.ts) */
  behaviours: z.array(JOB_VALIDATOR).default([]),
  /** words of their own, or what a sign says */
  lines: z.array(LINE_VALIDATOR).default([]),
  nextLineKey: z.number().int().positive().default(1),
  /** they also say what everyone of their type says */
  shared: z.boolean().default(true),
});
export type StudioEventPlacement = z.infer<typeof EVENT_PLACEMENT_VALIDATOR>;

/** A named tile: places of characters, later doors and schedules */
export const MAP_SPOT_VALIDATOR = z.object({
  key: z.string().min(1),
  name: z.string(),
  x: POSITIVE_OR_ZERO_INT,
  y: POSITIVE_OR_ZERO_INT,
  direction: DIRECTION_VALIDATOR.default(2),
});
export type StudioMapSpot = z.infer<typeof MAP_SPOT_VALIDATOR>;

export const MAP_RECT_VALIDATOR = z.object({ x: POSITIVE_OR_ZERO_INT, y: POSITIVE_OR_ZERO_INT, w: z.number().int().positive(), h: z.number().int().positive() });
export type StudioMapRect = z.infer<typeof MAP_RECT_VALIDATOR>;
/** A named zone made of one or more rectangles */
export const MAP_AREA_VALIDATOR = z.object({
  key: z.string().min(1),
  name: z.string(),
  rects: z.array(MAP_RECT_VALIDATOR).min(1),
  /** background people who fill it (H3.4) */
  crowd: CROWD_VALIDATOR.optional(),
});
export type StudioMapArea = z.infer<typeof MAP_AREA_VALIDATOR>;

export const EVENT_PLACEMENTS_VALIDATOR = z.object({
  klass: z.literal('EventPlacements'),
  id: POSITIVE_OR_ZERO_INT,
  dbSymbol: DB_SYMBOL_VALIDATOR,
  mapId: POSITIVE_OR_ZERO_INT,
  nextUid: z.number().int().positive().default(1),
  placements: z.array(EVENT_PLACEMENT_VALIDATOR),
  /** peopleFile(mapId); 0 in files made before H2 */
  csvFileId: POSITIVE_OR_ZERO_INT.default(0),
  nextTextId: z.number().int().min(MAP_PEOPLE_FIRST_FREE_TEXT_ID).default(MAP_PEOPLE_FIRST_FREE_TEXT_ID),
  spots: z.array(MAP_SPOT_VALIDATOR).default([]),
  areas: z.array(MAP_AREA_VALIDATOR).default([]),
  /** next free number of a spot ("s4") or area ("a4") key: never reused, memory and characters' places name them */
  nextZone: z.number().int().positive().default(1),
});
export type StudioEventPlacements = z.infer<typeof EVENT_PLACEMENTS_VALIDATOR>;

/** Dialog file with the words of a map's people and signs */
export const peopleFile = (mapId: number) => MAP_PEOPLE_START_CSV_FILE_ID + mapId;

export const newPlacementsFile = (map: { id: number; dbSymbol: string }): StudioEventPlacements =>
  EVENT_PLACEMENTS_VALIDATOR.parse({ klass: 'EventPlacements', id: map.id, dbSymbol: map.dbSymbol, mapId: map.id, csvFileId: peopleFile(map.id), placements: [] });
export const newPlacement = (uid: number, place: Partial<StudioEventPlacement>): StudioEventPlacement => EVENT_PLACEMENT_VALIDATOR.parse({ x: 0, y: 0, ...place, uid });

/** A placement without a person is the thing its first job says: a sign, a door, an item (same as the game) */
export const thingKind = (placement: Pick<StudioEventPlacement, 'behaviours' | 'who'>): StudioThingKind | undefined =>
  placement.who ? undefined : THING_KINDS.find((kind) => placement.behaviours[0]?.kind === kind);

/** Name of a spot or area in memory: "map012.a1" (same as the game) */
export const zoneSubject = (map: string, key: string) => `${map}.${key}`;

/**
 * A placed person or sign seen as someone with lines, so the line cards edit them like a character. Their lines live in the
 * placement, their words and the next text id in the map's file.
 */
export type StudioPlacedPerson = Pick<StudioEventPlacement, 'lines' | 'nextLineKey' | 'shared'> & {
  klass: 'PlacedPerson';
  /** "map012#7": their name in heard marks (same as the game) */
  dbSymbol: string;
  csvFileId: number;
  nextTextId: number;
  /** "@sailor", or empty for a sign */
  who: string;
};
export const placedKey = (map: string, uid: number) => `${map}#${uid}`;
export const splitPlacedKey = (key: string): [string, number] => {
  const at = key.lastIndexOf('#');
  return [key.slice(0, at), Number(key.slice(at + 1))];
};
export const isPlacedKey = (key: string) => key.includes('#');

export const asPlacedPerson = (file: StudioEventPlacements, placement: StudioEventPlacement): StudioPlacedPerson => ({
  klass: 'PlacedPerson',
  dbSymbol: placedKey(file.dbSymbol, placement.uid),
  csvFileId: peopleFile(file.mapId),
  nextTextId: file.nextTextId,
  who: placement.who,
  shared: placement.shared,
  lines: placement.lines,
  nextLineKey: placement.nextLineKey,
});
/** Puts an edited person back into the map's file */
export const withPlacedPerson = (file: StudioEventPlacements, person: StudioPlacedPerson): StudioEventPlacements => {
  const [, uid] = splitPlacedKey(person.dbSymbol);
  const { lines, nextLineKey, shared } = person;
  return {
    ...file,
    csvFileId: peopleFile(file.mapId),
    nextTextId: Math.max(file.nextTextId, person.nextTextId),
    placements: file.placements.map((placement) => (placement.uid === uid ? { ...placement, lines, nextLineKey, shared } : placement)),
  };
};
