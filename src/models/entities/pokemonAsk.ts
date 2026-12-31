import { z } from 'zod';

// The question "A Pokémon…" (P1.2): who, and what is asked about them. The same rows say what is true of a Pokémon in a checkpoint ("Its story").
// Runtime: World::Asking in the PSDK fork (4_Systems_829_World_Asking.rb).

export const STATE_OPS = ['is', 'eq', 'ne', 'gt', 'ge', 'lt', 'le', 'in'] as const;
/** Questions about the band of a meter (H4.2); their value is the band's key, so its limits can move */
export const BAND_OPS = ['band_is', 'band_ge', 'band_le'] as const;
export const COMPARE_OPS = ['eq', 'ne', 'gt', 'ge', 'lt', 'le'] as const;
export const STATE_VALUE = z.union([z.boolean(), z.number(), z.string()]);

/** one: somebody in the party; chosen: the one a When found last */
export const POKEMON_WHO = ['one', 'first', 'all', 'chosen'] as const;
/** The Pokémon with a name in the story (P1.3): "named:12", 12 being the name's uid in Memory. Runtime: World::Named (830) */
export type StudioNamedWho = `named:${number}`;
export type StudioPokemonWho = (typeof POKEMON_WHO)[number] | StudioNamedWho;
const NAMED = /^named:\d+$/;
export const isNamedWho = (who: unknown): who is StudioNamedWho => typeof who === 'string' && NAMED.test(who);
export const namedWho = (uid: number): StudioNamedWho => `named:${uid}`;
/** uid of the name; undefined: it is about somebody else */
export const namedUid = (who: unknown): number | undefined => (isNamedWho(who) ? Number(who.slice(6)) : undefined);
export const NAMED_WHO_VALIDATOR = z.custom<StudioNamedWho>(isNamedWho);
/** Where the one with a name is; nobody: the name was not given yet */
export const POKEMON_PLACES = ['party', 'box', 'daycare', 'away', 'gone', 'nobody'] as const;
export type StudioPokemonPlace = (typeof POKEMON_PLACES)[number];
export const POKEMON_HEALTH = ['unhurt', 'hurt', 'badly', 'fallen'] as const;
export type StudioPokemonHealth = (typeof POKEMON_HEALTH)[number];
export const MET_WAYS = ['caught', 'hatched', 'given', 'traded', 'joined', 'older'] as const;
export const MET_STATES = ['unhurt', 'hurt', 'barely'] as const;
/** What the game notes by itself, as questions: "somebody who matters" is asked as "beat" or "fell to" */
export const LIVED_KINDS = ['first_win', 'beat', 'fell', 'stronger', 'first_fall', 'last', 'evolved', 'back'] as const;
export type StudioLivedKind = (typeof LIVED_KINDS)[number];
export const POKEMON_COUNTS = ['battles', 'turns', 'beat', 'beat_stronger', 'fell', 'fell_stronger', 'pulled_back', 'held_on', 'party_days'] as const;
export type StudioPokemonCount = (typeof POKEMON_COUNTS)[number];

/** no: it is not so */
const NO = { no: z.boolean().optional() };
const NUMBER = { op: z.enum(COMPARE_OPS), value: z.number().int() };
export const POKEMON_ASK_VALIDATOR = z.discriminatedUnion('ask', [
  // family: also what it evolves into
  z.object({ ask: z.literal('species'), pokemon: z.string(), form: z.number().int().nonnegative().optional(), family: z.boolean().optional(), ...NO }),
  z.object({ ask: z.literal('type'), type: z.string(), ...NO }),
  z.object({ ask: z.literal('level'), ...NUMBER }),
  z.object({ ask: z.literal('move'), move: z.string(), ...NO }),
  // item: '' = anything
  z.object({ ask: z.literal('item'), item: z.string(), ...NO }),
  z.object({ ask: z.literal('health'), is: z.enum(POKEMON_HEALTH), ...NO }),
  z.object({ ask: z.literal('friendship'), ...NUMBER }),
  z.object({ ask: z.literal('met'), how: z.enum(MET_WAYS), ...NO }),
  z.object({ ask: z.literal('met_at'), place: z.string(), ...NO }),
  z.object({ ask: z.literal('met_from'), who: z.string(), ...NO }),
  z.object({ ask: z.literal('met_state'), is: z.enum(MET_STATES), ...NO }),
  // moment: of the game, or the uid of one of the author's; who: for "beat" and "fell", nobody = anybody who matters
  z.object({ ask: z.literal('lived'), moment: z.union([z.enum(LIVED_KINDS), z.number().int().positive()]), who: z.string().optional(), ...NO }),
  z.object({ ask: z.literal('used'), count: z.enum(POKEMON_COUNTS), ...NUMBER }),
  z.object({ ask: z.literal('days'), ...NUMBER }),
  // an entry of Memory kept for each Pokémon
  z.object({ ask: z.literal('state'), uid: z.number().int().positive(), op: z.enum([...STATE_OPS, ...BAND_OPS]), value: z.union([STATE_VALUE, z.array(STATE_VALUE)]) }),
  // of one with a name in the story (P1.3)
  z.object({ ask: z.literal('where'), is: z.enum(POKEMON_PLACES), ...NO }),
]);
export type StudioPokemonAsk = z.infer<typeof POKEMON_ASK_VALIDATOR>;
export type StudioPokemonAskKind = StudioPokemonAsk['ask'];
/** Rows that can be turned round ("is not") */
export const canBeNot = (ask: StudioPokemonAsk): ask is Extract<StudioPokemonAsk, { no?: boolean }> => !['level', 'friendship', 'used', 'days', 'state'].includes(ask.ask);

/** What can be said of a Pokémon in a checkpoint besides its species, level, moves and item */
export const STORY_KINDS: StudioPokemonAskKind[] = ['met', 'met_at', 'met_from', 'met_state', 'days', 'lived', 'used', 'health', 'friendship', 'state'];
