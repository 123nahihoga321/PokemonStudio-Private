import { z } from 'zod';
import { BAND_OPS, COMPARE_OPS, NAMED_WHO_VALIDATOR, POKEMON_ASK_VALIDATOR, POKEMON_WHO, type StudioNamedWho, STATE_OPS, STATE_VALUE } from './pokemonAsk';

// Shared condition and effect JSON (milestone 1). Every system uses these from milestone 2 on: event states, dialogue,
// quests, schedules, shops, encounters. Runtime: World::Conditions / World::Effects in the PSDK fork.

export { BAND_OPS, COMPARE_OPS, STATE_OPS };
export type StudioStateOp = (typeof STATE_OPS)[number];
export type StudioBandOp = (typeof BAND_OPS)[number];
export const isBandOp = (op: string): op is StudioBandOp => (BAND_OPS as readonly string[]).includes(op);
/** at_stage and ended_with (milestone 4) also name a stage or an ending */
export const QUEST_CONDITION_STATES = [
  'not_started', 'available', 'active', 'at_stage', 'finished', 'ended_with', 'unrewarded', 'rewarded', 'failed',
] as const;
export const QUEST_EFFECT_ACTIONS = ['start', 'stage', 'objective', 'count', 'reveal', 'finish', 'fail', 'reward', 'restart'] as const;

const OWNER = z.union([z.literal('this'), z.string(), z.number(), z.array(z.number())]).optional();
/** Times of day (PSDK's day/night switches), weather and memory words (Habitat H1); runtime: World::Memory */
export const PERIODS = ['morning', 'day', 'evening', 'night'] as const;
export type StudioPeriod = (typeof PERIODS)[number];
export const WEATHERS = ['rain', 'sun', 'sandstorm', 'hail', 'snow', 'fog', 'wind'] as const;
export type StudioWeather = (typeof WEATHERS)[number];
export const MEMORY_OPS = ['ge', 'eq', 'lt', 'never', 'first'] as const;
export type StudioMemoryOp = (typeof MEMORY_OPS)[number];
/** One thing the game remembers: a kind of thing, who or what it was about, and a detail (which needs a subject) */
const MEMORY_KEY = { signal: z.string().min(1), subject: z.string().optional(), detail: z.string().optional() };
const MEMORY_WINDOW = z.union([z.object({ since: z.object(MEMORY_KEY) }), z.object({ days: z.number().int().min(0) })]);
export type StudioMemoryKey = { signal: string; subject?: string; detail?: string };
export type StudioMemoryWindow = z.infer<typeof MEMORY_WINDOW>;

/** Questions about a fact (H4.3): what the player makes of it, and one about a person (who: "this" or nothing = whoever is asked) */
export const FACT_STATES = ['known', 'heard', 'confirmed', 'false'] as const;
export const FACT_ASKS = [...FACT_STATES, 'from', 'told', 'knows'] as const;
export type StudioFactAsk = (typeof FACT_ASKS)[number];
export const asksWho = (ask: StudioFactAsk) => !(FACT_STATES as readonly string[]).includes(ask);
export const FACT_CHANGES = ['hear', 'confirm', 'refute', 'tell', 'learn'] as const;
export type StudioFactChange = (typeof FACT_CHANGES)[number];

export const WHEREABOUTS = ['place', 'map', 'way', 'nowhere'] as const;
export type StudioWhereabouts = (typeof WHEREABOUTS)[number];

const TIME_TARGET = /^(([01]\d|2[0-3]):[0-5]\d|morning|day|evening|night|next_morning)$/;
const TIME_RANGE = z.string().regex(/^\d{1,2}:\d{2}-\d{1,2}:\d{2}$/, 'Use HH:MM-HH:MM');

export const CONDITION_LEAF_VALIDATOR = z.discriminatedUnion('kind', [
  // a named When (H4.2): an entry of Memory with a When of its own, the same for everyone
  z.object({ kind: z.literal('situation'), uid: z.number().int().positive() }),
  z.object({ kind: z.literal('fact'), uid: z.number().int().positive(), ask: z.enum(FACT_ASKS), who: z.string().optional() }),
  z.object({ kind: z.literal('state'), uid: z.number().int().positive(), op: z.enum([...STATE_OPS, ...BAND_OPS]), value: z.union([STATE_VALUE, z.array(STATE_VALUE)]), owner: OWNER }),
  z.object({ kind: z.literal('quest'), quest: z.string(), is: z.enum(QUEST_CONDITION_STATES), stage: z.string().optional(), ending: z.string().optional() }),
  // objectives have a key that never changes since milestone 4; the position is what older quests and files use
  z.object({ kind: z.literal('objective'), quest: z.string(), key: z.string().optional(), index: z.number().int().nonnegative().optional() }),
  z.object({ kind: z.literal('item'), item: z.string(), count: z.number().int().nonnegative(), op: z.enum(COMPARE_OPS).optional() }),
  // "A Pokémon…" (P1.2): every row is about the same one. pokemon and form instead of asks: how "in the party" was saved before. Read it with questionOf
  z.object({
    kind: z.literal('pokemon'),
    pokemon: z.string().optional(),
    form: z.number().int().nonnegative().optional(),
    who: z.union([z.enum(POKEMON_WHO), NAMED_WHO_VALIDATOR]).optional(),
    asks: z.array(POKEMON_ASK_VALIDATOR).optional(),
  }),
  z.object({ kind: z.literal('badge'), badge: z.number().int().min(1).max(8), region: z.number().int().positive().optional() }),
  z.object({ kind: z.literal('money'), op: z.enum(COMPARE_OPS), value: z.number().int() }),
  z.object({ kind: z.literal('time'), range: TIME_RANGE }),
  z.object({ kind: z.literal('weekday'), days: z.array(z.number().int().min(0).max(6)) }),
  z.object({ kind: z.literal('chance'), percent: z.number().min(0).max(100) }),
  // memory (H1): op ge = at least (default); no window = ever, days 0 = today, days n = the last n days
  z.object({
    kind: z.literal('happened'),
    ...MEMORY_KEY,
    op: z.enum(MEMORY_OPS).optional(),
    count: z.number().int().positive().optional(),
    window: MEMORY_WINDOW.optional(),
  }),
  // somebody comes along with the player (H5.2); who: a character, "this" or nothing = whoever is asked
  z.object({ kind: z.literal('with_player'), who: z.string().optional() }),
  // the player is in a spot or area now (H5.3); place: "map012.a1". "Visited" (happened) stays true for ever
  z.object({ kind: z.literal('inside'), place: z.string() }),
  // where somebody is now (H3.3), as their list of places says; who as above. place: "map012.a1"; map: for 'map'; way: walking from one place to the next
  z.object({ kind: z.literal('whereabouts'), who: z.string().optional(), at: z.enum(WHEREABOUTS), place: z.string().optional(), map: z.number().int().nonnegative().optional() }),
  z.object({ kind: z.literal('period'), periods: z.array(z.enum(PERIODS)) }),
  z.object({ kind: z.literal('weather'), weathers: z.array(z.enum(WEATHERS)) }),
  z.object({ kind: z.literal('map'), maps: z.array(z.number().int().nonnegative()) }),
  z.object({ kind: z.literal('script'), code: z.string() }),
]);
export type StudioConditionLeaf = z.infer<typeof CONDITION_LEAF_VALIDATOR>;
export type StudioConditionLeafKind = StudioConditionLeaf['kind'];
export type StudioMemoryQuestion = Extract<StudioConditionLeaf, { kind: 'happened' }>;

export type StudioCondition = StudioConditionLeaf | { all: StudioCondition[] } | { any: StudioCondition[] } | { not: StudioCondition };
export const CONDITION_VALIDATOR: z.ZodType<StudioCondition> = z.lazy(() =>
  z.union([
    z.object({ all: z.array(CONDITION_VALIDATOR) }).strict(),
    z.object({ any: z.array(CONDITION_VALIDATOR) }).strict(),
    z.object({ not: CONDITION_VALIDATOR }).strict(),
    CONDITION_LEAF_VALIDATOR,
  ]),
);
/** Stands for "not picked yet": ids of entries are small numbers that are never used again */
export const NO_ENTRY = 999_999_999;
/** The condition that is always true */
export const ALWAYS: StudioCondition = { all: [] };

/** chosen (P1.2): the Pokémon a When found last */
export const MOMENT_FOR = ['party', 'first', 'chosen'] as const;
/** … or the one with a name in the story (P1.3) */
export type StudioMomentFor = (typeof MOMENT_FOR)[number] | StudioNamedWho;
const TARGET = z.union([z.enum(MOMENT_FOR), NAMED_WHO_VALIDATOR]);

/** "Change a Pokémon" (P1.3). Runtime: World::PokemonChanges (830) */
export const POKEMON_CHANGES = ['heal', 'hurt', 'friendship', 'exp', 'learn', 'forget', 'get_item', 'give_item', 'nickname', 'name', 'away', 'back', 'leave'] as const;
export type StudioPokemonChange = (typeof POKEMON_CHANGES)[number];
/** What can happen to everybody in the party at once */
export const FOR_EVERYBODY: readonly StudioPokemonChange[] = ['heal', 'hurt', 'friendship'];
/** Only one with a name can be away, and come back */
export const ONLY_NAMED: readonly StudioPokemonChange[] = ['away', 'back'];

export const EFFECT_VALIDATOR = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('set_state'), uid: z.number().int().positive(), value: STATE_VALUE, owner: OWNER }),
  z.object({ kind: z.literal('add_state'), uid: z.number().int().positive(), amount: z.number().int(), owner: OWNER }),
  z.object({ kind: z.literal('toggle_state'), uid: z.number().int().positive(), owner: OWNER }),
  // announce (H2.2): the game's jingle and "obtained" message, and a gift that does not fit in the bag stays available
  z.object({ kind: z.literal('give_item'), item: z.string(), count: z.number().int().positive(), announce: z.boolean().optional() }),
  z.object({ kind: z.literal('take_item'), item: z.string(), count: z.number().int().positive() }),
  z.object({ kind: z.literal('money'), amount: z.number().int() }),
  // nickname, past (P1.1): what it is called, and moments (uids) it lived through before the player knew it
  z.object({ kind: z.literal('give_pokemon'), pokemon: z.string(), level: z.number().int().min(1).max(1000), shiny: z.boolean().optional(), nickname: z.string().optional(), past: z.array(z.number().int().positive()).optional(), /** uid of its name in the story (P1.3) */ name: z.number().int().positive().optional() }),
  // "it will remember this" (P1.1): a moment of Memory; who: everybody in the party, the first in it, or the chosen one
  z.object({ kind: z.literal('moment'), uid: z.number().int().positive(), who: TARGET.default('party') }),
  z.object({
    kind: z.literal('change_pokemon'),
    who: TARGET,
    do: z.enum(POKEMON_CHANGES),
    /** hurt: of its full health; fall: it may faint of it */
    percent: z.number().int().min(1).max(100).optional(),
    fall: z.boolean().optional(),
    /** friendship: more or less; exp: experience, or levels */
    amount: z.number().int().optional(),
    unit: z.literal('level').optional(),
    move: z.string().optional(),
    item: z.string().optional(),
    /** nickname: the author's; absent: the player types it */
    text: z.string().optional(),
    /** name: uid of the name in the story it gets */
    name: z.number().int().positive().optional(),
  }),
  z.object({
    kind: z.literal('quest'),
    quest: z.string(),
    action: z.enum(QUEST_EFFECT_ACTIONS),
    /** objective, reveal, count: the objective's key (or its position in older data) */
    key: z.string().optional(),
    index: z.number().int().nonnegative().optional(),
    /** stage: where to go; finish: the ending; count: how much to add */
    stage: z.string().optional(),
    ending: z.string().optional(),
    amount: z.number().int().optional(),
  }),
  // who: the listener (tell, learn), or who told the player (hear); whoever is talking when not said
  z.object({ kind: z.literal('fact'), uid: z.number().int().positive(), do: z.enum(FACT_CHANGES), who: z.string().optional() }),
  // the player's card (H4.4); region: 1 when not said, as in the badge question; take: lost again
  z.object({ kind: z.literal('badge'), badge: z.number().int().min(1).max(8), region: z.number().int().min(1).max(6).optional(), take: z.boolean().optional() }),
  // somebody walks with the player from now on, or stays behind (H5.2); who as above: whoever is talking
  z.object({ kind: z.literal('companion'), do: z.enum(['join', 'leave']), who: z.string().optional() }),
  // its button in the menu
  z.object({ kind: z.literal('pokedex') }),
  z.object({ kind: z.literal('heal_party') }),
  // the clock (H3.2): "18:00", a part of the day (nothing happens when it is that already), or the next morning; always forward
  z.object({ kind: z.literal('time'), to: z.string().regex(TIME_TARGET, 'Pick a time') }),
  z.object({ kind: z.literal('clock'), do: z.enum(['stop', 'go']) }),
  z.object({ kind: z.literal('emit'), signal: z.string().regex(/^custom\.[a-z0-9_.]+$/, 'Custom signals start with custom.'), subject: z.string().optional() }),
  z.object({ kind: z.literal('script'), code: z.string() }),
]);
export type StudioEffect = z.infer<typeof EFFECT_VALIDATOR>;
export type StudioEffectKind = StudioEffect['kind'];
export const EFFECT_LIST_VALIDATOR = z.array(EFFECT_VALIDATOR);

/** Signals the game sends by itself (events can start on them, conditions can ask whether they happened) */
export const KNOWN_SIGNALS = [
  'quest.started', 'quest.stage', 'quest.objective', 'quest.finished', 'quest.failed', 'quest.rewarded', 'character.talked', 'battle.won',
  'battle.lost', 'pokemon.caught', 'pokemon.seen', 'pokemon.defeated', 'egg.obtained', 'egg.hatched', 'item.obtained', 'item.lost', 'map.entered',
  'time.day', 'type.talked', 'item.given', 'choice.made', 'line.heard', 'place.entered', 'meter.band',
  'fact.learned', 'fact.confirmed', 'fact.false', 'fact.told',
] as const;

/** A new leaf of a kind with sensible defaults */
export const newConditionLeaf = (kind: StudioConditionLeafKind, firstUid = 1): StudioConditionLeaf => {
  switch (kind) {
    case 'situation':
      return { kind, uid: firstUid };
    case 'fact':
      return { kind, uid: firstUid, ask: 'known' };
    case 'state':
      return { kind, uid: firstUid, op: 'is', value: true };
    case 'quest':
      return { kind, quest: '', is: 'finished' };
    case 'objective':
      return { kind, quest: '', index: 0 };
    case 'item':
      return { kind, item: '', count: 1 };
    case 'pokemon':
      return { kind, who: 'one', asks: [{ ask: 'species', pokemon: '' }] };
    case 'badge':
      return { kind, badge: 1 };
    case 'money':
      return { kind, op: 'ge', value: 0 };
    case 'time':
      return { kind, range: '18:00-06:00' };
    case 'weekday':
      return { kind, days: [6, 0] };
    case 'chance':
      return { kind, percent: 50 };
    case 'happened':
      return { kind, signal: 'character.talked' };
    case 'with_player':
      return { kind };
    case 'inside':
      return { kind, place: '' };
    case 'whereabouts':
      return { kind, at: 'place', place: '' };
    case 'period':
      return { kind, periods: ['night'] };
    case 'weather':
      return { kind, weathers: ['rain'] };
    case 'map':
      return { kind, maps: [] };
    case 'script':
      return { kind, code: 'true' };
  }
};

/** A new effect of a kind with sensible defaults */
export const newEffect = (kind: StudioEffectKind, firstUid = 1): StudioEffect => {
  switch (kind) {
    case 'set_state':
      return { kind, uid: firstUid, value: true };
    case 'add_state':
      return { kind, uid: firstUid, amount: 1 };
    case 'toggle_state':
      return { kind, uid: firstUid };
    case 'fact':
      return { kind, uid: firstUid, do: 'hear' };
    case 'give_item':
      return { kind, item: '', count: 1, announce: true };
    case 'take_item':
      return { kind, item: '', count: 1 };
    case 'money':
      return { kind, amount: 100 };
    case 'give_pokemon':
      return { kind, pokemon: '', level: 5 };
    case 'moment':
      return { kind, uid: firstUid, who: 'party' };
    case 'change_pokemon':
      return { kind, who: 'chosen', do: 'heal' };
    case 'quest':
      return { kind, quest: '', action: 'start' };
    case 'badge':
      return { kind, badge: 1 };
    case 'companion':
      return { kind, do: 'join' };
    case 'pokedex':
    case 'heal_party':
      return { kind };
    case 'time':
      return { kind, to: 'night' };
    case 'clock':
      return { kind, do: 'stop' };
    case 'emit':
      return { kind, signal: 'custom.' };
    case 'script':
      return { kind, code: '' };
  }
};
