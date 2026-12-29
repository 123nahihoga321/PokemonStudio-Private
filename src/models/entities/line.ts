import { z } from 'zod';
import { POSITIVE_OR_ZERO_INT } from './common';
import { CONVERSATION_BLOCK_VALIDATOR, EXTRA_VALIDATOR } from './conversation';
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
 * How a line competes (H4.4). first: before anything else whenever it fits; turns: one never heard comes first (the one with the most
 * precise When before others), then all take turns; last: only when nothing else fits.
 */
export const LINE_PRIORITIES = ['first', 'turns', 'last'] as const;
export type StudioLinePriority = (typeof LINE_PRIORITIES)[number];
const ROLE_PRIORITIES: Record<string, StudioLinePriority> = { must: 'first', news: 'turns', small: 'turns', fallback: 'last' };

/** Another way to say the same line: they are said in order, one each time, then from the first again */
export const LINE_WORDING_VALIDATOR = z.object({ text: POSITIVE_OR_ZERO_INT, emotion: EMOTION_VALIDATOR.default('') });
export type StudioLineWording = z.infer<typeof LINE_WORDING_VALIDATOR>;

/** Lines saved before H1.1 had an importance: same conversion as the game (priority_and_repeat in 4_Systems_809_World_Lines.rb) */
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

/** Lines saved before H4.4 had a role. News without a When came before other unheard lines; now it is one of them, so its author is told */
const withPriority = (value: unknown) => {
  if (!value || typeof value !== 'object' || 'priority' in value) return value;
  const { role, ...line } = withRole(value) as Record<string, unknown>;
  return { ...line, priority: ROLE_PRIORITIES[role as string] ?? 'turns', ...(role === 'news' && !line.when && { wasNews: true }) };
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
  z.object({ blocks: z.array(CONVERSATION_BLOCK_VALIDATOR), cast: z.array(EXTRA_VALIDATOR).optional(), skip: z.literal(false).optional(), nextBlockId: z.number().int().positive().default(1) }).strict(),
]);
export type StudioLineScene = z.infer<typeof LINE_SCENE_VALIDATOR>;

export const LINE_VALIDATOR = z.preprocess(withPriority, z.object({
  key: z.number().int().positive(),
  kind: z.enum(LINE_KINDS),
  /** text id in the speaker's file; a blank line in the text starts the next message box */
  text: POSITIVE_OR_ZERO_INT.nullable().default(null),
  emotion: EMOTION_VALIDATOR.default(''),
  /** further wordings; text and emotion above are the first one */
  wordings: z.array(LINE_WORDING_VALIDATOR).default([]),
  when: CONDITION_VALIDATOR.nullable().default(null),
  then: EFFECT_LIST_VALIDATOR.default([]),
  scene: LINE_SCENE_VALIDATOR.nullable().default(null),
  repeat: z.enum(LINE_REPEATS).default('always'),
  priority: z.enum(LINE_PRIORITIES).default('turns'),
  /** converted from "News" without a When (H4.4): shown until its priority or When is changed */
  wasNews: z.literal(true).optional(),
  owner: LINE_OWNER_VALIDATOR.nullable().default(null),
  /** barks only: how often it is picked, and seconds before the next bark */
  weight: z.number().int().min(1).max(100).default(1),
  cooldown: z.number().min(1).max(3600).default(10),
}));
export type StudioLine = z.infer<typeof LINE_VALIDATOR>;

/** Every wording of a line, the first one too; none when it only plays a scene */
export const lineWordings = (line: Pick<StudioLine, 'text' | 'emotion' | 'wordings'>): StudioLineWording[] => (line.text === null ? [] : [{ text: line.text, emotion: line.emotion }, ...line.wordings]);
/** The line with these wordings (at least one) */
export const withWordings = ([first, ...wordings]: StudioLineWording[]): Pick<StudioLine, 'text' | 'emotion' | 'wordings'> => ({ text: first.text, emotion: first.emotion, wordings });
