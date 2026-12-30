import { z } from 'zod';
import { ACTIVITY_VALIDATOR } from './activity';
import { POSITIVE_OR_ZERO_INT } from './common';
import { EVENT_STATE_MOVEMENT_VALIDATOR } from './event/event';
import { CONDITION_VALIDATOR } from './worldLogic';

// Where a named character can be (Habitat H2). Characters have an ordered list of places and are at the first whose "when"
// holds, so they are never in two places. This list is their schedule (H3). Runtime: World::Places (PSDK fork, 810 file).

export const CHARACTER_PLACE_VALIDATOR = z.object({
  /** never reused */
  key: z.string().min(1),
  map: POSITIVE_OR_ZERO_INT,
  x: POSITIVE_OR_ZERO_INT,
  y: POSITIVE_OR_ZERO_INT,
  direction: z.union([z.literal(2), z.literal(4), z.literal(6), z.literal(8)]).default(2),
  /** a spot of that map: they stand where it is, also after it moved. x and y are used when it is gone */
  spot: z.string().default(''),
  when: CONDITION_VALIDATOR.nullable().default(null),
  /** event graph they run at this place; empty = their lines only */
  event: z.string().default(''),
  movement: EVENT_STATE_MOVEMENT_VALIDATOR.nullable().default(null),
  /** what they do here (H3.1); absent: movement says how they move */
  activity: ACTIVITY_VALIDATOR.optional(),
  /** how they come here from another place: absent = they walk, in front of the player (on this map: H3.1; through doors and over borders: H3.3) */
  comes: z.literal('unseen').optional(),
  /** a spot of this map by which they come here from another map and leave again (H3.3); absent: through doors and over borders */
  by: z.string().optional(),
});
export type StudioCharacterPlace = z.infer<typeof CHARACTER_PLACE_VALIDATOR>;
