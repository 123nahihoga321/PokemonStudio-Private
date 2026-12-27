import { withInnerLists, type StudioConversation, type StudioConversationBlock, type StudioConversationBlockKind } from '@modelEntities/conversation';
import { ALWAYS } from '@modelEntities/worldLogic';

// Immutable edits of a conversation's nested blocks, by block id.

type Lists = StudioConversationBlock[];

/** Applies fn to every list of blocks (top level, option blocks, then/else) */
const mapLists = (blocks: Lists, fn: (list: Lists) => Lists): Lists =>
  fn(blocks).map((block) => withInnerLists(block, (list) => mapLists(list, fn)));

export const updateBlock = (blocks: Lists, id: string, fn: (block: StudioConversationBlock) => StudioConversationBlock): Lists =>
  mapLists(blocks, (list) => list.map((block) => (block.id === id ? fn(block) : block)));

export const removeBlock = (blocks: Lists, id: string): Lists => mapLists(blocks, (list) => list.filter((block) => block.id !== id));

export const insertAfter = (blocks: Lists, id: string, added: StudioConversationBlock): Lists =>
  mapLists(blocks, (list) => {
    const index = list.findIndex((block) => block.id === id);
    return index < 0 ? list : [...list.slice(0, index + 1), added, ...list.slice(index + 1)];
  });

export const moveBlock = (blocks: Lists, id: string, by: -1 | 1): Lists =>
  mapLists(blocks, (list) => {
    const index = list.findIndex((block) => block.id === id);
    const to = index + by;
    if (index < 0 || to < 0 || to >= list.length) return list;
    const next = [...list];
    [next[index], next[to]] = [next[to], next[index]];
    return next;
  });

/** Hands out text and block ids of a conversation; `texts` are the new texts to write with it */
export class ConversationIds {
  texts: [number, string][] = [];
  constructor(public conversation: StudioConversation) {}

  text(value = '') {
    const id = this.conversation.nextTextId;
    this.conversation = { ...this.conversation, nextTextId: id + 1 };
    this.texts.push([id, value]);
    return id;
  }

  block() {
    const id = this.conversation.nextBlockId;
    this.conversation = { ...this.conversation, nextBlockId: id + 1 };
    return `b${id}`;
  }
}

/** A new block of a kind, with its texts */
export const createBlock = (kind: StudioConversationBlockKind, ids: ConversationIds, defaultCharacter: string): StudioConversationBlock => {
  const id = ids.block();
  switch (kind) {
    case 'line':
      return {
        id,
        kind,
        speaker: defaultCharacter ? { type: 'character', character: defaultCharacter } : { type: 'narrator' },
        emotion: '',
        text: ids.text(),
        side: '',
        effects: [],
      };
    case 'choice':
      return {
        id,
        kind,
        options: [
          { text: ids.text('Yes'), effects: [], blocks: [] },
          { text: ids.text('No'), effects: [], blocks: [] },
        ],
      };
    case 'branch':
      return { id, kind, condition: ALWAYS, then: [], else: [] };
    case 'effects':
      return { id, kind, effects: [] };
    case 'jump':
      return { id, kind, target: '' };
    case 'end':
      return { id, kind, outcome: '' };
    case 'wait':
      return { id, kind, seconds: 1 };
    case 'sound':
      return { id, kind, do: 'play', channel: 'se', file: '', volume: 100, pitch: 100, seconds: 1, creature: '' };
    case 'screen':
      return { id, kind, do: 'dark', seconds: 0.5, wait: true };
    case 'bubble':
      return { id, kind, who: 'this', emotion: 'exclamation', wait: true };
    case 'picture':
      return { id, kind, do: 'show', file: '', seconds: 0.5 };
    case 'go_to':
      return { id, kind, to: null };
    case 'battle':
      return { id, kind, with: 'trainer', trainer: '', creature: '', level: 5, canLose: false, canFlee: true, win: [], lose: [], flee: [] };
    case 'scene':
      return { id, kind, scene: '' };
  }
};

/** Labels of a conversation, for jump targets */
export const conversationLabels = (blocks: Lists): string[] => {
  const labels: string[] = [];
  mapLists(blocks, (list) => {
    list.forEach((block) => block.label && labels.push(block.label));
    return list;
  });
  return [...new Set(labels)].sort();
};
