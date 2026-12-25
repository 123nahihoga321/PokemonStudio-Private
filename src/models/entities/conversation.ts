import { z } from 'zod';
import { POSITIVE_OR_ZERO_INT } from './common';
import { DB_SYMBOL_VALIDATOR } from './dbSymbol';
import { CONDITION_VALIDATOR, EFFECT_LIST_VALIDATOR, type StudioCondition, type StudioEffect } from './worldLogic';
import { EMOTION_VALIDATOR } from './character';

// Conversations (Verdia milestone 3): Data/Studio/conversations/<dbSymbol>.json. The JSON holds the structure and text
// ids; every line lives in the conversation's dialog file (csvFileId, from 600000 up), so it is translatable.
// Runtime: World::DialogueCompiler + Interpreter#world_conversation in the PSDK fork (4_Systems_807_World_Dialogue.rb).

export const CONVERSATION_START_CSV_FILE_ID = 600000;
export const OUTCOME_VALIDATOR = z.string().regex(/^[a-z0-9_]*$/, 'Use lowercase letters, digits and _');
const LABEL_VALIDATOR = z.string().regex(/^[a-z0-9_]*$/, 'Use lowercase letters, digits and _');

export const SPEAKER_TYPES = ['character', 'player', 'name', 'narrator'] as const;
export const CONVERSATION_SPEAKER_VALIDATOR = z.object({
  type: z.enum(SPEAKER_TYPES),
  /** character dbSymbol (type character) */
  character: z.string().optional(),
  /** text id of a free name (type name) */
  nameText: POSITIVE_OR_ZERO_INT.optional(),
});
export type StudioConversationSpeaker = z.infer<typeof CONVERSATION_SPEAKER_VALIDATOR>;

type BlockBase = { id: string; label?: string };
export type StudioLineBlock = BlockBase & {
  kind: 'line';
  speaker: StudioConversationSpeaker;
  emotion: string;
  text: number;
  /** '' = the portrait's own side */
  side: '' | 'left' | 'right';
  condition?: StudioCondition;
  effects: StudioEffect[];
};
export type StudioChoiceOption = { text: number; condition?: StudioCondition; effects: StudioEffect[]; blocks: StudioConversationBlock[] };
export type StudioChoiceBlock = BlockBase & {
  kind: 'choice';
  options: StudioChoiceOption[];
  /** option picked when the player cancels; none = cannot cancel */
  cancel?: number;
};
export type StudioBranchBlock = BlockBase & { kind: 'branch'; condition: StudioCondition; then: StudioConversationBlock[]; else: StudioConversationBlock[] };
export type StudioEffectsBlock = BlockBase & { kind: 'effects'; effects: StudioEffect[] };
export type StudioJumpBlock = BlockBase & { kind: 'jump'; target: string };
export type StudioEndBlock = BlockBase & { kind: 'end'; outcome: string };
export type StudioConversationBlock = StudioLineBlock | StudioChoiceBlock | StudioBranchBlock | StudioEffectsBlock | StudioJumpBlock | StudioEndBlock;
export type StudioConversationBlockKind = StudioConversationBlock['kind'];

const BASE = { id: z.string().min(1), label: LABEL_VALIDATOR.optional() };
export const CONVERSATION_BLOCK_VALIDATOR: z.ZodType<StudioConversationBlock, z.ZodTypeDef, unknown> = z.lazy(() =>
  z.discriminatedUnion('kind', [
    z.object({
      ...BASE,
      kind: z.literal('line'),
      speaker: CONVERSATION_SPEAKER_VALIDATOR,
      emotion: EMOTION_VALIDATOR.default(''),
      text: POSITIVE_OR_ZERO_INT,
      side: z.enum(['', 'left', 'right']).default(''),
      condition: CONDITION_VALIDATOR.optional(),
      effects: EFFECT_LIST_VALIDATOR.default([]),
    }),
    z.object({
      ...BASE,
      kind: z.literal('choice'),
      options: z.array(
        z.object({
          text: POSITIVE_OR_ZERO_INT,
          condition: CONDITION_VALIDATOR.optional(),
          effects: EFFECT_LIST_VALIDATOR.default([]),
          blocks: z.array(CONVERSATION_BLOCK_VALIDATOR).default([]),
        }),
      ),
      cancel: POSITIVE_OR_ZERO_INT.optional(),
    }),
    z.object({
      ...BASE,
      kind: z.literal('branch'),
      condition: CONDITION_VALIDATOR,
      then: z.array(CONVERSATION_BLOCK_VALIDATOR).default([]),
      else: z.array(CONVERSATION_BLOCK_VALIDATOR).default([]),
    }),
    z.object({ ...BASE, kind: z.literal('effects'), effects: EFFECT_LIST_VALIDATOR.default([]) }),
    z.object({ ...BASE, kind: z.literal('jump'), target: LABEL_VALIDATOR }),
    z.object({ ...BASE, kind: z.literal('end'), outcome: OUTCOME_VALIDATOR.default('') }),
  ]),
);

export const CONVERSATION_VALIDATOR = z.object({
  klass: z.literal('Conversation'),
  id: POSITIVE_OR_ZERO_INT,
  dbSymbol: DB_SYMBOL_VALIDATOR,
  csvFileId: POSITIVE_OR_ZERO_INT,
  /** folder/sub_folder in the list */
  path: z.string().default(''),
  tags: z.array(z.string()).default([]),
  /** main character: "this character" inside it when the calling event is nobody */
  character: z.string().default(''),
  notes: z.string().default(''),
  blocks: z.array(CONVERSATION_BLOCK_VALIDATOR).default([]),
  /** next free text id in the dialog file (never reused) */
  nextTextId: POSITIVE_OR_ZERO_INT.default(0),
  /** next free block id number */
  nextBlockId: z.number().int().positive().default(1),
});
export type StudioConversation = z.infer<typeof CONVERSATION_VALIDATOR>;

/** Every block, depth first, with the list it sits in (for problems, search and text ids) */
export const walkConversationBlocks = (blocks: StudioConversationBlock[], visit: (block: StudioConversationBlock, depth: number) => void, depth = 0) => {
  blocks.forEach((block) => {
    visit(block, depth);
    if (block.kind === 'choice') block.options.forEach((option) => walkConversationBlocks(option.blocks, visit, depth + 1));
    if (block.kind === 'branch') {
      walkConversationBlocks(block.then, visit, depth + 1);
      walkConversationBlocks(block.else, visit, depth + 1);
    }
  });
};

/** Outcome words of the conversation's "end" blocks, in order of appearance (the event node's outputs) */
export const conversationOutcomes = (conversation: StudioConversation | undefined): string[] => {
  if (!conversation) return [];
  const outcomes: string[] = [];
  walkConversationBlocks(conversation.blocks, (block) => {
    if (block.kind === 'end' && block.outcome && !outcomes.includes(block.outcome)) outcomes.push(block.outcome);
  });
  return outcomes;
};
