import { z } from 'zod';
import { POSITIVE_INT, POSITIVE_OR_ZERO_INT } from './common';
import { DB_SYMBOL_VALIDATOR } from './dbSymbol';
import { ENCOUNTER_VALIDATOR } from './groupEncounter';
import { CONDITION_VALIDATOR, EFFECT_LIST_VALIDATOR, EFFECT_VALIDATOR } from './worldLogic';

export const CREATURE_QUEST_CONDITION_VALIDATOR = z.discriminatedUnion('type', [
  z.object({ type: z.literal('pokemon'), value: DB_SYMBOL_VALIDATOR }),
  z.object({ type: z.literal('type'), value: DB_SYMBOL_VALIDATOR }),
  z.object({ type: z.literal('nature'), value: DB_SYMBOL_VALIDATOR }),
  z.object({ type: z.literal('minLevel'), value: POSITIVE_INT }),
  z.object({ type: z.literal('maxLevel'), value: POSITIVE_INT }),
  z.object({ type: z.literal('level'), value: POSITIVE_INT }),
]);
export type StudioCreatureQuestCondition = z.infer<typeof CREATURE_QUEST_CONDITION_VALIDATOR>;
export const CREATURE_QUEST_CONDITIONS = ['pokemon', 'type', 'nature', 'minLevel', 'maxLevel', 'level'] as const;
export type StudioCreatureQuestConditionType = (typeof CREATURE_QUEST_CONDITIONS)[number];

// ---- Quests 2.0 (Verdia milestone 4) --------------------------------------------------------------------------------
// Everything Studio adds to a quest lives in its "verdia" part and in the "verdia" part of its objectives, so PSDK's own
// fields stay as they were and a quest without it plays as before. Texts are in the quest's own dialog file.
// Runtime: World::Quests in the PSDK fork (4_Systems_808_World_Quests.rb). Spec: docs/claude/milestones/M4_QUESTS.md.

export const QUEST_START_CSV_FILE_ID = 800000;
export const QUEST_KEY_REGEX = /^[a-z][a-z0-9_]*$/;
const KEY = z.string().regex(QUEST_KEY_REGEX, 'Use lowercase letters, digits and _');
const TEXT_ID = POSITIVE_OR_ZERO_INT.nullable().default(null);

/** How a story objective completes by itself */
export const QUEST_TRACK_VALIDATOR = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('talk_to'), character: z.string() }),
  /** past: a win from before the stage counts too (trainers rarely fight twice) */
  z.object({ kind: z.literal('defeat_trainer'), trainer: z.string(), past: z.boolean().default(true) }),
  z.object({ kind: z.literal('reach_map'), map: POSITIVE_OR_ZERO_INT }),
  z.object({ kind: z.literal('have_item'), item: z.string(), count: POSITIVE_INT.default(1) }),
  z.object({ kind: z.literal('condition'), condition: CONDITION_VALIDATOR }),
  z.object({ kind: z.literal('signal'), signal: z.string(), subject: z.string().default(''), count: POSITIVE_INT.default(1) }),
  z.object({ kind: z.literal('count'), count: POSITIVE_INT.default(1) }),
  z.object({ kind: z.literal('manual') }),
]);
export type StudioQuestTrack = z.infer<typeof QUEST_TRACK_VALIDATOR>;
export type StudioQuestTrackKind = StudioQuestTrack['kind'];

export const QUEST_OBJECTIVE_DESIGN_VALIDATOR = z.object({
  /** never changes and is never reused: events, conditions and saves name the objective by it */
  key: KEY,
  stage: z.string().default(''),
  /** journal line in the quest's dialog file; null = a line made from what it tracks */
  text: TEXT_ID,
  optional: z.boolean().default(false),
  /** objectives of a stage with the same group are alternatives: one is enough */
  group: z.string().nullable().default(null),
  /** story objectives only (objective_verdia) */
  track: QUEST_TRACK_VALIDATOR.optional(),
  /** run once when it completes */
  effects: EFFECT_LIST_VALIDATOR.default([]),
});
export type StudioQuestObjectiveDesign = z.infer<typeof QUEST_OBJECTIVE_DESIGN_VALIDATOR>;

/** An effect given at the end of a quest. Hidden from the journal unless `show` */
export const QUEST_REWARD_VALIDATOR = z.object({ effect: EFFECT_VALIDATOR, show: z.boolean().default(false), label: TEXT_ID });
export type StudioQuestReward = z.infer<typeof QUEST_REWARD_VALIDATOR>;

const TIME_LIMIT = z.object({ days: POSITIVE_INT }).nullable().default(null);
const GRAPH = z.object({ x: z.number(), y: z.number() }).optional();

/** Where a rule leads: a stage, an ending, or failing the quest */
export const QUEST_TARGET_VALIDATOR = z.object({ to: z.string().optional(), end: z.string().optional(), fail: z.literal(true).optional() });
export type StudioQuestTarget = z.infer<typeof QUEST_TARGET_VALIDATOR>;
export const QUEST_RULE_VALIDATOR = QUEST_TARGET_VALIDATOR.extend({ when: CONDITION_VALIDATOR.nullable().default(null) });
export type StudioQuestRule = z.infer<typeof QUEST_RULE_VALIDATOR>;

export const QUEST_STAGE_VALIDATOR = z.object({
  key: KEY,
  name: TEXT_ID,
  journal: TEXT_ID,
  /** run on entering the stage */
  effects: EFFECT_LIST_VALIDATOR.default([]),
  failWhen: CONDITION_VALIDATOR.nullable().default(null),
  timeLimit: TIME_LIMIT,
  /** where the stage goes when it fails; null = the quest fails */
  failTo: QUEST_TARGET_VALIDATOR.nullable().default(null),
  /** tried from the top once the stage's objectives are done; when null = otherwise */
  next: z.array(QUEST_RULE_VALIDATOR).default([]),
  graph: GRAPH,
});
export type StudioQuestStage = z.infer<typeof QUEST_STAGE_VALIDATOR>;

export const QUEST_ENDING_VALIDATOR = z.object({ key: KEY, journal: TEXT_ID, rewards: z.array(QUEST_REWARD_VALIDATOR).default([]), graph: GRAPH });
export type StudioQuestEnding = z.infer<typeof QUEST_ENDING_VALIDATOR>;

export const QUEST_DESIGN_CATEGORIES = ['main', 'side', 'character', 'faction'] as const;
export type StudioQuestDesignCategory = (typeof QUEST_DESIGN_CATEGORIES)[number];

export const QUEST_DESIGN_VALIDATOR = z.object({
  category: z.enum(QUEST_DESIGN_CATEGORIES).default('side'),
  giver: z.string().default(''),
  turnIn: z.string().default(''),
  textFile: POSITIVE_OR_ZERO_INT,
  /** next free text id of the dialog file (never reused) */
  nextTextId: POSITIVE_OR_ZERO_INT.default(0),
  start: z.enum(['by_event', 'when_available']).default('by_event'),
  availableWhen: CONDITION_VALIDATOR.nullable().default(null),
  rewards: z.enum(['on_finish', 'by_event']).default('by_event'),
  /** max: how many times it can be finished, 0 = no limit */
  repeatable: z.object({ max: POSITIVE_OR_ZERO_INT }).nullable().default(null),
  failWhen: CONDITION_VALIDATOR.nullable().default(null),
  timeLimit: TIME_LIMIT,
  outcomes: z
    .object({ start: EFFECT_LIST_VALIDATOR.default([]), finish: z.array(QUEST_REWARD_VALIDATOR).default([]), fail: EFFECT_LIST_VALIDATOR.default([]) })
    .default({}),
  /** empty = one stage holding every objective */
  stages: z.array(QUEST_STAGE_VALIDATOR).default([]),
  endings: z.array(QUEST_ENDING_VALIDATOR).default([]),
  /** keys of deleted stages, objectives and endings: a new one never takes an old name, because saves remember it */
  retiredKeys: z.array(z.string()).default([]),
});
export type StudioQuestDesign = z.infer<typeof QUEST_DESIGN_VALIDATOR>;

export const QUEST_OBJECTIVE_VALIDATOR = z.object({
  objectiveMethodName: z.union([
    z.literal('objective_speak_to'),
    z.literal('objective_beat_npc'),
    z.literal('objective_obtain_item'),
    z.literal('objective_see_pokemon'),
    z.literal('objective_beat_pokemon'),
    z.literal('objective_catch_pokemon'),
    z.literal('objective_obtain_egg'),
    z.literal('objective_hatch_egg'),
    z.literal('objective_custom'),
    z.literal('objective_verdia'),
  ]),
  objectiveMethodArgs: z.array(z.union([z.string(), z.number(), z.array(CREATURE_QUEST_CONDITION_VALIDATOR), z.undefined(), z.null()])),
  textFormatMethodName: z.string(),
  hiddenByDefault: z.boolean(),
  verdia: QUEST_OBJECTIVE_DESIGN_VALIDATOR.optional(),
});
export type StudioQuestObjective = z.infer<typeof QUEST_OBJECTIVE_VALIDATOR>;

export const QUEST_EARNING_VALIDATOR = z.object({
  earningMethodName: z.union([z.literal('earning_money'), z.literal('earning_item'), z.literal('earning_pokemon'), z.literal('earning_egg')]),
  earningArgs: z.array(z.union([z.string(), z.number(), ENCOUNTER_VALIDATOR])),
  textFormatMethodName: z.string(),
});
export type StudioQuestEarning = z.infer<typeof QUEST_EARNING_VALIDATOR>;

export const QUEST_VALIDATOR = z.object({
  klass: z.literal('Quest'),
  id: POSITIVE_OR_ZERO_INT,
  dbSymbol: DB_SYMBOL_VALIDATOR,
  isPrimary: z.boolean(),
  resolution: z.union([z.literal('default'), z.literal('progressive')]),
  objectives: z.array(QUEST_OBJECTIVE_VALIDATOR),
  earnings: z.array(QUEST_EARNING_VALIDATOR),
  requires: z.array(DB_SYMBOL_VALIDATOR).optional(),
  graph: z.object({ x: z.number(), y: z.number() }).optional(),
  verdia: QUEST_DESIGN_VALIDATOR.optional(),
});
export type StudioQuest = z.infer<typeof QUEST_VALIDATOR>;

export const QUEST_DESCRIPTION_TEXT_ID = 100046;
export const QUEST_NAME_TEXT_ID = 100045;
export const QUEST_CUSTOM_OBJECTIVE_TEXT_ID = 100070;

export const QUEST_CATEGORIES = ['primary', 'secondary'] as const;
export type StudioQuestCategory = (typeof QUEST_CATEGORIES)[number];

export const QUEST_RESOLUTIONS = ['default', 'progressive'] as const;
export type StudioQuestResolution = (typeof QUEST_RESOLUTIONS)[number];

export const QUEST_OBJECTIVES = [
  'objective_speak_to',
  'objective_beat_npc',
  'objective_obtain_item',
  'objective_see_pokemon',
  'objective_beat_pokemon',
  'objective_catch_pokemon',
  'objective_obtain_egg',
  'objective_hatch_egg',
  'objective_custom',
] as const;
/** PSDK's own types (offered by the classic goal editor), plus story objectives, which the Stages tab edits */
export type StudioQuestObjectiveType = StudioQuestObjective['objectiveMethodName'];
export type StudioQuestObjectiveCategoryType = 'interaction' | 'battle' | 'discovery' | 'exploration';
export type StudioQuestCategoryClickable = 'pokemon' | 'item' | 'type';

export const QUEST_EARNINGS = ['earning_money', 'earning_item', 'earning_pokemon', 'earning_egg'] as const;
export type StudioQuestEarningType = (typeof QUEST_EARNINGS)[number];
export type StudioQuestEarningCategoryType = 'money' | 'item' | 'pokemon' | 'egg';

export const updateIndexSpeakToBeatNpc = (objectives: StudioQuestObjective[]) => {
  const index = { speakTo: 0, beatNpc: 0, custom: 0 };
  objectives.forEach((objective) => {
    switch (objective.objectiveMethodName) {
      case 'objective_speak_to':
        objective.objectiveMethodArgs[0] = index.speakTo++;
        break;
      case 'objective_beat_npc':
        objective.objectiveMethodArgs[0] = index.beatNpc++;
        break;
      case 'objective_custom':
        objective.objectiveMethodArgs[0] = index.custom++;
        break;
    }
  });
};
