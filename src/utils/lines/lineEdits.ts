import type { StudioCharacter } from '@modelEntities/character';
import { speakerKey, type StudioSpeaker } from '@modelEntities/characterType';
import { CONVERSATION_VALIDATOR, walkConversationBlocks, type StudioConversation, type StudioConversationBlock } from '@modelEntities/conversation';
import type { StudioLine, StudioLineKind, StudioLineOwner, StudioLineScene } from '@modelEntities/line';
import { newEffect } from '@modelEntities/worldLogic';
import { cloneEntity } from '@utils/cloneEntity';

// Edits of a speaker's lines. A speaker is never changed in place; new texts are returned with it.

/** Barks of milestone 3 as bark lines: same words, condition, weight and pause. Returns the same object when there are none */
export const withBarkLines = <T extends StudioSpeaker>(speaker: T): T => {
  if (!('barks' in speaker) || !speaker.barks.length) return speaker;
  let key = speaker.nextLineKey;
  const lines = (speaker as StudioCharacter).barks.map(
    (bark): StudioLine => ({ ...blankLine(key++, 'bark'), text: bark.text, when: bark.condition ?? null, weight: bark.weight, cooldown: bark.cooldown }),
  );
  return { ...speaker, barks: [], lines: [...speaker.lines, ...lines], nextLineKey: key };
};

const blankLine = (key: number, kind: StudioLineKind): StudioLine => ({
  key,
  kind,
  text: null,
  emotion: '',
  wordings: [],
  when: null,
  then: [],
  scene: null,
  repeat: 'always',
  priority: 'turns',
  owner: null,
  weight: 1,
  cooldown: 10,
});

/** A quest's line reminds the player once per visit, before anything else (owner's choice, 2026-12-26) */
export const QUEST_LINE = { priority: 'first', repeat: 'visit' } as const;

/** What changes in one step: the speaker and the texts of its file */
export type SpeakerEdit = { speaker: StudioSpeaker; texts: [number, string][] };

export const addLine = (source: StudioSpeaker, kind: StudioLineKind, owner: StudioLineOwner | null = null): SpeakerEdit & { key: number } => {
  const speaker = withBarkLines(source);
  const key = speaker.nextLineKey;
  // what a quest needs said comes before everything else
  const line: StudioLine = { ...blankLine(key, kind), text: speaker.nextTextId, owner, ...(owner ? QUEST_LINE : {}) };
  return { key, speaker: { ...speaker, lines: [...speaker.lines, line], nextLineKey: key + 1, nextTextId: speaker.nextTextId + 1 }, texts: [[speaker.nextTextId, '']] };
};

/** "Gives an item" (H2.2): a line said first, once, that gives something with the game's jingle and message */
export const addGift = (source: StudioSpeaker): SpeakerEdit & { key: number } => {
  const edit = addLine(source, 'talk');
  return { ...edit, speaker: updateLine(edit.speaker, edit.key, { priority: 'first', repeat: 'once', then: [newEffect('give_item')] }) };
};

export const updateLine = (source: StudioSpeaker, key: number, patch: Partial<StudioLine>): StudioSpeaker => {
  const speaker = withBarkLines(source);
  return {
    ...speaker,
    lines: speaker.lines.map((line) => {
      if (line.key !== key) return line;
      const next = { ...line, ...patch };
      if ('priority' in patch || 'when' in patch) delete next.wasNews; // its author has looked at it
      return next;
    }),
  };
};

/** The words stay in the dialog file (undo, translations); their ids are never given to another line */
export const removeLine = (source: StudioSpeaker, key: number): StudioSpeaker => {
  const speaker = withBarkLines(source);
  return { ...speaker, lines: speaker.lines.filter((line) => line.key !== key) };
};

/** Every place a scene's blocks name a text: read or replaced through `map` */
export const mapSceneTexts = (blocks: StudioConversationBlock[], map: (id: number) => number): StudioConversationBlock[] => {
  const copy = cloneEntity(blocks);
  walkConversationBlocks(copy, (block) => {
    if (block.kind === 'line') {
      block.text = map(block.text);
      if (block.speaker.nameText !== undefined) block.speaker.nameText = map(block.speaker.nameText);
    }
    if (block.kind === 'choice') block.options.forEach((option) => void (option.text = map(option.text)));
    if (block.kind === 'choose_pokemon' && block.refuse !== null) block.refuse = map(block.refuse);
  });
  return copy;
};

export const duplicateLine = (source: StudioSpeaker, key: number, text: (id: number) => string): (SpeakerEdit & { key: number }) | undefined => {
  const speaker = withBarkLines(source);
  const at = speaker.lines.findIndex((line) => line.key === key);
  if (at < 0) return undefined;
  const line = cloneEntity(speaker.lines[at]);
  const texts: [number, string][] = [];
  let next = speaker.nextTextId;
  const copyText = (id: number) => {
    if (id === 0) return 0; // the speaker's own name
    texts.push([next, text(id)]);
    return next++;
  };
  if (line.text !== null) line.text = copyText(line.text);
  line.wordings = line.wordings.map((wording) => ({ ...wording, text: copyText(wording.text) }));
  if (line.scene && 'blocks' in line.scene) line.scene.blocks = mapSceneTexts(line.scene.blocks, copyText);
  line.key = speaker.nextLineKey;
  const lines = [...speaker.lines.slice(0, at + 1), line, ...speaker.lines.slice(at + 1)];
  return { key: line.key, speaker: { ...speaker, lines, nextLineKey: line.key + 1, nextTextId: next }, texts };
};

/** The scene written in a line, as a conversation the scene page can edit (its texts are in the speaker's file) */
export const sceneAsConversation = (speaker: StudioSpeaker, line: StudioLine): StudioConversation => {
  const scene = line.scene && 'blocks' in line.scene ? line.scene : { blocks: [], nextBlockId: 1 };
  return {
    ...CONVERSATION_VALIDATOR.parse({ klass: 'Conversation', id: 0, dbSymbol: 'scene', csvFileId: speaker.csvFileId }),
    character: speaker.klass === 'Character' ? speaker.dbSymbol : '',
    blocks: scene.blocks,
    ...('cast' in scene && scene.cast && { cast: scene.cast }),
    ...('skip' in scene && scene.skip === false && { skip: false as const }),
    nextBlockId: scene.nextBlockId,
    nextTextId: speaker.nextTextId,
  };
};

/** Puts an edited scene back into its line */
export const withScene = (source: StudioSpeaker, key: number, scene: StudioConversation): StudioSpeaker => ({
  ...updateLine(source, key, { scene: { blocks: scene.blocks, ...(scene.cast && { cast: scene.cast }), ...(scene.skip === false && { skip: false as const }), nextBlockId: scene.nextBlockId } }),
  nextTextId: Math.max(source.nextTextId, scene.nextTextId),
});

/** "Make reusable": the scene becomes one of World › Scenes, and the line plays it by name */
export const sceneToConversation = (speaker: StudioSpeaker, line: StudioLine, target: { id: number; dbSymbol: StudioConversation['dbSymbol']; csvFileId: number }) => {
  if (!line.scene || !('blocks' in line.scene)) return undefined;
  /** text ids in the speaker's file, in the order of their new ids */
  const moved: number[] = [];
  const blocks = mapSceneTexts(line.scene.blocks, (id) => {
    const known = moved.indexOf(id);
    return known >= 0 ? known : moved.push(id) - 1;
  });
  const conversation: StudioConversation = {
    ...sceneAsConversation(speaker, line),
    ...target,
    notes: `From a line of ${speakerKey(speaker)}`,
    blocks,
    nextTextId: moved.length,
  };
  const scene: StudioLineScene = { conversation: target.dbSymbol };
  return { conversation, moved, speaker: updateLine(speaker, line.key, { scene }) };
};

export const sameOwner = (a: StudioLineOwner | null, b: StudioLineOwner | null) => {
  if (!a || !b) return a === b;
  if (a.quest !== b.quest) return false;
  return 'stage' in a ? 'stage' in b && a.stage === b.stage : 'ending' in b && a.ending === b.ending;
};
/** For lists and groups */
export const ownerId = (owner: StudioLineOwner | null) => (!owner ? '' : 'stage' in owner ? `${owner.quest}/stage/${owner.stage}` : `${owner.quest}/ending/${owner.ending}`);
