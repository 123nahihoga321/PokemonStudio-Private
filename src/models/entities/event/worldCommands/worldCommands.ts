import { z } from 'zod';
import { LINE_KINDS } from '../../line';
import { CONDITION_VALIDATOR, EFFECT_LIST_VALIDATOR, type StudioCondition } from '@modelEntities/worldLogic';
import { COMMAND_CONNECTION_ID_VALIDATOR, EVENT_COMMAND_CONNECTION_VALIDATOR, EVENT_COMMAND_STUDIO_DATA_VALIDATOR } from '../globalCommand';

// Verdia nodes (milestone 2). Every field has a default, so files saved while these were untyped placeholders still load.
// Runtime: PSDK fork, scripts/4_Systems_806_World_Events.rb (World::EventCompiler#compile_command).

const BASE = {
  connections: z.record(COMMAND_CONNECTION_ID_VALIDATOR, EVENT_COMMAND_CONNECTION_VALIDATOR),
  studioData: EVENT_COMMAND_STUDIO_DATA_VALIDATOR,
};
const ALWAYS: StudioCondition = { all: [] };
/** "this", "player", an alias placed on the map, or an event id */
const TARGET = z.string().default('this');
const DIRECTION = z.union([z.literal(0), z.literal(2), z.literal(4), z.literal(6), z.literal(8)]).default(0);

export const EVENT_COMMAND_CONDITION_VALIDATOR = z.object({ type: z.literal('condition'), condition: CONDITION_VALIDATOR.default(ALWAYS), ...BASE });
export type StudioEventCommandCondition = z.infer<typeof EVENT_COMMAND_CONDITION_VALIDATOR>;

export const EVENT_COMMAND_EFFECTS_VALIDATOR = z.object({ type: z.literal('effects'), effects: EFFECT_LIST_VALIDATOR.default([]), ...BASE });
export type StudioEventCommandEffects = z.infer<typeof EVENT_COMMAND_EFFECTS_VALIDATOR>;

export const EVENT_COMMAND_ONCE_VALIDATOR = z.object({ type: z.literal('once'), ...BASE });
export type StudioEventCommandOnce = z.infer<typeof EVENT_COMMAND_ONCE_VALIDATOR>;

export const EVENT_COMMAND_MOVE_EVENT_VALIDATOR = z.object({
  type: z.literal('move_event'),
  target: TARGET,
  /** "down 3, left, wait 10, face_player" */
  route: z.string().default(''),
  repeat: z.boolean().default(false),
  wait: z.boolean().default(true),
  ...BASE,
});
export type StudioEventCommandMoveEvent = z.infer<typeof EVENT_COMMAND_MOVE_EVENT_VALIDATOR>;

export const EVENT_COMMAND_TELEPORT_PLAYER_VALIDATOR = z.object({
  type: z.literal('teleport_player'),
  mapId: z.number().int().nonnegative().default(0),
  x: z.number().int().nonnegative().default(0),
  y: z.number().int().nonnegative().default(0),
  /** a named spot ("map014.s3") decides the tile, also after it was moved (H2.2) */
  spot: z.string().default(''),
  direction: DIRECTION,
  fade: z.boolean().default(true),
  ...BASE,
});
export type StudioEventCommandTeleportPlayer = z.infer<typeof EVENT_COMMAND_TELEPORT_PLAYER_VALIDATOR>;

export const EVENT_COMMAND_TELEPORT_EVENT_VALIDATOR = z.object({
  type: z.literal('teleport_event'),
  target: TARGET,
  x: z.number().int().nonnegative().default(0),
  y: z.number().int().nonnegative().default(0),
  direction: DIRECTION,
  ...BASE,
});
export type StudioEventCommandTeleportEvent = z.infer<typeof EVENT_COMMAND_TELEPORT_EVENT_VALIDATOR>;

export const EVENT_COMMAND_CHANGE_SCREEN_TONE_VALIDATOR = z.object({
  type: z.literal('change_screen_tone'),
  red: z.number().int().min(-255).max(255).default(0),
  green: z.number().int().min(-255).max(255).default(0),
  blue: z.number().int().min(-255).max(255).default(0),
  gray: z.number().int().min(0).max(255).default(0),
  duration: z.number().min(0).max(99).default(1),
  wait: z.boolean().default(true),
  ...BASE,
});
export type StudioEventCommandChangeScreenTone = z.infer<typeof EVENT_COMMAND_CHANGE_SCREEN_TONE_VALIDATOR>;

export const EVENT_COMMAND_CALL_EVENT_VALIDATOR = z.object({ type: z.literal('call_event'), event: z.string().default(''), ...BASE });
export type StudioEventCommandCallEvent = z.infer<typeof EVENT_COMMAND_CALL_EVENT_VALIDATOR>;

export const EVENT_COMMAND_EMIT_SIGNAL_VALIDATOR = z.object({
  type: z.literal('emit_signal'),
  signal: z.string().default('custom.'),
  subject: z.string().default(''),
  ...BASE,
});
export type StudioEventCommandEmitSignal = z.infer<typeof EVENT_COMMAND_EMIT_SIGNAL_VALIDATOR>;

/** Plays a conversation (milestone 3). Outputs: one per outcome word (top first), then "ended" at the bottom. */
export const EVENT_COMMAND_PLAY_CONVERSATION_VALIDATOR = z.object({
  type: z.literal('play_conversation'),
  conversation: z.string().default(''),
  /** outcome words of the conversation when the node was last edited (its outputs) */
  outcomes: z.array(z.string()).default([]),
  ...BASE,
});
export type StudioEventCommandPlayConversation = z.infer<typeof EVENT_COMMAND_PLAY_CONVERSATION_VALIDATOR>;

/** The event's character or background type says the best line that fits (H1). Outputs: said (top), nothing to say */
export const EVENT_COMMAND_SAY_LINE_VALIDATOR = z.object({ type: z.literal('say_line'), kind: z.enum(LINE_KINDS).default('talk'), ...BASE });
export type StudioEventCommandSayLine = z.infer<typeof EVENT_COMMAND_SAY_LINE_VALIDATOR>;

/** Route words understood by the game (same vocabulary as Story events) */
export const ROUTE_WORDS = [
  'down', 'left', 'right', 'up', 'random', 'toward_player', 'away_from_player', 'forward', 'backward', 'jump', 'wait',
  'face_down', 'face_left', 'face_right', 'face_up', 'turn_right', 'turn_left', 'turn_around', 'face_random', 'face_player',
  'face_away', 'speed', 'frequency', 'through_on', 'through_off',
] as const;
/** Words of a route that the game does not know */
export const unknownRouteWords = (route: string) =>
  route
    .split(',')
    .map((part) => part.trim().split(/\s+/)[0])
    .filter((word) => word && !(ROUTE_WORDS as readonly string[]).includes(word));
