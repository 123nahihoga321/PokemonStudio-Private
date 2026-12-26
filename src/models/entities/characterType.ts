import { z } from 'zod';
import { CHARACTER_FIRST_FREE_TEXT_ID, CHARACTER_VOICE_VALIDATOR, type StudioCharacter } from './character';
import { POSITIVE_OR_ZERO_INT } from './common';
import { DB_SYMBOL_VALIDATOR } from './dbSymbol';
import { LINE_VALIDATOR } from './line';

// Background types (Habitat H1): "Sailor", "Kid", "Old villager" share a look, a voice and lines.
// Data/Studio/characterTypes/<dbSymbol>.json; dialog files from 720000 up: text 0 name (may be blank: no name box),
// 1 description, then lines. Runtime: Studio::CharacterType in the PSDK fork (4_Systems_809_World_Lines.rb).

export const CHARACTER_TYPE_START_CSV_FILE_ID = 720000;

export const CHARACTER_TYPE_VALIDATOR = z.object({
  klass: z.literal('CharacterType'),
  id: POSITIVE_OR_ZERO_INT,
  dbSymbol: DB_SYMBOL_VALIDATOR,
  csvFileId: POSITIVE_OR_ZERO_INT,
  tags: z.array(z.string()).default([]),
  /** sprites in graphics/characters; each placed person keeps one of them */
  sprites: z.array(z.string()).default([]),
  nameColor: z.number().int().min(0).max(31).default(0),
  voice: CHARACTER_VOICE_VALIDATOR.default({}),
  barkDistance: z.number().int().min(1).max(15).default(3),
  notes: z.string().default(''),
  lines: z.array(LINE_VALIDATOR).default([]),
  nextLineKey: z.number().int().positive().default(1),
  nextTextId: z.number().int().min(CHARACTER_FIRST_FREE_TEXT_ID).default(CHARACTER_FIRST_FREE_TEXT_ID),
});
export type StudioCharacterType = z.infer<typeof CHARACTER_TYPE_VALIDATOR>;

/** Anyone who has lines */
export type StudioSpeaker = StudioCharacter | StudioCharacterType;
export type SpeakerCollection = 'characters' | 'characterTypes';

/** Name of a speaker in memory and in the editors: "tomas", or "@sailor" for a background type (same as the game) */
export const speakerKey = (speaker: Pick<StudioSpeaker, 'klass' | 'dbSymbol'>) => (speaker.klass === 'CharacterType' ? `@${speaker.dbSymbol}` : `${speaker.dbSymbol}`);
export const speakerCollection = (key: string): SpeakerCollection => (key.startsWith('@') ? 'characterTypes' : 'characters');
export const speakerSymbol = (key: string) => key.replace(/^@/, '');
