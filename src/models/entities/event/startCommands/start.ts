import { POSITIVE_INT } from '@modelEntities/common';
import { z } from 'zod';
import { COMMAND_CONNECTION_ID_VALIDATOR, EVENT_COMMAND_CONNECTION_VALIDATOR, EVENT_COMMAND_STUDIO_DATA_VALIDATOR } from '../globalCommand';

export const START_TRIGGERS = ['key_press', 'contact', 'overlap', 'cinematic', 'parallel', 'called', 'signal', 'before_transition'] as const;
/** Triggers the game runs (before_transition comes later) */
export const RUNTIME_TRIGGERS: readonly StudioEventTrigger[] = ['key_press', 'contact', 'overlap', 'cinematic', 'parallel', 'called', 'signal'];
/** Triggers a state can have only one of (they become the PSDK page trigger) */
export const INTERACTION_TRIGGERS: readonly StudioEventTrigger[] = ['key_press', 'contact', 'overlap', 'cinematic'];

export const TRIGGER_VALIDATOR = z.union([
  z.literal('key_press'),
  z.literal('contact'),
  z.literal('overlap'),
  z.literal('before_transition'),
  z.literal('called'),
  z.literal('parallel'),
  z.literal('cinematic'),
  z.literal('signal'),
]);
export type StudioEventTrigger = z.infer<typeof TRIGGER_VALIDATOR>;

export const EVENT_COMMAND_START_VALIDATOR = z.object({
  type: z.literal('start'),
  trigger: TRIGGER_VALIDATOR,
  priority: POSITIVE_INT,
  /** id of the state this start belongs to, or "any" (Verdia milestone 2) */
  state: z.string().default('any'),
  /** trigger "signal": signal type (quest.finished, item.obtained, custom.x…) and optional subject */
  signal: z.string().default(''),
  subject: z.string().default(''),
  /** quest signals: only this stage (quest.stage), objective (quest.objective) or ending (quest.finished); milestone 4 */
  detail: z.string().default(''),
  connections: z.record(COMMAND_CONNECTION_ID_VALIDATOR, EVENT_COMMAND_CONNECTION_VALIDATOR),
  studioData: EVENT_COMMAND_STUDIO_DATA_VALIDATOR,
});

export type StudioEventCommandStart = z.infer<typeof EVENT_COMMAND_START_VALIDATOR>;
