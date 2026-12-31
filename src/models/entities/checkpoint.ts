import { z } from 'zod';
import type { StudioConversationBlock } from './conversation';
import { ENCOUNTER_VALIDATOR, type StudioGroupEncounter } from './groupEncounter';
import type { StudioDoorTarget } from './job';
import { POKEMON_ASK_VALIDATOR, POKEMON_PLACES } from './pokemonAsk';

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

/** A Pokémon of a checkpoint: as trainers have it, what is true of it (P1.2), and its name in the story (P1.3: uid) */
export const CHECKPOINT_MEMBER_VALIDATOR = ENCOUNTER_VALIDATOR.extend({ story: z.array(POKEMON_ASK_VALIDATOR).optional(), named: z.number().int().positive().optional() });
export type StudioCheckpointMember = StudioGroupEncounter & Pick<z.infer<typeof CHECKPOINT_MEMBER_VALIDATOR>, 'story' | 'named'>;
const STORY_AS_KEPT = z
  .array(z.unknown())
  .optional()
  .transform((rows) => rows?.flatMap((row) => POKEMON_ASK_VALIDATOR.safeParse(row).data ?? []));

/** names (P1.3): of the story; where: for those who are not in the party */
const POKEMON_AS_KEPT = z.object({ specie: z.string(), form: z.number(), level: z.number(), story: STORY_AS_KEPT, names: z.array(z.number()).optional(), where: z.enum(POKEMON_PLACES).optional() });

/** What the game wrote about a moment kept with F9, next to its complete save */
const TAKEN_VALIDATOR = z.object({
  at: z.string().default(''),
  day: z.number().default(0),
  place: CHECKPOINT_PLACE_VALIDATOR.nullable().catch(null),
  player: z.string().default(''),
  /** story (P1.2): everything that can be asked about it, as rows that are true; one that cannot be read is left out */
  party: z.array(POKEMON_AS_KEPT).default([]),
  /** Pokémon with a name in the story who are somewhere else */
  others: z.array(POKEMON_AS_KEPT).default([]),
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
  party: z.array(CHECKPOINT_MEMBER_VALIDATOR).nullable().default(null),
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
export type CheckpointStart = Pick<StudioCheckpoint, 'name' | 'place' | 'player' | 'party' | 'facts' | 'save'> & { scene?: SceneStart };

/** A scene the game plays as soon as it is there (H4.5b), read by World::ScenePlay in the PSDK fork (4_Systems_816_World_Scene_Play.rb) */
export type SceneStart = (/** a scene of World › Scenes */ { name: string } | /** a line, and the scene that follows it */ { speaker: string; line: number }) & {
  /** whoever "this person" is: "lyra", "map012#7", "@sailor"; empty: nobody */
  who: string;
  /** the player starts beside them, wherever they are at that moment; empty: at the start's place */
  nextTo: string;
  /** on this side of them (2 below, 4 left, 6 right, 8 above); absent: the one they look to */
  side?: 2 | 4 | 6 | 8;
  /** false: nobody talks to them, the player walked into a place, so they do not look up */
  turn?: false;
  /** block to begin with */
  from?: string;
  /** what steps before it left, as blocks of the scene: where the player was taken, the colour of the screen, a picture, the music; stage: every step that moved people or the camera, and who came along or stayed behind */
  before?: SceneBefore;
};
export type SceneBefore = { goTo?: StudioDoorTarget; screen?: StudioConversationBlock; /** black bars (H5.4) */ bars?: true; picture?: StudioConversationBlock; music?: StudioConversationBlock; /** the step “Choose a Pokémon”: the first that fits is chosen (P1.3) */ chosen?: StudioConversationBlock; stage?: StudioConversationBlock[] };

export const newPartyMember = (specie: string, level = 5): StudioGroupEncounter =>
  ENCOUNTER_VALIDATOR.parse({ specie, form: 0, shinySetup: { kind: 'automatic', rate: -1 }, levelSetup: { kind: 'fixed', level }, randomEncounterChance: 1, expandPokemonSetup: [] });
