import { z } from 'zod';
import { ENCOUNTER_VALIDATOR, type StudioGroupEncounter } from './groupEncounter';

// A saved start of the game (Habitat H4.1): Data/checkpoints/<dbSymbol>.json. Used for testing only: not part of the game's
// data (not in Data/Studio, so the game does not compile it), written at once and not with "Save project".
// Applied by World::Checkpoints in the PSDK fork (4_Systems_812_World_Checkpoints.rb).

/** What is true: fact id (see factId in utils/lines/situation.ts) -> value */
const FACTS_VALIDATOR = z.record(z.string(), z.union([z.boolean(), z.number(), z.string()]));

export const CHECKPOINT_PLACE_VALIDATOR = z.object({
  map: z.number().int(),
  x: z.number().int(),
  y: z.number().int(),
  direction: z.union([z.literal(2), z.literal(4), z.literal(6), z.literal(8)]).default(2),
});
export type StudioCheckpointPlace = z.infer<typeof CHECKPOINT_PLACE_VALIDATOR>;

/** What the game wrote about a moment kept with F9, next to its complete save */
const TAKEN_VALIDATOR = z.object({
  at: z.string().default(''),
  day: z.number().default(0),
  place: CHECKPOINT_PLACE_VALIDATOR.nullable().catch(null),
  player: z.string().default(''),
  party: z.array(z.object({ specie: z.string(), form: z.number(), level: z.number() })).default([]),
  facts: FACTS_VALIDATOR.default({}),
  /** memory key -> days since it last happened */
  ago: z.record(z.string(), z.number()).default({}),
});

export const CHECKPOINT_VALIDATOR = z.object({
  klass: z.literal('Checkpoint'),
  /** its file name */
  dbSymbol: z.string().regex(/^[a-z][a-z0-9_]*$/),
  /** empty: described by its place and time */
  name: z.string().default(''),
  notes: z.string().default(''),
  /** null: where the kept moment was, else the start of the project */
  place: CHECKPOINT_PLACE_VALIDATOR.nullable().default(null),
  /** empty: as in the kept moment, else as the first actor of the project */
  player: z
    .object({ name: z.string().default(''), gender: z.enum(['', 'boy', 'girl']).default(''), look: z.string().default('') })
    .default({ name: '', gender: '', look: '' }),
  /** null: as in the kept moment, else nobody */
  party: z.array(ENCOUNTER_VALIDATOR).nullable().default(null),
  facts: FACTS_VALIDATOR.default({}),
  /** the complete save this starts from: Data/checkpoints/<save>.save; several checkpoints can share one */
  save: z.string().default(''),
  taken: TAKEN_VALIDATOR.optional(),
});
export type StudioCheckpoint = z.infer<typeof CHECKPOINT_VALIDATOR>;

export const newCheckpoint = (taken: string[], from: Partial<StudioCheckpoint> = {}): StudioCheckpoint => {
  let number = 1;
  while (taken.includes(`checkpoint_${number}`)) number++;
  return CHECKPOINT_VALIDATOR.parse({ ...from, klass: 'Checkpoint', dbSymbol: `checkpoint_${number}` });
};

/** What the game reads when it starts (Data/checkpoints/_start.json) */
export type CheckpointStart = Pick<StudioCheckpoint, 'name' | 'place' | 'player' | 'party' | 'facts' | 'save'>;

export const newPartyMember = (specie: string, level = 5): StudioGroupEncounter =>
  ENCOUNTER_VALIDATOR.parse({ specie, form: 0, shinySetup: { kind: 'automatic', rate: -1 }, levelSetup: { kind: 'fixed', level }, randomEncounterChance: 1, expandPokemonSetup: [] });
