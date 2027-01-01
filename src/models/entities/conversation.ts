import { z } from 'zod';
import { POSITIVE_OR_ZERO_INT } from './common';
import { DB_SYMBOL_VALIDATOR } from './dbSymbol';
import { CONDITION_VALIDATOR, EFFECT_LIST_VALIDATOR, type StudioCondition, type StudioEffect } from './worldLogic';
import { EMOTION_VALIDATOR } from './emotion';
import { POKEMON_ASK_VALIDATOR, type StudioPokemonAsk } from './pokemonAsk';
import { DOOR_TARGET_VALIDATOR, type StudioDoorTarget } from './job';
import type { StudioDirection } from './eventPlacements';
import { isOwn, OWN_PARTY } from './ownPokemon';

// Scenes ("conversations" until H4.4; files and names in the data kept that word): Data/Studio/conversations/<dbSymbol>.json. The JSON
// holds the structure and text ids; every line lives in the scene's dialog file (csvFileId, from 600000 up), so it is translatable.
// Runtime: World::DialogueCompiler + Interpreter#world_conversation (4_Systems_807_World_Dialogue.rb) and, for everything a scene does
// besides talking, World::SceneCompiler (4_Systems_815_World_Scenes.rb) in the PSDK fork.

export const CONVERSATION_START_CSV_FILE_ID = 600000;
export const OUTCOME_VALIDATOR = z.string().regex(/^[a-z0-9_]*$/, 'Use lowercase letters, digits and _');
const LABEL_VALIDATOR = z.string().regex(/^[a-z0-9_]*$/, 'Use lowercase letters, digits and _');

export const SPEAKER_TYPES = ['character', 'player', 'name', 'narrator', 'pokemon'] as const;
export const CONVERSATION_SPEAKER_VALIDATOR = z.object({
  type: z.enum(SPEAKER_TYPES),
  /** character dbSymbol (type character) */
  character: z.string().optional(),
  /** text id of a free name (type name) */
  nameText: POSITIVE_OR_ZERO_INT.optional(),
  /** type pokemon: one of the player's own (P2), "chosen", "first" or "named:12". Above the box stands what the player calls it */
  pokemon: z.string().optional(),
});
export type StudioConversationSpeaker = z.infer<typeof CONVERSATION_SPEAKER_VALIDATOR>;

/** When a part of “at the same time” begins (H5.4): so many seconds after the step does, or before (−) or after another part is over */
export type StudioPartStart = { at: number; after?: string };
type BlockBase = { id: string; label?: string; /** only inside “at the same time”; absent: with the step */ start?: StudioPartStart };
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

// What a scene does besides talking (H4.4)
export type StudioWaitBlock = BlockBase & { kind: 'wait'; seconds: number };
export const SOUND_CHANNELS = ['se', 'me', 'bgm', 'bgs'] as const;
export type StudioSoundChannel = (typeof SOUND_CHANNELS)[number];
export const SOUND_ACTIONS = ['play', 'stop', 'map_music', 'cry'] as const;
export type StudioSoundBlock = BlockBase & {
  kind: 'sound';
  /** map_music: the map's own music again */
  do: (typeof SOUND_ACTIONS)[number];
  channel: StudioSoundChannel;
  file: string;
  volume: number;
  pitch: number;
  /** stop: fade out this long */
  seconds: number;
  /** cry: which Pokémon */
  creature: string;
  /** cry: of one of the player's own instead (P2): "pokemon:chosen" */
  who?: string;
};
export const SCREEN_ACTIONS = ['dark', 'normal', 'tone', 'flash', 'shake', 'bars', 'bars_away'] as const;
export type StudioScreenBlock = BlockBase & {
  kind: 'screen';
  /** dark and tone stay until "normal" or the end of the scene, also through a transfer or a battle; the black bars until "bars_away" or the end (H5.4) */
  do: (typeof SCREEN_ACTIONS)[number];
  seconds: number;
  /** the scene goes on when it is done */
  wait: boolean;
  /** tone: red, green, blue (-255 to 255), grey (0 to 255); flash: red, green, blue, strength (0 to 255) */
  color?: number[];
  /** shake: 1 to 9 */
  power?: number;
};
/** Bubbles PSDK has (World::SceneCompiler::EMOTIONS) */
export const BUBBLES = ['exclamation', 'exclamation2', 'interrogation', 'music', 'love', 'joy', 'sad', 'happy', 'angry', 'sulk', 'nocomment', 'poison'] as const;
export type StudioBubbleBlock = BlockBase & {
  kind: 'bubble';
  /** "this" (whoever the scene is about), "player", a character, a background type ("@sailor": the nearest one), the player's own Pokémon (ownPokemon.ts), or EVERYONE */
  who: string;
  emotion: (typeof BUBBLES)[number];
  wait: boolean;
};
export type StudioPictureBlock = BlockBase & { kind: 'picture'; do: 'show' | 'hide'; /** in graphics/pictures */ file: string; /** fade */ seconds: number };
export type StudioGoToBlock = BlockBase & { kind: 'go_to'; to: StudioDoorTarget | null };
export type StudioBattleBlock = BlockBase & {
  kind: 'battle';
  with: 'trainer' | 'wild';
  trainer: string;
  creature: string;
  level: number;
  /** a loss goes on with `lose`; without it the player wakes up in the last healing place and nothing of the scene goes on */
  canLose: boolean;
  /** wild: running away is possible */
  canFlee: boolean;
  /** trainer: who the player's Pokémon remember it as a battle with (P1.1): a character, "trainer" (the trainer's own name), "nobody"; not said: whoever has this trainer as their job */
  remember?: string;
  /** won, or caught */
  win: StudioConversationBlock[];
  lose: StudioConversationBlock[];
  flee: StudioConversationBlock[];
};
/** The player chooses one of their Pokémon, who is “the chosen one” from then on (P1.3). Game: World::Choosing (830) */
export type StudioChoosePokemonBlock = BlockBase & {
  kind: 'choose_pokemon';
  /** everything here is true of whoever can be chosen; nothing: anybody */
  asks: StudioPokemonAsk[];
  /** what is said about one that does not fit; {chosen} is that one. null, or without words: the game's own */
  refuse: number | null;
  /** the player may change their mind */
  canCancel: boolean;
  /** those who have fallen can be chosen too */
  fallen: boolean;
  /** not the last one that can fight; absent: when the scene sends the chosen one away (`sendsChosenAway`) */
  notLast?: boolean;
  chosen: StudioConversationBlock[];
  cancelled: StudioConversationBlock[];
  nobody: StudioConversationBlock[];
};
export type StudioSceneBlock = BlockBase & { kind: 'scene'; /** a scene of World › Scenes; its "end" ends only that one */ scene: string };


// People and the camera (H5.1). Game: World::Stage (4_Systems_818_World_Stage.rb). "who" as in bubbles, and "+guard": an extra of this scene.
// "pokemon:party" only where several can do it at once: look, hop, is gone, a bubble (partyCan)
/** Which way someone looks: a side, someone, or away from them */
export type StudioLook = { direction: StudioDirection } | { who: string; away: boolean };
export type StudioPlaceTarget = { kind: 'place'; at: StudioDoorTarget };
/** Next to someone; front: only in front of them */
export type StudioPersonTarget = { kind: 'person'; who: string; side: 'any' | 'front' };
export type StudioWalkTarget =
  | StudioPlaceTarget
  | StudioPersonTarget
  /** on their heels, for as long as they walk */
  | { kind: 'behind'; who: string }
  | { kind: 'steps'; direction: StudioDirection; count: number }
  /** out of the picture; they are gone when they get there */
  | { kind: 'out' };
export const PACES = ['slow', 'walk', 'run'] as const;
export type StudioWalkBlock = BlockBase & {
  kind: 'walk';
  who: string;
  to: StudioWalkTarget | null;
  pace: (typeof PACES)[number];
  /** when they are there; null: the way they came, next to someone: at them */
  look: StudioLook | null;
  /** false: the scene goes on meanwhile */
  wait: boolean;
  /** tiles they go through first, in this order: a way that was bent on the stage (H5.3). Absent: the shortest way */
  via?: { map: number; x: number; y: number }[];
};
export type StudioTurnBlock = BlockBase & { kind: 'turn'; who: string; look: StudioLook; /** again and again, until they walk or the scene ends */ keep: boolean };
export type StudioPersonBlock = BlockBase & {
  kind: 'person';
  do: 'appear' | 'disappear';
  who: string;
  /** appear: where */
  to: StudioPlaceTarget | StudioPersonTarget | null;
  /** appear: 0 = as the place says, else down */
  direction: 0 | StudioDirection;
  /** 0: at once */
  seconds: number;
};
export type StudioHopBlock = BlockBase & { kind: 'hop'; who: string; times: number; wait: boolean };
/** All the people in the picture except the player, for looks and bubbles (H5.2) */
export const EVERYONE = '*';
/**
 * A part of another picture, still or moving, until they walk, the pose is ended or the scene is over (H5.2). The picture has 4 x 4 parts, as
 * those of people who walk: a row for each side (down, left, right, up), four parts in a row
 */
export type StudioPoseBlock = BlockBase & {
  kind: 'pose';
  do: 'take' | 'end';
  who: string;
  /** in graphics/characters */
  picture: string;
  /** which row: 0 = the one they look to */
  direction: 0 | StudioDirection;
  /** which part of the row, 1 to 4, when it is still */
  column: number;
  motion: 'still' | 'loop' | 'once';
  /** moving: time for the four parts */
  seconds: number;
  /** once: the scene goes on when it is done */
  wait: boolean;
};
/** The player's party comes out round a place, one after the other, each on a free tile (P2). Game: World::Own (4_Systems_831_World_Own_Pokemon.rb); tiles: utils/dialogue/gather.ts */
export type StudioGatherBlock = BlockBase & {
  kind: 'gather';
  around: StudioPlaceTarget | StudioPersonTarget | null;
  /** also those who have fallen: they stand still */
  fallen: boolean;
};
export type StudioCameraBlock = BlockBase & {
  kind: 'camera';
  /** go: looks at a place, or where someone is now; follow: keeps someone in the middle; back: to the player */
  do: 'go' | 'follow' | 'back';
  to: StudioPlaceTarget | StudioPersonTarget | null;
  seconds: number;
  /** begins and ends slowly */
  soft: boolean;
  wait: boolean;
};

/** Another map, or another part of this one, without the player ("meanwhile, in the camp"); it is no visit (H5.3d). Game: World::Elsewhere (820) */
export type StudioElsewhereBlock = BlockBase & {
  kind: 'elsewhere';
  /** back: to the player, on the very tile they were on. The end of the scene does it by itself */
  do: 'show' | 'back';
  /** show: the tile the camera looks at */
  to: StudioDoorTarget | null;
  /** through black, this long each way; 0: a cut */
  seconds: number;
  /** show: with the name of the place, as when one walks in */
  name: boolean;
};

/** Several things at once, each with a `start` of its own (H5.4). Game: World::Together (821) */
export type StudioTogetherBlock = BlockBase & { kind: 'together'; blocks: StudioConversationBlock[] };
/** What can be a part: not a question, a battle, “go to”, a wait, another scene (World::Together::KINDS) */
export const TOGETHER_KINDS = ['line', 'walk', 'turn', 'person', 'hop', 'pose', 'camera', 'sound', 'screen', 'bubble', 'picture', 'effects', 'gather'] as const;
export const canBePart = (block: { kind: string }) => (TOGETHER_KINDS as readonly string[]).includes(block.kind);
/** Changes that open a box or a screen of their own: a gift with the game's jingle and message, a Pokémon that learns something (P1.3). They take their turn among the words (World::Together::Part#announces?) */
const opensBox = (effect: StudioEffect) =>
  effect.kind === 'give_item' ? !!effect.announce : effect.kind === 'change_pokemon' && (effect.do === 'exp' || effect.do === 'learn' || effect.do === 'back' || (effect.do === 'nickname' && !effect.text));
export const announces = (block: StudioConversationBlock) => block.kind === 'effects' && block.effects.some(opensBox);

export type StudioConversationBlock =
  | StudioLineBlock | StudioChoiceBlock | StudioBranchBlock | StudioEffectsBlock | StudioJumpBlock | StudioEndBlock | StudioWaitBlock | StudioSoundBlock
  | StudioScreenBlock | StudioBubbleBlock | StudioPictureBlock | StudioGoToBlock | StudioBattleBlock | StudioSceneBlock | StudioChoosePokemonBlock
  | StudioWalkBlock | StudioTurnBlock | StudioPersonBlock | StudioHopBlock | StudioPoseBlock | StudioCameraBlock | StudioElsewhereBlock | StudioGatherBlock | StudioTogetherBlock;
export type StudioConversationBlockKind = StudioConversationBlock['kind'];

/**
 * What a kind of block is for. Skipping a scene (H5.4) jumps over what is only shown and still does what changes the world, once
 * (ARCHITECTURE.md 1C); of `place` only the end counts (where someone stands then), not the way there; flow decides which blocks come next.
 * The editor groups its buttons the same way.
 */
export const BLOCK_ROLES: Record<StudioConversationBlockKind, 'say' | 'show' | 'place' | 'change' | 'flow'> = {
  line: 'say', choice: 'say', choose_pokemon: 'say',
  wait: 'show', bubble: 'show', sound: 'show', screen: 'show', picture: 'show', hop: 'show', camera: 'show', elsewhere: 'show',
  walk: 'place', turn: 'place', person: 'place', pose: 'place', gather: 'place',
  effects: 'change', go_to: 'change', battle: 'change',
  branch: 'flow', scene: 'flow', jump: 'flow', end: 'flow', together: 'flow',
};

const SECONDS = z.number().min(0).max(60);
const DIRECTION = z.union([z.literal(2), z.literal(4), z.literal(6), z.literal(8)]);
const WHO = z.string().default('this');
const LOOK_VALIDATOR = z.union([z.object({ direction: DIRECTION }).strict(), z.object({ who: z.string(), away: z.boolean().default(false) }).strict()]);
const PLACE_TARGET = z.object({ kind: z.literal('place'), at: DOOR_TARGET_VALIDATOR });
const PERSON_TARGET = z.object({ kind: z.literal('person'), who: z.string(), side: z.enum(['any', 'front']).default('any') });
const SPOT_TARGET_VALIDATOR = z.discriminatedUnion('kind', [PLACE_TARGET, PERSON_TARGET]);
const WALK_TARGET_VALIDATOR = z.discriminatedUnion('kind', [
  PLACE_TARGET,
  PERSON_TARGET,
  z.object({ kind: z.literal('behind'), who: z.string() }),
  z.object({ kind: z.literal('steps'), direction: DIRECTION, count: z.number().int().min(1).max(100).default(1) }),
  z.object({ kind: z.literal('out') }),
]);
const BASE = { id: z.string().min(1), label: LABEL_VALIDATOR.optional(), start: z.object({ at: z.number().min(-60).max(600).default(0), after: z.string().optional() }).optional() };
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
    z.object({ ...BASE, kind: z.literal('wait'), seconds: SECONDS.default(1) }),
    z.object({
      ...BASE,
      kind: z.literal('sound'),
      do: z.enum(SOUND_ACTIONS).default('play'),
      channel: z.enum(SOUND_CHANNELS).default('se'),
      file: z.string().default(''),
      volume: z.number().int().min(0).max(100).default(100),
      pitch: z.number().int().min(50).max(150).default(100),
      seconds: SECONDS.default(1),
      creature: z.string().default(''),
      who: z.string().optional(),
    }),
    z.object({
      ...BASE,
      kind: z.literal('screen'),
      do: z.enum(SCREEN_ACTIONS).default('dark'),
      seconds: SECONDS.default(0.5),
      wait: z.boolean().default(true),
      color: z.array(z.number().int().min(-255).max(255)).length(4).optional(),
      power: z.number().int().min(1).max(9).optional(),
    }),
    z.object({ ...BASE, kind: z.literal('bubble'), who: z.string().default('this'), emotion: z.enum(BUBBLES).default('exclamation'), wait: z.boolean().default(true) }),
    z.object({ ...BASE, kind: z.literal('picture'), do: z.enum(['show', 'hide']).default('show'), file: z.string().default(''), seconds: SECONDS.default(0.5) }),
    z.object({ ...BASE, kind: z.literal('go_to'), to: DOOR_TARGET_VALIDATOR.nullable().default(null) }),
    z.object({
      ...BASE,
      kind: z.literal('battle'),
      with: z.enum(['trainer', 'wild']).default('trainer'),
      trainer: z.string().default(''),
      creature: z.string().default(''),
      level: z.number().int().min(1).max(1000).default(5),
      canLose: z.boolean().default(false),
      canFlee: z.boolean().default(true),
      remember: z.string().optional(),
      win: z.array(CONVERSATION_BLOCK_VALIDATOR).default([]),
      lose: z.array(CONVERSATION_BLOCK_VALIDATOR).default([]),
      flee: z.array(CONVERSATION_BLOCK_VALIDATOR).default([]),
    }),
    z.object({ ...BASE, kind: z.literal('scene'), scene: z.string().default('') }),
    z.object({
      ...BASE,
      kind: z.literal('choose_pokemon'),
      asks: z.array(POKEMON_ASK_VALIDATOR).default([]),
      refuse: POSITIVE_OR_ZERO_INT.nullable().default(null),
      canCancel: z.boolean().default(true),
      fallen: z.boolean().default(false),
      notLast: z.boolean().optional(),
      chosen: z.array(CONVERSATION_BLOCK_VALIDATOR).default([]),
      cancelled: z.array(CONVERSATION_BLOCK_VALIDATOR).default([]),
      nobody: z.array(CONVERSATION_BLOCK_VALIDATOR).default([]),
    }),
    z.object({ ...BASE, kind: z.literal('walk'), who: WHO, to: WALK_TARGET_VALIDATOR.nullable().default(null), pace: z.enum(PACES).default('walk'), look: LOOK_VALIDATOR.nullable().default(null), wait: z.boolean().default(true), via: z.array(z.object({ map: POSITIVE_OR_ZERO_INT, x: POSITIVE_OR_ZERO_INT, y: POSITIVE_OR_ZERO_INT })).optional() }),
    z.object({ ...BASE, kind: z.literal('turn'), who: WHO, look: LOOK_VALIDATOR.default({ direction: 2 }), keep: z.boolean().default(false) }),
    z.object({
      ...BASE,
      kind: z.literal('person'),
      do: z.enum(['appear', 'disappear']).default('appear'),
      who: WHO,
      to: SPOT_TARGET_VALIDATOR.nullable().default(null),
      direction: z.union([z.literal(0), DIRECTION]).default(0),
      seconds: SECONDS.default(0),
    }),
    z.object({ ...BASE, kind: z.literal('hop'), who: WHO, times: z.number().int().min(1).max(5).default(1), wait: z.boolean().default(true) }),
    z.object({
      ...BASE,
      kind: z.literal('pose'),
      do: z.enum(['take', 'end']).default('take'),
      who: WHO,
      picture: z.string().default(''),
      direction: z.union([z.literal(0), DIRECTION]).default(0),
      column: z.number().int().min(1).max(4).default(1),
      motion: z.enum(['still', 'loop', 'once']).default('still'),
      seconds: SECONDS.default(1),
      wait: z.boolean().default(true),
    }),
    z.object({
      ...BASE,
      kind: z.literal('camera'),
      do: z.enum(['go', 'follow', 'back']).default('go'),
      to: SPOT_TARGET_VALIDATOR.nullable().default(null),
      seconds: SECONDS.default(1),
      soft: z.boolean().default(true),
      wait: z.boolean().default(true),
    }),
    z.object({ ...BASE, kind: z.literal('elsewhere'), do: z.enum(['show', 'back']).default('show'), to: DOOR_TARGET_VALIDATOR.nullable().default(null), seconds: SECONDS.default(0.5), name: z.boolean().default(false) }),
    z.object({ ...BASE, kind: z.literal('gather'), around: SPOT_TARGET_VALIDATOR.nullable().default(null), fallen: z.boolean().default(true) }),
    z.object({ ...BASE, kind: z.literal('together'), blocks: z.array(CONVERSATION_BLOCK_VALIDATOR).default([]) }),
  ]),
);

/** Someone or something only one scene has (H5.1): on no map, gone after it. In steps they are "+key" */
export const EXTRA_VALIDATOR = z.object({
  key: z.string().regex(/^[a-z][a-z0-9_]*$/),
  name: z.string(),
  look: z.union([
    /** a background type */
    z.object({ type: z.string() }).strict(),
    /** in graphics/characters */
    z.object({ picture: z.string() }).strict(),
    z.object({ creature: z.string(), shiny: z.boolean().default(false) }).strict(),
  ]),
});
export type StudioExtra = z.infer<typeof EXTRA_VALIDATOR>;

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
  /** extras; absent: none */
  cast: z.array(EXTRA_VALIDATOR).optional(),
  /** false: the player cannot skip it (H5.4); absent: they can */
  skip: z.literal(false).optional(),
  /** next free text id in the dialog file (never reused) */
  nextTextId: POSITIVE_OR_ZERO_INT.default(0),
  /** next free block id number */
  nextBlockId: z.number().int().positive().default(1),
});
export type StudioConversation = z.infer<typeof CONVERSATION_VALIDATOR>;

/** The lists of blocks inside a block, in the order they are shown */
export const innerLists = (block: StudioConversationBlock): StudioConversationBlock[][] => {
  switch (block.kind) {
    case 'choice':
      return block.options.map((option) => option.blocks);
    case 'branch':
      return [block.then, block.else];
    case 'battle':
      return [block.win, block.lose, block.flee];
    case 'choose_pokemon':
      return [block.chosen, block.cancelled, block.nobody];
    case 'together':
      return [block.blocks];
    default:
      return [];
  }
};
/** The block with other lists inside, in the same order */
export const withInnerLists = (block: StudioConversationBlock, map: (list: StudioConversationBlock[]) => StudioConversationBlock[]): StudioConversationBlock => {
  switch (block.kind) {
    case 'choice':
      return { ...block, options: block.options.map((option) => ({ ...option, blocks: map(option.blocks) })) };
    case 'branch':
      return { ...block, then: map(block.then), else: map(block.else) };
    case 'battle':
      return { ...block, win: map(block.win), lose: map(block.lose), flee: map(block.flee) };
    case 'choose_pokemon':
      return { ...block, chosen: map(block.chosen), cancelled: map(block.cancelled), nobody: map(block.nobody) };
    case 'together':
      return { ...block, blocks: map(block.blocks) };
    default:
      return block;
  }
};

/** Every block, depth first, with the list it sits in (for problems, search and text ids) */
export const walkConversationBlocks = (blocks: StudioConversationBlock[], visit: (block: StudioConversationBlock, depth: number) => void, depth = 0) => {
  blocks.forEach((block) => {
    visit(block, depth);
    innerLists(block).forEach((list) => walkConversationBlocks(list, visit, depth + 1));
  });
};

/**
 * Is the chosen Pokémon sent away somewhere in this, also by a name it gets here? Then the last one that can fight must not be chosen (World::Choosing.sends_away? in the game:
 * change both)
 */
export const sendsChosenAway = (blocks: StudioConversationBlock[]): boolean => {
  const changes: Extract<StudioEffect, { kind: 'change_pokemon' }>[] = [];
  const read = (effects: StudioEffect[]) => effects.forEach((effect) => effect.kind === 'change_pokemon' && changes.push(effect));
  walkConversationBlocks(blocks, (block) => {
    if (block.kind === 'effects' || block.kind === 'line') read(block.effects);
    if (block.kind === 'choice') block.options.forEach((option) => read(option.effects));
  });
  const meant = new Set<string>(['chosen', ...changes.flatMap((change) => (change.do === 'name' && change.who === 'chosen' && change.name !== undefined ? [`named:${change.name}`] : []))]);
  return changes.some(({ who, do: what }) => (what === 'away' || what === 'leave') && meant.has(who));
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

/** Every place in a step that names somebody: whose step it is, whom they walk to, look at, whom the camera shows */
export const peopleIn = (block: StudioConversationBlock): string[] => {
  const target = (to: StudioWalkTarget | null) => (to && 'who' in to ? [to.who] : []);
  switch (block.kind) {
    case 'bubble':
    case 'hop':
    case 'pose':
      return [block.who];
    case 'walk':
      return [block.who, ...target(block.to), ...(block.look && 'who' in block.look ? [block.look.who] : [])];
    case 'turn':
      return [block.who, ...('who' in block.look ? [block.look.who] : [])];
    case 'person':
      return [block.who, ...(block.do === 'appear' ? target(block.to) : [])];
    case 'camera':
      return block.do === 'back' ? [] : target(block.to);
    case 'gather':
      return target(block.around);
    default:
      return [];
  }
};

/** Can all of the party do this step at once (P2)? */
export const partyCan = (block: StudioConversationBlock) => block.kind === 'turn' || block.kind === 'hop' || block.kind === 'bubble' || (block.kind === 'person' && block.do === 'disappear');
/** Does a scene show or mean the player's own Pokémon, so that one needs a party to try it? */
export const needsOwn = (block: StudioConversationBlock) => block.kind === 'gather' || ('who' in block && block.who !== OWN_PARTY && isOwn(block.who));
