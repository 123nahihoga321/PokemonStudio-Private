import { z } from 'zod';
import { POSITIVE_OR_ZERO_INT } from './common';
import { DB_SYMBOL_VALIDATOR } from './dbSymbol';
import { EVENT_APPEARANCE_VALIDATOR } from './event/event';

// Where events are placed: Data/Studio/eventPlacements/<map dbSymbol>.json, one file per map (Verdia milestone 2).
// Kept beside the map file so the map model stays upstream's. Runtime: World::Events (PSDK fork, 806 file).

export const EVENT_PLACEMENT_VALIDATOR = z.object({
  /** stable per map, never reused: keys the event's saved data ("once" nodes, erased forever) */
  uid: z.number().int().positive(),
  event: DB_SYMBOL_VALIDATOR,
  x: POSITIVE_OR_ZERO_INT,
  y: POSITIVE_OR_ZERO_INT,
  z: POSITIVE_OR_ZERO_INT.default(0),
  direction: z.union([z.literal(2), z.literal(4), z.literal(6), z.literal(8)]).default(2),
  /** name other events and nodes use to find it on the map ("lyra") */
  alias: z.string().regex(/^([a-z0-9_-]+)?$/, 'Use lowercase letters, digits, - and _').default(''),
  appearance: EVENT_APPEARANCE_VALIDATOR.nullable().default(null),
});
export type StudioEventPlacement = z.infer<typeof EVENT_PLACEMENT_VALIDATOR>;

export const EVENT_PLACEMENTS_VALIDATOR = z.object({
  klass: z.literal('EventPlacements'),
  id: POSITIVE_OR_ZERO_INT,
  dbSymbol: DB_SYMBOL_VALIDATOR,
  mapId: POSITIVE_OR_ZERO_INT,
  nextUid: z.number().int().positive().default(1),
  placements: z.array(EVENT_PLACEMENT_VALIDATOR),
});
export type StudioEventPlacements = z.infer<typeof EVENT_PLACEMENTS_VALIDATOR>;
