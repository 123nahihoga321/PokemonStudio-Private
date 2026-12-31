import { z } from 'zod';
import { CONDITION_VALIDATOR, type StudioCondition } from './worldLogic';

// A crowd: background people who fill an area of a map without being placed one by one (Habitat H3.4). Part of an area. Who is there is drawn anew at each visit;
// they say what their type says. Runtime: World::Crowds (PSDK fork, 826 file). See docs/claude/milestones/H3_SCHEDULES.md, sections 6 and 17.

/** Most people in one crowd (the same in the game) */
export const CROWD_MOST = 100;
/** Most of a kind against the others */
export const CROWD_SHARES = 5;

export const CROWD_VALIDATOR = z.object({
  /** who is in it, and how many of them against the others */
  people: z.array(z.object({ /** background type: "@sailor" */ type: z.string(), share: z.number().int().min(1).max(CROWD_SHARES).default(1) })),
  /** how many: the first whose "when" holds, like the places of a character. The last one has none: "otherwise" */
  numbers: z.array(z.object({ count: z.number().int().min(0).max(CROWD_MOST), when: CONDITION_VALIDATOR.nullable().default(null) })).min(1),
  does: z.enum(['stroll', 'stand', 'both']).default('stroll'),
  pace: z.enum(['slow', 'walk']).default('slow'),
});
export type StudioCrowd = z.infer<typeof CROWD_VALIDATOR>;
export type StudioCrowdNumber = StudioCrowd['numbers'][number];

export const newCrowd = (type: string | undefined, count = 8): StudioCrowd => CROWD_VALIDATOR.parse({ people: type ? [{ type, share: 3 }] : [], numbers: [{ count, when: null }] });

/** Another number, for a moment that is said in its "when": it comes before "otherwise" */
export const withNumber = (crowd: StudioCrowd, count: number, when: StudioCondition): StudioCrowd => ({ ...crowd, numbers: [...crowd.numbers.slice(0, -1), { count, when }, ...crowd.numbers.slice(-1)] });

/** One of the crowd in an area, as scenes and "Play this scene" call them: "map012.a1#@sailor" (the same in the game, 816) */
export const crowdKey = (place: string, type: string) => `${place}#${type}`;
export const isCrowdKey = (key: string) => key.includes('#@');
/** map, key of the area, type */
export const splitCrowdKey = (key: string): [string, string, string] => {
  const [place, type] = key.split('#');
  const at = place.lastIndexOf('.');
  return [place.slice(0, at), place.slice(at + 1), type];
};
