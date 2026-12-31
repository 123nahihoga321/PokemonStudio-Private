import { z } from 'zod';
import { CLOCK_VALIDATOR, NEW_CLOCK } from './clock';
import { POSITIVE_OR_ZERO_INT } from './common';
import { DB_SYMBOL_VALIDATOR } from './dbSymbol';
import { ALWAYS, CONDITION_VALIDATOR, EFFECT_LIST_VALIDATOR } from './worldLogic';

// Memory: what the author's game knows (milestone 1: world state; meters and situations since H4.2, facts since H4.3). One file per group in Data/Studio/worldStates/<dbSymbol>.json.
// Runtime: PSDK fork, scripts/4_Systems_805_World.rb (Studio::StateGroup, World::State) 4_Systems_813_World_Meters.rb and 4_Systems_814_World_Facts.rb.

export const WORLD_STATE_TYPES = ['flag', 'number', 'choice', 'reference', 'text', 'situation', 'fact', 'moment', 'named'] as const;
export type StudioWorldStateType = (typeof WORLD_STATE_TYPES)[number];
export const WORLD_STATE_SCOPES = ['global', 'event', 'character', 'map', 'quest', 'pokemon'] as const;
export type StudioWorldStateScope = (typeof WORLD_STATE_SCOPES)[number];
export const WORLD_STATE_REF_KINDS = ['character', 'map', 'item', 'creature', 'quest', 'trainer'] as const;
export type StudioWorldStateRefKind = (typeof WORLD_STATE_REF_KINDS)[number];
export const WORLD_STATE_OWNER_KINDS = ['quest', 'character', 'event', 'map'] as const;

/** Lowest switch / variable handed out: PSDK reserves switches 1-100 (Yuki::Sw) and variables 1-56 (Yuki::Var). */
export const FIRST_FREE_SWITCH = 201;
export const FIRST_FREE_VARIABLE = 101;
/** Highest id the runtime accepts (keeps Game_Switches / Game_Variables arrays reasonable). */
export const MAX_STORAGE_ID = 99_999;

export const WORLD_STATE_KEY_VALIDATOR = z.string().regex(/^[a-z_][a-z0-9_]*$/, 'Use lowercase letters, digits and _');
export const WORLD_STATE_PATH_VALIDATOR = z.string().regex(/^([a-z_][a-z0-9_]*(\/[a-z_][a-z0-9_]*)*)?$/, 'Use folder/sub_folder with lowercase letters');

/** Dialog file with the names in Memory the player can see (World::MEMORY_TEXTS) */
export const MEMORY_CSV_FILE_ID = 760000;

/** A named range of a meter: it begins at `from` and ends where the next one begins */
export const METER_BAND_VALIDATOR = z.object({
  key: z.string().min(1),
  from: z.number().int(),
  name: z.number().int().nonnegative().nullable().default(null),
  then: EFFECT_LIST_VALIDATOR.default([]),
});
export type StudioMeterBand = z.infer<typeof METER_BAND_VALIDATOR>;
export const METER_DAILY_VALIDATOR = z.object({
  by: z.number().int().positive(),
  unit: z.enum(['number', 'percent']).default('number'),
  way: z.enum(['up', 'down', 'toward']).default('up'),
  /** toward: where it stops */
  to: z.number().int().default(0),
  when: CONDITION_VALIDATOR.nullable().default(null),
});
export type StudioMeterDaily = z.infer<typeof METER_DAILY_VALIDATOR>;
/** What the player gets to see; nothing unless the author says so */
export const METER_SHOW_VALIDATOR = z.object({
  see: z.enum(['never', 'always', 'when']).default('never'),
  when: CONDITION_VALIDATOR.nullable().default(null),
  /** owners it is shown for; none = all of them */
  who: z.array(z.string()).default([]),
  as: z.enum(['word', 'number', 'bar']).default('word'),
  message: z.boolean().default(false),
  title: z.number().int().nonnegative().nullable().default(null),
});
export type StudioMeterShow = z.infer<typeof METER_SHOW_VALIDATOR>;
export const METER_VALIDATOR = z.object({
  bands: z.array(METER_BAND_VALIDATOR).default([]),
  /** number of the next band key: a key is never used again, conditions may name it */
  nextBand: z.number().int().positive().default(1),
  daily: METER_DAILY_VALIDATOR.nullable().default(null),
  show: METER_SHOW_VALIDATOR.default({}),
});
export type StudioMeter = z.infer<typeof METER_VALIDATOR>;

/** Something the player can know. Its words are texts of MEMORY_CSV_FILE_ID; the name is the title when there is none */
const FACT_TEXT = z.number().int().nonnegative().nullable().default(null);
export const FACT_VALIDATOR = z.object({
  title: FACT_TEXT,
  /** what the journal says: when first told; once confirmed and once it turned out false, when that says something else */
  heard: FACT_TEXT,
  confirmed: FACT_TEXT,
  refuted: FACT_TEXT,
  /** in the journal; message: "New in your journal" */
  show: z.object({ see: z.enum(['never', 'always', 'when']).default('always'), when: CONDITION_VALIDATOR.nullable().default(null), message: z.boolean().default(true) }).default({}),
  /** characters, and background types ("@guard"), who know it from the start */
  knownBy: z.array(z.string()).default([]),
});
export type StudioFact = z.infer<typeof FACT_VALIDATOR>;
export const NEW_FACT: StudioFact = FACT_VALIDATOR.parse({});
export const FACT_TEXTS = ['title', 'heard', 'confirmed', 'refuted'] as const;
export type StudioFactText = (typeof FACT_TEXTS)[number];

/** Something a Pokémon can have lived through (P1.1); the name is the sentence when there is none */
export const MOMENT_VALIDATOR = z.object({
  /** the sentence on its page */
  text: FACT_TEXT,
  /** the player reads it there */
  see: z.boolean().default(true),
});
export type StudioMoment = z.infer<typeof MOMENT_VALIDATOR>;
export const NEW_MOMENT: StudioMoment = MOMENT_VALIDATOR.parse({});
/** A name in the story for one Pokémon (P1.3): every When and Then finds it by this, whatever its nickname and wherever it is */
export const NAMED_VALIDATOR = z.object({
  /** the player may release or trade it */
  free: z.boolean().default(false),
});
export type StudioNamed = z.infer<typeof NAMED_VALIDATOR>;
export const NEW_NAMED: StudioNamed = NAMED_VALIDATOR.parse({});
/** What the game notes on Pokémon by itself: kinds that are off, sentences of the project's own, days in a box that are "a long time" */
export const MOMENT_SETTINGS_VALIDATOR = z.object({
  off: z.array(z.string()).default([]),
  texts: z.record(z.string(), z.number().int().nonnegative()).default({}),
  long: z.number().int().positive().default(20),
});
export type StudioMomentSettings = z.infer<typeof MOMENT_SETTINGS_VALIDATOR>;

export const WORLD_STATE_ENTRY_VALIDATOR = z
  .object({
    uid: z.number().int().positive(),
    key: WORLD_STATE_KEY_VALIDATOR,
    type: z.enum(WORLD_STATE_TYPES),
    scope: z.enum(WORLD_STATE_SCOPES),
    switchId: z.number().int().positive().max(MAX_STORAGE_ID).optional(),
    variableId: z.number().int().positive().max(MAX_STORAGE_ID).optional(),
    default: z.union([z.boolean(), z.number().int(), z.string()]),
    min: z.number().int().optional(),
    max: z.number().int().optional(),
    choices: z.array(z.string()).optional(),
    refKind: z.enum(WORLD_STATE_REF_KINDS).optional(),
    description: z.string().default(''),
    tags: z.array(z.string()).default([]),
    owner: z.object({ kind: z.enum(WORLD_STATE_OWNER_KINDS), dbSymbol: z.string() }).optional(),
    /** name for people; the key is made from it once and stays (scripts use it) */
    label: z.string().optional(),
    /** a number with bands, a change per day or something to show */
    meter: METER_VALIDATOR.optional(),
    /** something the player can know; its switch is "the player knows it" */
    fact: FACT_VALIDATOR.optional(),
    /** something a Pokémon can remember */
    moment: MOMENT_VALIDATOR.optional(),
    /** the name of a Pokémon in the story */
    named: NAMED_VALIDATOR.optional(),
    /** a situation: its When, and what happens when it becomes true. A fact: what happens when the player learns it */
    when: CONDITION_VALIDATOR.optional(),
    then: EFFECT_LIST_VALIDATOR.optional(),
    repeat: z.enum(['once', 'every']).optional(),
    /** a situation: scene of World › Scenes played at the next quiet moment after it became true (H4.4) */
    scene: z.string().optional(),
  })
  .superRefine((entry, ctx) => {
    const problem = worldStateEntryProblem(entry as StudioWorldStateEntry);
    if (problem) ctx.addIssue({ code: z.ZodIssueCode.custom, message: problem });
  });
export type StudioWorldStateEntry = z.infer<typeof WORLD_STATE_ENTRY_VALIDATOR>;

export const STATE_GROUP_VALIDATOR = z.object({
  klass: z.literal('StateGroup'),
  id: POSITIVE_OR_ZERO_INT,
  dbSymbol: DB_SYMBOL_VALIDATOR,
  path: WORLD_STATE_PATH_VALIDATOR,
  description: z.string(),
  entries: z.array(WORLD_STATE_ENTRY_VALIDATOR),
});
export type StudioStateGroup = z.infer<typeof STATE_GROUP_VALIDATOR>;

/** Data/Studio/worldStateIds.json: ids are never reused, even after deletion. */
export const WORLD_STATE_IDS_VALIDATOR = z.object({
  nextUid: z.number().int().positive(),
  nextSwitch: z.number().int().positive(),
  nextVariable: z.number().int().positive(),
  /** next text of MEMORY_CSV_FILE_ID */
  nextText: z.number().int().nonnegative().optional(),
  /** days that count at once for changes per day when the game follows the computer's clock (7 when not said) */
  daysAway: z.number().int().positive().optional(),
  /** titles of the journal's pages and of its button in the game's menu, texts of MEMORY_CSV_FILE_ID; the engine's own words when not said */
  journal: z.object({ facts: FACT_TEXT, standing: FACT_TEXT, menu: FACT_TEXT }).optional(),
  /** the game's clock (H3.2); one that cannot be read is replaced by the usual one */
  clock: CLOCK_VALIDATOR.optional().catch(NEW_CLOCK),
  /** what the game notes on each Pokémon (P1.1); the usual when not said */
  moments: MOMENT_SETTINGS_VALIDATOR.optional(),
});
export const DAYS_AWAY = 7;
export type StudioWorldStateIds = z.infer<typeof WORLD_STATE_IDS_VALIDATOR>;

/** Does this entry own a switch? (global flags, facts) */
export const ownsSwitch = (entry: Pick<StudioWorldStateEntry, 'type' | 'scope'>) => entry.scope === 'global' && (entry.type === 'flag' || entry.type === 'fact');
/** Does this entry own a variable? (global number, choice, reference) */
export const ownsVariable = (entry: Pick<StudioWorldStateEntry, 'type' | 'scope'>) =>
  entry.scope === 'global' && (entry.type === 'number' || entry.type === 'choice' || entry.type === 'reference');

/** First problem of an entry, or undefined */
export const worldStateEntryProblem = (entry: StudioWorldStateEntry): string | undefined => {
  if (ownsSwitch(entry) && entry.switchId === undefined) return `${entry.key}: ${entry.type === 'fact' ? 'a fact' : 'a global flag'} needs a switch id`;
  if (ownsVariable(entry) && entry.variableId === undefined) return `${entry.key}: a global ${entry.type} needs a variable id`;
  if (!ownsSwitch(entry) && entry.switchId !== undefined) return `${entry.key}: only global flags and facts own a switch`;
  if (!ownsVariable(entry) && entry.variableId !== undefined) return `${entry.key}: only global numbers, choices and references own a variable`;
  if (entry.meter && entry.type !== 'number') return `${entry.key}: only a number can be a meter`;
  switch (entry.type) {
    case 'situation':
      if (entry.scope !== 'global') return `${entry.key}: a situation is the same for everyone`;
      if (!entry.when) return `${entry.key}: a situation needs a When`;
      break;
    case 'fact':
      if (entry.scope !== 'global') return `${entry.key}: a fact is known or not: who else knows it is part of it`;
      break;
    case 'moment':
      if (entry.scope !== 'global') return `${entry.key}: a moment is made once, every Pokémon can remember it`;
      break;
    case 'named':
      if (entry.scope !== 'global') return `${entry.key}: a name in the story is made once`;
      break;
    case 'flag':
      if (typeof entry.default !== 'boolean') return `${entry.key}: a flag's default is on or off`;
      break;
    case 'text':
      if (typeof entry.default !== 'string') return `${entry.key}: a text's default is text`;
      break;
    case 'choice':
      if (!entry.choices?.length) return `${entry.key}: a choice needs at least one option`;
      if (typeof entry.default !== 'number' || entry.default < 0 || entry.default >= entry.choices.length) return `${entry.key}: default is not one of the options`;
      break;
    case 'reference':
      if (!entry.refKind) return `${entry.key}: say what the reference points to`;
      if (typeof entry.default !== 'number') return `${entry.key}: a reference's default is an id`;
      break;
    case 'number':
      if (typeof entry.default !== 'number') return `${entry.key}: a number's default is a number`;
      if (entry.min !== undefined && entry.max !== undefined && entry.min > entry.max) return `${entry.key}: min is above max`;
      if (entry.min !== undefined && entry.default < entry.min) return `${entry.key}: default is below min`;
      if (entry.max !== undefined && entry.default > entry.max) return `${entry.key}: default is above max`;
      break;
  }
  return undefined;
};

/** Namespace authors see: the path with dots, or the dbSymbol when the path is empty (same rule as the runtime). */
export const stateGroupNamespace = (group: Pick<StudioStateGroup, 'path' | 'dbSymbol'>) => (group.path.trim() ? group.path.replaceAll('/', '.') : group.dbSymbol);
/** Full name, e.g. verdale.bridge.repaired */
export const worldStateFullName = (group: Pick<StudioStateGroup, 'path' | 'dbSymbol'>, entry: Pick<StudioWorldStateEntry, 'key'>) =>
  `${stateGroupNamespace(group)}.${entry.key}`;

/** Turns any text (an RMXP switch name, a story value) into a valid key */
export const toWorldStateKey = (text: string) => {
  const key = text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .replace(/_+/g, '_');
  if (!key) return 'unnamed';
  return /^[a-z_]/.test(key) ? key : `n_${key}`;
};

/** Default value for a type */
export const defaultForType = (type: StudioWorldStateType): boolean | number | string => (type === 'flag' || type === 'situation' || type === 'fact' || type === 'moment' || type === 'named' ? false : type === 'text' ? '' : 0);

export const isNamed = (entry: Pick<StudioWorldStateEntry, 'type'>) => entry.type === 'named';
export const isMoment = (entry: Pick<StudioWorldStateEntry, 'type'>) => entry.type === 'moment';
export const isFact = (entry: Pick<StudioWorldStateEntry, 'type'>) => entry.type === 'fact';
export type StudioSituationEntry = StudioWorldStateEntry & { type: 'situation' };
export const isSituation = (entry: StudioWorldStateEntry): entry is StudioSituationEntry => entry.type === 'situation';
export const situationWhen = (entry: StudioWorldStateEntry) => entry.when ?? ALWAYS;
/** Bands by their beginning, as the game sorts them */
export const sortedBands = (entry: Pick<StudioWorldStateEntry, 'meter'>): StudioMeterBand[] => [...(entry.meter?.bands ?? [])].sort((a, b) => a.from - b.from);
/** Position of the band a value is in (World::Meters.band_index): below the first band is still the first band */
export const bandIndex = (bands: Pick<StudioMeterBand, 'from'>[], value: number) => {
  let index = bands.length - 1;
  while (index > 0 && bands[index].from > value) index--;
  return index;
};
export const NEW_METER: StudioMeter = METER_VALIDATOR.parse({});

/** Counters computed from the data (used when worldStateIds.json is missing or behind the data) */
export const computeWorldStateIds = (groups: StudioStateGroup[], known?: StudioWorldStateIds): StudioWorldStateIds => {
  const ids: StudioWorldStateIds = { nextUid: 1, nextSwitch: FIRST_FREE_SWITCH, nextVariable: FIRST_FREE_VARIABLE, ...known };
  const passText = (text: number | null | undefined) => {
    if (typeof text === 'number') ids.nextText = Math.max(ids.nextText ?? 0, text + 1);
  };
  [known?.journal?.facts, known?.journal?.standing, known?.journal?.menu, ...Object.values(known?.moments?.texts ?? {})].forEach(passText);
  groups.forEach((group) =>
    group.entries.forEach((entry) => {
      ids.nextUid = Math.max(ids.nextUid, entry.uid + 1);
      if (entry.switchId !== undefined) ids.nextSwitch = Math.max(ids.nextSwitch, entry.switchId + 1);
      if (entry.variableId !== undefined) ids.nextVariable = Math.max(ids.nextVariable, entry.variableId + 1);
      [entry.meter?.show.title, ...(entry.meter?.bands ?? []).map((band) => band.name), ...FACT_TEXTS.map((word) => entry.fact?.[word]), entry.moment?.text].forEach(passText);
    }),
  );
  return ids;
};
