import { canBePart, innerLists, walkConversationBlocks, withInnerLists, type StudioConversation, type StudioConversationBlock, type StudioConversationBlockKind, type StudioExtra, type StudioPartStart, type StudioTogetherBlock } from '@modelEntities/conversation';
import { ALWAYS } from '@modelEntities/worldLogic';
import { beginOrder } from './together';

// Immutable edits of a scene's nested blocks, by block id. What an edit does not touch stays the same object, so the page only
// draws again what changed.

type Lists = StudioConversationBlock[];

/** The list itself when nothing in it changed */
const keep = (before: Lists, after: Lists) => (before.length === after.length && before.every((block, i) => block === after[i]) ? before : after);

/** Applies fn to every list of blocks (top level, option blocks, then/else, what follows a battle) */
const mapLists = (blocks: Lists, fn: (list: Lists) => Lists): Lists => {
  const list = keep(blocks, fn(blocks));
  return keep(
    list,
    list.map((block) => {
      const before = innerLists(block);
      const after = before.map((inner) => mapLists(inner, fn));
      if (after.every((inner, i) => inner === before[i])) return block;
      let i = 0;
      return withInnerLists(block, () => after[i++]);
    }),
  );
};

export const updateBlock = (blocks: Lists, id: string, fn: (block: StudioConversationBlock) => StudioConversationBlock): Lists =>
  mapLists(blocks, (list) => list.map((block) => (block.id === id ? fn(block) : block)));

/** A list inside a block, by its position in `innerLists`; null: the scene's own list */
export type ListRef = { block: string; path: number } | null;
/** Between two steps: behind `after`, or at the beginning of the list */
export type Place = { list: ListRef; after: string | null };
export type Location = { list: ListRef; items: Lists; index: number };

/** Where a block is */
export const locate = (blocks: Lists, id: string, list: ListRef = null): Location | undefined => {
  const index = blocks.findIndex((block) => block.id === id);
  if (index >= 0) return { list, items: blocks, index };
  for (const block of blocks) {
    const inner = innerLists(block);
    for (let path = 0; path < inner.length; path++) {
      const found = locate(inner[path], id, { block: block.id, path });
      if (found) return found;
    }
  }
  return undefined;
};
export const findBlock = (blocks: Lists, id: string) => {
  const at = locate(blocks, id);
  return at?.items[at.index];
};
export const listAt = (blocks: Lists, list: ListRef): Lists | undefined => {
  if (!list) return blocks;
  const block = findBlock(blocks, list.block);
  return block && innerLists(block)[list.path];
};
export const isPlace = (blocks: Lists, { list, after }: Place) => {
  const items = listAt(blocks, list);
  return !!items && (after === null || items.some(({ id }) => id === after));
};
/** The place just before a block */
export const placeBefore = ({ list, items, index }: Location): Place => ({ list, after: items[index - 1]?.id ?? null });

export const insertAt = (blocks: Lists, { list, after }: Place, added: Lists): Lists => {
  const into = (items: Lists) => {
    const index = after === null ? 0 : items.findIndex(({ id }) => id === after) + 1;
    return index || after === null ? [...items.slice(0, index), ...added, ...items.slice(index)] : items;
  };
  if (!list) return into(blocks);
  return updateBlock(blocks, list.block, (block) => {
    let path = 0;
    return withInnerLists(block, (items) => (path++ === list.path ? into(items) : items));
  });
};

/** Parts of “at the same time” that hang on one that goes hang on what that one hung on */
const letGo = (parts: Lists, gone: ReadonlySet<string>): Lists =>
  parts.map((part) => {
    let { start } = part;
    for (let n = 0; start?.after && gone.has(start.after) && n < parts.length; n++) {
      const before = parts.find(({ id }) => id === start?.after)?.start;
      start = { at: Math.round((start.at + (before?.at ?? 0)) * 100) / 100, ...(before?.after && { after: before.after }) };
    }
    return start === part.start ? part : { ...part, start: start?.after ? start : { at: Math.max(0, start?.at ?? 0) } };
  });

/** Takes blocks out. A heading (label) names a part, not a step: it stays, on the step that follows */
export const removeBlocks = (blocks: Lists, ids: string[]): Lists => {
  const gone = new Set(ids);
  return mapLists(blocks, (all) => {
    if (!all.some(({ id }) => gone.has(id))) return all;
    const list = all.some(({ start }) => start?.after) ? letGo(all, gone) : all;
    let label: string | undefined;
    return list.flatMap((block) => {
      if (gone.has(block.id)) {
        label ??= block.label;
        return [];
      }
      const heir = label && !block.label ? { ...block, label } : block;
      label = undefined;
      return [heir];
    });
  });
};

/** Puts blocks somewhere else, in their order. Nothing happens when the place is inside one of them */
export const moveBlocksTo = (blocks: Lists, ids: string[], place: Place): Lists => {
  const wanted = new Set(ids);
  const moved: Lists = [];
  mapLists(blocks, (list) => {
    moved.push(...list.filter(({ id }) => wanted.has(id)));
    return list;
  });
  if (place.list && findBlock(moved, place.list.block)) return blocks;
  // the block it goes behind may be one of those that move: the last one before it that stays
  const items = listAt(blocks, place.list);
  if (!items) return blocks;
  let index = place.after === null ? -1 : items.findIndex(({ id }) => id === place.after);
  while (index >= 0 && wanted.has(items[index].id)) index--;
  const rest = removeBlocks(blocks, ids);
  // a heading that stayed behind is not carried along too
  const labels = new Set(conversationLabels(rest));
  return insertAt(rest, { list: place.list, after: items[index]?.id ?? null }, moved.map((block) => alone(block.label && labels.has(block.label) ? { ...block, label: undefined } : block)));
};

/** A step that is no part of “at the same time” any more has no time of its own */
export const alone = (block: StudioConversationBlock): StudioConversationBlock => {
  if (!block.start) return block;
  const { start: _, ...plain } = block;
  return plain as StudioConversationBlock;
};

const fits = (block: StudioConversationBlock) => block.kind === 'together' || canBePart(block);
/** Of the chosen steps: those that can be at the same time, and those that stay steps of their own */
export const joinable = (blocks: Lists, ids: string[]): { parts: Lists; stay: Lists } => {
  const chosen = ids.length ? (locate(blocks, ids[0])?.items.filter(({ id }) => ids.includes(id)) ?? []) : [];
  return { parts: chosen.filter(fits), stay: chosen.filter((block) => !fits(block)) };
};
/**
 * Several steps as one, “at the same time” (H5.4): the chosen ones, or some that are dropped on another. Those that are one already give their parts;
 * what cannot be a part stays where it is
 * @param onto the step they are dropped on
 */
export const joinSteps = (blocks: Lists, ids: string[], make: () => string, onto?: string): { blocks: Lists; id: string } | undefined => {
  // the first chosen one may be one that cannot be a part
  const base = locate(blocks, onto ?? joinable(blocks, ids).parts[0]?.id ?? '');
  const target = base?.items[base.index];
  if (!base || !target || (onto !== undefined && ids.includes(onto))) return undefined;
  const chosen = onto === undefined ? base.items.filter(({ id }) => ids.includes(id)) : ids.flatMap((id) => findBlock(blocks, id) ?? []);
  const added = chosen.filter(fits);
  if (!fits(target) || added.length + Number(onto !== undefined) < 2) return undefined;
  // what goes on meanwhile in the scene does so here by itself
  const parts = (block: StudioConversationBlock) => (block.kind === 'together' ? block.blocks : [{ ...alone(block), label: undefined }]);
  const all = onto === undefined ? added : [target, ...added];
  const known = all.find(({ kind }) => kind === 'together');
  const id = known?.id ?? make();
  const label = all.find((block) => block.label)?.label;
  const first = onto ?? added[0].id;
  const joined: StudioConversationBlock = { id, kind: 'together', ...(label && { label }), blocks: all.flatMap(parts) };
  const gone = all.map((block) => block.id);
  // the heading goes with it, not to the step that follows
  const plain = gone.reduce((now, one) => (findBlock(now, one)?.label ? updateBlock(now, one, (block) => ({ ...block, label: undefined })) : now), blocks);
  const before = base.items.slice(0, base.items.findIndex((block) => block.id === first)).filter((block) => !gone.includes(block.id));
  return { blocks: insertAt(removeBlocks(plain, gone), { list: base.list, after: before[before.length - 1]?.id ?? null }, [joined]), id };
};
/** The bar that was copied: when it began, there (`start`) and as it was seen (`at`), for a timeline that has not what it hung on */
export type CopiedPart = { scene: string; together: string; start: StudioPartStart; at: number };
/**
 * Steps that are pasted into a timeline (H5.4.1). What cannot be a part goes behind “at the same time”
 * @param after the chosen bar: single steps begin when it is over, one after the other
 * @param copied the only one of them was a bar, and keeps its time
 */
export const asParts = (added: Lists, around: StudioTogetherBlock, after: string | null, copied?: CopiedPart, scene?: string): { parts: Lists; behind: Lists } => {
  let last = after && around.blocks.some(({ id }) => id === after) ? after : undefined;
  const parts = added.flatMap((block): Lists => {
    if (block.kind === 'together') return block.blocks;
    if (!canBePart(block)) return [];
    const same = copied && copied.scene === scene && copied.together === around.id && (!copied.start.after || around.blocks.some(({ id }) => id === copied.start.after));
    const start = copied ? (same ? copied.start : { at: Math.round(copied.at * 10) / 10 }) : { at: 0, ...(last && { after: last }) };
    last = block.id;
    return [{ ...block, label: undefined, start }];
  });
  return { parts, behind: added.filter((block) => !fits(block)) };
};
/** The parts as steps of their own again, in the order they begin */
export const splitTogether = (blocks: Lists, id: string): Lists => {
  const at = locate(blocks, id);
  const block = at?.items[at.index];
  if (!at || block?.kind !== 'together') return blocks;
  const parts = [...beginOrder(block.blocks)].map(alone);
  if (block.label && parts[0]) parts[0] = { ...parts[0], label: block.label };
  return insertAt(removeBlocks(blocks, [id]), placeBefore(at), parts);
};

const extraKey = (name: string) => name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '_').replace(/^[^a-z]+|_+$/g, '') || 'extra';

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

  /** new words of a text that exists */
  write(id: number, value: string) {
    this.texts.push([id, value]);
  }

  /** somebody only this scene has; returns what steps call them */
  extra(name: string, look: StudioExtra['look']) {
    const cast = this.conversation.cast ?? [];
    const base = extraKey(name);
    let key = base;
    for (let n = 2; cast.some((extra) => extra.key === key); n++) key = `${base}_${n}`;
    this.conversation = { ...this.conversation, cast: [...cast, { key, name: name.trim() || key, look }] };
    return `+${key}`;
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
    case 'choose_pokemon':
      return { id, kind, asks: [], refuse: ids.text(), canCancel: true, fallen: false, chosen: [], cancelled: [], nobody: [] };
    case 'walk':
      return { id, kind, who: 'this', to: null, pace: 'walk', look: null, wait: true };
    case 'turn':
      return { id, kind, who: 'this', look: { who: 'player', away: false }, keep: false };
    case 'person':
      return { id, kind, do: 'appear', who: 'this', to: null, direction: 0, seconds: 0 };
    case 'hop':
      return { id, kind, who: 'this', times: 1, wait: true };
    case 'pose':
      return { id, kind, do: 'take', who: 'this', picture: '', direction: 0, column: 1, motion: 'still', seconds: 1, wait: true };
    case 'camera':
      return { id, kind, do: 'go', to: null, seconds: 1, soft: true, wait: true };
    case 'elsewhere':
      return { id, kind, do: 'show', to: null, seconds: 0.5, name: false };
    case 'gather':
      return { id, kind, around: { kind: 'person', who: 'this', side: 'any' }, fallen: true };
    case 'together':
      return { id, kind, blocks: [] };
  }
};

/** Labels of a conversation, for jump targets */
export const conversationLabels = (blocks: Lists): string[] => {
  const labels = new Set<string>();
  walkConversationBlocks(blocks, ({ label }) => label && labels.add(label));
  return [...labels].sort();
};
