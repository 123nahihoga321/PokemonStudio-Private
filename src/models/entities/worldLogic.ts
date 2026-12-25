import { z } from 'zod';

// Shared condition and effect JSON (milestone 1). Every system uses these from milestone 2 on: event states, dialogue,
// quests, schedules, shops, encounters. Runtime: World::Conditions / World::Effects in the PSDK fork.

export const STATE_OPS = ['is', 'eq', 'ne', 'gt', 'ge', 'lt', 'le', 'in'] as const;
export type StudioStateOp = (typeof STATE_OPS)[number];
export const COMPARE_OPS = ['eq', 'ne', 'gt', 'ge', 'lt', 'le'] as const;
export const QUEST_CONDITION_STATES = ['not_started', 'available', 'active', 'finished', 'unrewarded', 'rewarded', 'failed'] as const;
export const QUEST_EFFECT_ACTIONS = ['start', 'objective', 'reveal', 'finish', 'fail', 'reward'] as const;

const STATE_VALUE = z.union([z.boolean(), z.number(), z.string()]);
const OWNER = z.union([z.literal('this'), z.string(), z.number(), z.array(z.number())]).optional();
const TIME_RANGE = z.string().regex(/^\d{1,2}:\d{2}-\d{1,2}:\d{2}$/, 'Use HH:MM-HH:MM');

export const CONDITION_LEAF_VALIDATOR = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('state'), uid: z.number().int().positive(), op: z.enum(STATE_OPS), value: z.union([STATE_VALUE, z.array(STATE_VALUE)]), owner: OWNER }),
  z.object({ kind: z.literal('quest'), quest: z.string(), is: z.enum(QUEST_CONDITION_STATES) }),
  z.object({ kind: z.literal('objective'), quest: z.string(), index: z.number().int().nonnegative() }),
  z.object({ kind: z.literal('item'), item: z.string(), count: z.number().int().nonnegative(), op: z.enum(COMPARE_OPS).optional() }),
  z.object({ kind: z.literal('pokemon'), pokemon: z.string(), form: z.number().int().nonnegative().optional() }),
  z.object({ kind: z.literal('badge'), badge: z.number().int().min(1).max(8), region: z.number().int().positive().optional() }),
  z.object({ kind: z.literal('money'), op: z.enum(COMPARE_OPS), value: z.number().int() }),
  z.object({ kind: z.literal('time'), range: TIME_RANGE }),
  z.object({ kind: z.literal('weekday'), days: z.array(z.number().int().min(0).max(6)) }),
  z.object({ kind: z.literal('chance'), percent: z.number().min(0).max(100) }),
  z.object({ kind: z.literal('happened'), signal: z.string().min(1), subject: z.string().optional(), count: z.number().int().positive().optional() }),
  z.object({ kind: z.literal('script'), code: z.string() }),
]);
export type StudioConditionLeaf = z.infer<typeof CONDITION_LEAF_VALIDATOR>;
export type StudioConditionLeafKind = StudioConditionLeaf['kind'];

export type StudioCondition = StudioConditionLeaf | { all: StudioCondition[] } | { any: StudioCondition[] } | { not: StudioCondition };
export const CONDITION_VALIDATOR: z.ZodType<StudioCondition> = z.lazy(() =>
  z.union([
    z.object({ all: z.array(CONDITION_VALIDATOR) }).strict(),
    z.object({ any: z.array(CONDITION_VALIDATOR) }).strict(),
    z.object({ not: CONDITION_VALIDATOR }).strict(),
    CONDITION_LEAF_VALIDATOR,
  ]),
);
/** The condition that is always true */
export const ALWAYS: StudioCondition = { all: [] };

export const EFFECT_VALIDATOR = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('set_state'), uid: z.number().int().positive(), value: STATE_VALUE, owner: OWNER }),
  z.object({ kind: z.literal('add_state'), uid: z.number().int().positive(), amount: z.number().int(), owner: OWNER }),
  z.object({ kind: z.literal('toggle_state'), uid: z.number().int().positive(), owner: OWNER }),
  z.object({ kind: z.literal('give_item'), item: z.string(), count: z.number().int().positive() }),
  z.object({ kind: z.literal('take_item'), item: z.string(), count: z.number().int().positive() }),
  z.object({ kind: z.literal('money'), amount: z.number().int() }),
  z.object({ kind: z.literal('give_pokemon'), pokemon: z.string(), level: z.number().int().min(1).max(1000), shiny: z.boolean().optional() }),
  z.object({ kind: z.literal('quest'), quest: z.string(), action: z.enum(QUEST_EFFECT_ACTIONS), index: z.number().int().nonnegative().optional() }),
  z.object({ kind: z.literal('heal_party') }),
  z.object({ kind: z.literal('emit'), signal: z.string().regex(/^custom\.[a-z0-9_.]+$/, 'Custom signals start with custom.'), subject: z.string().optional() }),
  z.object({ kind: z.literal('script'), code: z.string() }),
]);
export type StudioEffect = z.infer<typeof EFFECT_VALIDATOR>;
export type StudioEffectKind = StudioEffect['kind'];
export const EFFECT_LIST_VALIDATOR = z.array(EFFECT_VALIDATOR);

/** Signal types a "happened" condition can name (M1 emitters plus custom ones) */
export const KNOWN_SIGNALS = ['quest.started', 'quest.finished', 'quest.failed', 'map.entered', 'item.obtained'] as const;

/** A new leaf of a kind with sensible defaults */
export const newConditionLeaf = (kind: StudioConditionLeafKind, firstUid = 1): StudioConditionLeaf => {
  switch (kind) {
    case 'state':
      return { kind, uid: firstUid, op: 'is', value: true };
    case 'quest':
      return { kind, quest: '', is: 'finished' };
    case 'objective':
      return { kind, quest: '', index: 0 };
    case 'item':
      return { kind, item: '', count: 1 };
    case 'pokemon':
      return { kind, pokemon: '' };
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
      return { kind, signal: 'quest.finished' };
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
    case 'give_item':
    case 'take_item':
      return { kind, item: '', count: 1 };
    case 'money':
      return { kind, amount: 100 };
    case 'give_pokemon':
      return { kind, pokemon: '', level: 5 };
    case 'quest':
      return { kind, quest: '', action: 'start' };
    case 'heal_party':
      return { kind };
    case 'emit':
      return { kind, signal: 'custom.' };
    case 'script':
      return { kind, code: '' };
  }
};
