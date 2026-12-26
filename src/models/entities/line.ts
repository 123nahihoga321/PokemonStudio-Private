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
export const LINE_REPEATS = ['always', 'visit', 'daily', 'once'] as const;
export type StudioLineRepeat = (typeof LINE_REPEATS)[number];
/**
 * How a line competes (H1.1). must: before anything else whenever it fits; news: first, once, then small talk; small: takes
 * turns with the other small talk; fallback: only when nothing else fits.
 */
export const LINE_ROLES = ['must', 'news', 'small', 'fallback'] as const;
export type StudioLineRole = (typeof LINE_ROLES)[number];

/** Lines saved before H1.1 had an importance: same conversion as the game (role_and_repeat in 4_Systems_809_World_Lines.rb) */
const withRole = (value: unknown) => {
  if (!value || typeof value !== 'object' || 'role' in value) return value;
  const { importance, ...line } = value as Record<string, unknown>;
  const owned = !!(line.owner as { quest?: string } | null)?.quest;
  const repeat = (line.repeat as string | undefined) ?? 'always';
  switch (importance ?? (owned ? 'important' : 'normal')) {
    case 'important':
      return owned ? { ...line, role: 'must', repeat: repeat === 'always' ? 'visit' : repeat } : { ...line, role: 'news' };
    case 'filler':
      return { ...line, role: 'fallback' };
    default:
      return { ...line, role: 'small' };
  }
};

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

export const LINE_VALIDATOR = z.preprocess(withRole, z.object({
  key: z.number().int().positive(),
  kind: z.enum(LINE_KINDS),
  /** text id in the speaker's file; a blank line in the text starts the next message box */
  text: POSITIVE_OR_ZERO_INT.nullable().default(null),
  emotion: EMOTION_VALIDATOR.default(''),
  when: CONDITION_VALIDATOR.nullable().default(null),
  then: EFFECT_LIST_VALIDATOR.default([]),
  scene: LINE_SCENE_VALIDATOR.nullable().default(null),
  repeat: z.enum(LINE_REPEATS).default('always'),
  role: z.enum(LINE_ROLES).default('small'),
  owner: LINE_OWNER_VALIDATOR.nullable().default(null),
  /** barks only: how often it is picked, and seconds before the next bark */
  weight: z.number().int().min(1).max(100).default(1),
  cooldown: z.number().min(1).max(3600).default(10),
}));
export type StudioLine = z.infer<typeof LINE_VALIDATOR>;
