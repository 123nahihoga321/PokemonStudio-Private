import { z } from 'zod';
import { POSITIVE_OR_ZERO_INT } from './common';
import { CONVERSATION_BLOCK_VALIDATOR } from './conversation';
import { EMOTION_VALIDATOR } from './emotion';
import { CONDITION_VALIDATOR, EFFECT_LIST_VALIDATOR } from './worldLogic';

// Lines (Habitat H1): what a character or a background type can say, with When (a condition) and Then (effects, then a
// scene). Stored in the speaker's file; the words are in the speaker's dialog file. Runtime: World::LinesCompiler and
// World::Lines in the PSDK fork (4_Systems_809_World_Lines.rb), mirrored for the Why? panel by utils/lines/chooseLine.ts.

/** talk: when the player talks to them; greeting: said first, once per visit of the map; bark: small bubble when walking by */
export const LINE_KINDS = ['talk', 'greeting', 'bark'] as const;
export type StudioLineKind = (typeof LINE_KINDS)[number];
export const LINE_REPEATS = ['always', 'once', 'daily'] as const;
export type StudioLineRepeat = (typeof LINE_REPEATS)[number];
/** Highest first */
export const LINE_IMPORTANCES = ['important', 'normal', 'filler'] as const;
export type StudioLineImportance = (typeof LINE_IMPORTANCES)[number];

/** A quest stage or ending the line belongs to: it is only said while the quest is there, or after that ending */
export const LINE_OWNER_VALIDATOR = z.union([
  z.object({ quest: z.string(), stage: z.string() }).strict(),
  z.object({ quest: z.string(), ending: z.string() }).strict(),
]);
export type StudioLineOwner = z.infer<typeof LINE_OWNER_VALIDATOR>;

/** Played after the text and the effects: a conversation by name, or blocks written in the line (texts in the speaker's file) */
export const LINE_SCENE_VALIDATOR = z.union([
  z.object({ conversation: z.string() }).strict(),
  z.object({ blocks: z.array(CONVERSATION_BLOCK_VALIDATOR), nextBlockId: z.number().int().positive().default(1) }).strict(),
]);
export type StudioLineScene = z.infer<typeof LINE_SCENE_VALIDATOR>;

export const LINE_VALIDATOR = z.object({
  key: z.number().int().positive(),
  kind: z.enum(LINE_KINDS),
  /** text id in the speaker's file; a blank line in the text starts the next message box */
  text: POSITIVE_OR_ZERO_INT.nullable().default(null),
  emotion: EMOTION_VALIDATOR.default(''),
  when: CONDITION_VALIDATOR.nullable().default(null),
  then: EFFECT_LIST_VALIDATOR.default([]),
  scene: LINE_SCENE_VALIDATOR.nullable().default(null),
  repeat: z.enum(LINE_REPEATS).default('always'),
  importance: z.enum(LINE_IMPORTANCES).default('normal'),
  owner: LINE_OWNER_VALIDATOR.nullable().default(null),
  /** barks only: how often it is picked, and seconds before the next bark */
  weight: z.number().int().min(1).max(100).default(1),
  cooldown: z.number().min(1).max(3600).default(10),
});
export type StudioLine = z.infer<typeof LINE_VALIDATOR>;
