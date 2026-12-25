import { z } from 'zod';
import { POSITIVE_OR_ZERO_INT } from './common';
import { DB_SYMBOL_VALIDATOR } from './dbSymbol';
import { CONDITION_VALIDATOR } from './worldLogic';

// Characters database (Verdia milestone 3): Data/Studio/characters/<dbSymbol>.json.
// Each character has its own dialog file (csvFileId, from 700000 up): text 0 name, 1 description, then barks.
// Runtime: Studio::Character in the PSDK fork (4_Systems_807_World_Dialogue.rb).

export const CHARACTER_START_CSV_FILE_ID = 700000;
export const CHARACTER_NAME_TEXT_ID = 0;
export const CHARACTER_DESCRIPTION_TEXT_ID = 1;
/** First text id handed to barks */
export const CHARACTER_FIRST_FREE_TEXT_ID = 2;
/** Suggested emotions; any lowercase word works */
export const SUGGESTED_EMOTIONS = ['neutral', 'happy', 'sad', 'angry', 'surprised', 'thinking', 'embarrassed', 'scared'] as const;

export const EMOTION_VALIDATOR = z.string().regex(/^[a-z0-9_]*$/, 'Use lowercase letters, digits and _');

export const CHARACTER_PORTRAIT_VALIDATOR = z.object({
  emotion: EMOTION_VALIDATOR,
  /** image in graphics/battlers */
  image: z.string(),
  side: z.enum(['left', 'right']).default('left'),
  mirror: z.boolean().default(false),
});
export type StudioCharacterPortrait = z.infer<typeof CHARACTER_PORTRAIT_VALIDATOR>;

export const CHARACTER_VOICE_VALIDATOR = z.object({
  /** sound effect in audio/se, played as letters appear; empty = no voice */
  sound: z.string().default(''),
  volume: z.number().int().min(0).max(100).default(70),
  pitch: z.number().int().min(50).max(150).default(100),
});
export type StudioCharacterVoice = z.infer<typeof CHARACTER_VOICE_VALIDATOR>;

export const CHARACTER_BARK_VALIDATOR = z.object({
  /** text id in the character's dialog file */
  text: POSITIVE_OR_ZERO_INT,
  condition: CONDITION_VALIDATOR.optional(),
  weight: z.number().int().min(1).max(100).default(1),
  /** seconds before this character barks again */
  cooldown: z.number().min(1).max(3600).default(10),
});
export type StudioCharacterBark = z.infer<typeof CHARACTER_BARK_VALIDATOR>;

export const CHARACTER_VALIDATOR = z.object({
  klass: z.literal('Character'),
  id: POSITIVE_OR_ZERO_INT,
  dbSymbol: DB_SYMBOL_VALIDATOR,
  csvFileId: POSITIVE_OR_ZERO_INT,
  tags: z.array(z.string()).default([]),
  /** character sprite in graphics/characters (events that are this character use it by default) */
  sprite: z.string().default(''),
  /** colour index of the name box (PSDK message colours) */
  nameColor: z.number().int().min(0).max(31).default(0),
  portraits: z.array(CHARACTER_PORTRAIT_VALIDATOR).default([]),
  voice: CHARACTER_VOICE_VALIDATOR.default({}),
  barks: z.array(CHARACTER_BARK_VALIDATOR).default([]),
  /** tiles from the player within which barks play */
  barkDistance: z.number().int().min(1).max(15).default(3),
  homeMap: POSITIVE_OR_ZERO_INT.default(0),
  notes: z.string().default(''),
  /** next free text id in the character's file (never reused) */
  nextTextId: z.number().int().min(CHARACTER_FIRST_FREE_TEXT_ID).default(CHARACTER_FIRST_FREE_TEXT_ID),
});
export type StudioCharacter = z.infer<typeof CHARACTER_VALIDATOR>;

/** Portrait used for an emotion: the emotion, else neutral, else none (same rule as the game) */
export const characterPortrait = (character: StudioCharacter | undefined, emotion: string) => {
  if (!character) return undefined;
  const wanted = emotion || 'neutral';
  return character.portraits.find((p) => p.emotion === wanted) ?? character.portraits.find((p) => p.emotion === 'neutral');
};
