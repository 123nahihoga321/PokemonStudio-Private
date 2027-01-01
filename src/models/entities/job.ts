import { z } from 'zod';
import { POSITIVE_OR_ZERO_INT } from './common';
import { CONDITION_VALIDATOR, PERIODS } from './worldLogic';

// Jobs (Habitat H2.2): what things and people on the map do besides talking. Things (one job, no person): sign, door, item.
// People: trainer, shop, healer, blocks the path. Both: rest or wait here (H3.2). A gift is a line (role "must", Then: give item), not a job.
// Stored as "behaviours" of a placement or a character; words are text ids in that map's or character's dialog file.
// Runtime: World::JobsCompiler and World::Jobs in the PSDK fork (4_Systems_811_World_Jobs.rb).

const TEXT = POSITIVE_OR_ZERO_INT.nullable().default(null);
const WHEN = CONDITION_VALIDATOR.nullable().default(null);
const DIRECTION = z.union([z.literal(0), z.literal(2), z.literal(4), z.literal(6), z.literal(8)]);

/** One thing a shop sells */
export const WARE_VALIDATOR = z.object({
  item: z.string().default(''),
  /** null = the item's own price */
  price: z.number().int().min(1).nullable().default(null),
  when: WHEN,
});
export type StudioWare = z.infer<typeof WARE_VALIDATOR>;

/** Where a door leads. x, y: the tile, also where it was when the other door or the spot is gone */
export const DOOR_TARGET_VALIDATOR = z.object({
  map: POSITIVE_OR_ZERO_INT,
  x: POSITIVE_OR_ZERO_INT,
  y: POSITIVE_OR_ZERO_INT,
  /** facing on arrival, 0 = as before */
  direction: DIRECTION.default(0),
  /** uid of the door on the other side: the player comes out in front of it, also after it was moved. 0 = none */
  door: POSITIVE_OR_ZERO_INT.default(0),
  /** key of a spot of that map */
  spot: z.string().default(''),
});
export type StudioDoorTarget = z.infer<typeof DOOR_TARGET_VALIDATOR>;

const SIGN = z.object({ kind: z.literal('sign') });
const DOOR = z.object({
  kind: z.literal('door'),
  to: DOOR_TARGET_VALIDATOR.nullable().default(null),
  /** sound effect in audio/se */
  sound: z.string().default(''),
  /** open while this holds */
  when: WHEN,
  /** words when it is locked */
  locked: TEXT,
});
const ITEM = z.object({ kind: z.literal('item'), item: z.string().default(''), count: z.number().int().min(1).default(1), hidden: z.boolean().default(false) });
const TRAINER = z.object({
  kind: z.literal('trainer'),
  trainer: z.string().default(''),
  /** tiles they see ahead; 0 = only when talked to */
  sight: z.number().int().min(0).max(15).default(4),
  before: TEXT,
  /** words before a rematch; none = the same */
  again: TEXT,
  /** null = never again */
  rematch: z.union([z.object({ days: z.number().int().min(1) }).strict(), z.object({ when: CONDITION_VALIDATOR }).strict()]).nullable().default(null),
  /** the player's Pokémon remember a battle against them (P1.1); not said: named characters yes, background people no */
  remember: z.boolean().optional(),
  when: WHEN,
});
const SHOP = z.object({ kind: z.literal('shop'), shop: z.string().default(''), extras: z.array(WARE_VALIDATOR).default([]), when: WHEN });
const HEALER = z.object({
  kind: z.literal('healer'),
  ask: TEXT,
  after: TEXT,
  /** music effect in audio/me */
  sound: z.string().default(''),
  /** the player wakes up here after losing */
  returnHere: z.boolean().default(true),
  when: WHEN,
});
/** What someone does once the way is free */
export const AFTER_BLOCK = ['leaves', 'aside', 'stays'] as const;
const BLOCKS = z.object({
  kind: z.literal('blocks'),
  /** the way is free once this holds */
  until: WHEN,
  text: TEXT,
  /** area they guard ("map012.a1"); empty = only the tile they stand on */
  area: z.string().default(''),
  after: z.enum(AFTER_BLOCK).default('leaves'),
  /** spot they step to ("map012.s1"); empty = a free tile beside them */
  aside: z.string().default(''),
  /** a character's place where they block ("p2"); empty for a background person */
  place: z.string().default(''),
});

/** "Rest or wait here" (H3.2a): the player lets the time pass; World::Rest in 4_Systems_824_World_Clock.rb */
const REST = z.object({
  kind: z.literal('rest'),
  /** until which parts of the day begin next */
  until: z.array(z.enum(PERIODS)).default(['morning']),
  /** only those that still come before midnight */
  sameDay: z.boolean().default(false),
  /** null = nothing */
  price: z.union([z.object({ amount: z.number().int().min(1) }).strict(), z.object({ item: z.string(), count: z.number().int().min(1) }).strict()]).nullable().default(null),
  heals: z.enum(['full', 'half', 'none']).default('full'),
  /** scenes of World › Scenes: before the time moves, and afterwards */
  before: z.string().default(''),
  after: z.string().default(''),
  ask: TEXT,
  refused: TEXT,
  poor: TEXT,
  /** music effect in audio/me */
  sound: z.string().default(''),
  returnHere: z.boolean().default(false),
  when: WHEN,
});

export const JOB_VALIDATOR = z.discriminatedUnion('kind', [SIGN, DOOR, ITEM, TRAINER, SHOP, HEALER, BLOCKS, REST]);
export type StudioJob = z.infer<typeof JOB_VALIDATOR>;
export type StudioJobKind = StudioJob['kind'];
export type JobOf<K extends StudioJobKind> = Extract<StudioJob, { kind: K }>;

export const THING_KINDS = ['sign', 'door', 'item', 'rest'] as const;
export type StudioThingKind = (typeof THING_KINDS)[number];
export const PERSON_JOBS = ['trainer', 'shop', 'healer', 'blocks', 'rest'] as const;
export type StudioPersonJobKind = (typeof PERSON_JOBS)[number];

/** Fields of each job that hold a text id */
export const JOB_TEXTS = { sign: [], door: ['locked'], item: [], trainer: ['before', 'again'], shop: [], healer: ['ask', 'after'], blocks: ['text'], rest: ['ask', 'refused', 'poor'] } as const satisfies Record<StudioJobKind, readonly string[]>;

/** What a new place to rest is; everything can be changed afterwards */
export const REST_PRESETS = {
  bed: { until: ['morning'], sameDay: false, heals: 'full' },
  wait: { until: [...PERIODS], sameDay: true, heals: 'none' },
  /** for one of an item, and its picture moves (P2) */
  campfire: { until: ['morning'], sameDay: false, heals: 'half' },
} satisfies Record<string, Pick<JobOf<'rest'>, 'until' | 'sameDay' | 'heals'>>;

export const newJob = <K extends StudioJobKind>(kind: K, change: Partial<JobOf<K>> = {}): JobOf<K> => JOB_VALIDATOR.parse({ kind, ...change }) as JobOf<K>;
export const jobOf = <K extends StudioJobKind>(jobs: StudioJob[] | undefined, kind: K): JobOf<K> | undefined => jobs?.find((job): job is JobOf<K> => job.kind === kind);

/** Text ids of jobs, read or replaced through `map` */
export const mapJobTexts = (jobs: StudioJob[], map: (id: number) => number): StudioJob[] =>
  jobs.map((job) => {
    const copy = { ...job } as Record<string, unknown>;
    JOB_TEXTS[job.kind].forEach((field) => {
      if (typeof copy[field] === 'number') copy[field] = map(copy[field] as number);
    });
    return copy as StudioJob;
  });

/** Someone who blocks the path and leaves once it is free: when. undefined when they do not (H2.2) */
export const leavesWhen = (jobs: StudioJob[], place = '') => {
  const job = jobs.find((entry): entry is JobOf<'blocks'> => entry.kind === 'blocks' && (!entry.place || entry.place === place));
  return job?.after === 'leaves' ? job.until ?? undefined : undefined;
};
