import { z } from 'zod';
import { POSITIVE_OR_ZERO_INT } from './common';

// What someone does where they are (Habitat H3.1): part of a place of a character and of a person placed on a map. Without it their
// movement counts, as before H3. Runtime: World::Routines (PSDK fork, 823 file). See docs/claude/milestones/H3_SCHEDULES.md, section 2.

const PACE = z.enum(['slow', 'walk', 'run']);
export type StudioPace = z.infer<typeof PACE>;
const DIRECTION = z.union([z.literal(0), z.literal(2), z.literal(4), z.literal(6), z.literal(8)]);

/** A part of another picture (4 × 4 parts, as those of people who walk), still or moving: the same as in a scene (H5.2) */
export const ACTIVITY_POSE_VALIDATOR = z.object({
  /** in graphics/characters */
  picture: z.string().default(''),
  /** which row: 0 = the one they look to */
  direction: DIRECTION.default(0),
  /** which part of the row, 1 to 4, when it is still */
  column: z.number().int().min(1).max(4).default(1),
  motion: z.enum(['still', 'loop']).default('still'),
  /** moving: time for the four parts */
  seconds: z.number().min(0).max(60).default(1),
});
export type StudioActivityPose = z.infer<typeof ACTIVITY_POSE_VALIDATOR>;

/** Longest stay at a stop, in seconds (the same in the game) */
export const LONGEST_STAY = 600;
export const ROUND_STOP_VALIDATOR = z.object({
  /** never reused within a round */
  key: z.string().min(1),
  /** their own place, always the first stop: its tile and side are those of the place */
  home: z.literal(true).optional(),
  x: POSITIVE_OR_ZERO_INT.default(0),
  y: POSITIVE_OR_ZERO_INT.default(0),
  /** a spot of the map: the stop is where it is, also after it moved. x and y count when it is gone */
  spot: z.string().optional(),
  /** where they look: 0 = as they came */
  direction: DIRECTION.default(0),
  /** seconds, from … to */
  stay: z.tuple([z.number().min(0).max(LONGEST_STAY), z.number().min(0).max(LONGEST_STAY)]).default([3, 3]),
  pose: ACTIVITY_POSE_VALIDATOR.optional(),
});
export type StudioRoundStop = z.infer<typeof ROUND_STOP_VALIDATOR>;

export const ACTIVITY_VALIDATOR = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('stroll'),
    /** key of an area of this map; empty = near their place */
    area: z.string().default(''),
    /** tiles from their place, when there is no area */
    within: z.number().int().min(1).max(30).default(4),
    pace: PACE.default('slow'),
  }),
  z.object({
    kind: z.literal('round'),
    stops: z.array(ROUND_STOP_VALIDATOR).min(1),
    /** after the last stop: from the first again, back the same way; or any stop next */
    order: z.enum(['again', 'back', 'any']).default('again'),
    pace: PACE.default('slow'),
  }),
  z.object({ kind: z.literal('pose'), pose: ACTIVITY_POSE_VALIDATOR }),
]);
export type StudioActivity = z.infer<typeof ACTIVITY_VALIDATOR>;
export type StudioRound = Extract<StudioActivity, { kind: 'round' }>;

export const newPose = (): StudioActivityPose => ACTIVITY_POSE_VALIDATOR.parse({});
export const newActivity = (kind: StudioActivity['kind']): StudioActivity => {
  if (kind === 'pose') return { kind, pose: newPose() };
  return ACTIVITY_VALIDATOR.parse(kind === 'round' ? { kind, stops: [{ key: 'home', home: true }] } : { kind });
};
/** A stop at the end of a round */
export const withStop = (round: StudioRound, stop: Partial<StudioRoundStop>): StudioRound => {
  const last = Math.max(0, ...round.stops.map(({ key }) => Number(key.slice(1)) || 0));
  return { ...round, stops: [...round.stops, ROUND_STOP_VALIDATOR.parse({ ...stop, key: `t${last + 1}` })] };
};
