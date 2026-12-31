import type { StudioTogetherBlock, StudioBattleBlock, StudioChoiceOption, StudioConversationBlock, StudioLineBlock } from '@modelEntities/conversation';
import { innerLists } from '@modelEntities/conversation';
import { findBlock, locate, moveBlocksTo, placeBefore, type ListRef, type Place } from './blockTree';

// What the scene page shows for a list of blocks (H4.5): words as rows, everything else as chips that share a row, the paths of a
// question, an "if" or a battle side by side. No React here: custom/tests/render/scene_rows.tsx tests it without a browser.

type Block = StudioConversationBlock;
/** One step on the page: a block, or three that are one thing to the author (dark, go to, back to normal) */
export type Step = { ids: string[]; block: Block; /** through black: seconds of each half */ through?: number };
/** What follows an answer, a condition or a battle. `path`: position in innerLists */
export type ScenePath = { path: number; title: string; /** in full, for a screen reader and as a tooltip */ name: string; hint?: string; option?: StudioChoiceOption; blocks: Block[] };
export type SceneRow =
  | { kind: 'heading'; id: string; label: string; /** the steps of its part, when it is folded */ hidden?: number }
  | { kind: 'line'; id: string; block: StudioLineBlock }
  | { kind: 'chips'; id: string; steps: Step[] }
  | { kind: 'paths'; id: string; block: Block; paths: ScenePath[] }
  /** the timeline of “at the same time”, while it or one of its parts is chosen (H5.4) */
  | { kind: 'timeline'; id: string; block: StudioTogetherBlock };

/** Seconds of "dark, go to, normal" directly behind each other, when one time fits both halves */
const throughBlack = ([dark, to, normal]: Block[]): number | undefined =>
  dark?.kind === 'screen' && dark.do === 'dark' && dark.wait && to?.kind === 'go_to' && normal?.kind === 'screen' && normal.do === 'normal' && normal.wait && dark.seconds === normal.seconds && !to.label && !normal.label
    ? dark.seconds
    : undefined;

export const stepsOf = (blocks: Block[]): Step[] => {
  const steps: Step[] = [];
  for (let i = 0; i < blocks.length; i++) {
    const through = throughBlack(blocks.slice(i, i + 3));
    if (through === undefined) steps.push({ ids: [blocks[i].id], block: blocks[i] });
    else {
      steps.push({ ids: blocks.slice(i, i + 3).map(({ id }) => id), block: blocks[i + 1], through });
      i += 2;
    }
  }
  return steps;
};
/** All blocks of the steps these blocks belong to, in order */
export const wholeSteps = (blocks: Block[], ids: string[]) => {
  const at = ids.length ? locate(blocks, ids[0]) : undefined;
  return at ? stepsOf(at.items).flatMap((step) => (step.ids.some((id) => ids.includes(id)) ? step.ids : [])) : [];
};

/** What can follow a battle, with what the author should know about it */
export const battleOutcomes = (block: StudioBattleBlock): { key: 'win' | 'lose' | 'flee'; short: string; title: string; hint?: string }[] => [
  { key: 'win', short: 'Won', title: block.with === 'wild' ? 'If the player wins or catches it' : 'If the player wins' },
  ...(block.canLose ? [{ key: 'lose' as const, short: 'Lost', title: 'If the player loses', hint: 'Their Pokémon have fainted: add the effect “Heal the party” before they walk on.' }] : []),
  ...(block.with === 'wild' && block.canFlee ? [{ key: 'flee' as const, short: 'Got away', title: 'If one of them gets away' }] : []),
];
const healsIn = (blocks: Block[]) => blocks.some((block) => (block.kind === 'effects' || block.kind === 'line') && block.effects.some((effect) => effect.kind === 'heal_party'));

export const pathsOf = (block: Block, text: (id: number) => string = () => ''): ScenePath[] => {
  switch (block.kind) {
    case 'choice':
      return block.options.map((option, path) => ({ path, title: text(option.text), name: `Answer ${path + 1}`, option, blocks: option.blocks }));
    case 'branch':
      return [
        { path: 0, title: 'If so', name: 'If it is true', blocks: block.then },
        { path: 1, title: 'Else', name: 'If it is not true', blocks: block.else },
      ];
    case 'battle':
      return battleOutcomes(block).map(({ key, short, title, hint }) => ({ path: ['win', 'lose', 'flee'].indexOf(key), title: short, name: title, hint: hint && !healsIn(block[key]) ? hint : undefined, blocks: block[key] }));
    case 'choose_pokemon':
      return [
        { path: 0, title: 'Has chosen', name: 'When a Pokémon is chosen', blocks: block.chosen },
        ...(block.canCancel ? [{ path: 1, title: 'Changed their mind', name: 'When the player changes their mind', blocks: block.cancelled }] : []),
        { path: 2, title: 'Nobody fits', name: 'When no Pokémon of the party fits', blocks: block.nobody },
      ];
    default:
      return [];
  }
};

/**
 * @param folded ids of the blocks whose part (heading) is folded
 * @param chosen the chosen step: “at the same time” is open with it
 */
export const sceneRows = (blocks: Block[], text: (id: number) => string, folded: ReadonlySet<string> = new Set(), chosen?: string): SceneRow[] => {
  const rows: SceneRow[] = [];
  let part: Extract<SceneRow, { kind: 'heading' }> | undefined;
  stepsOf(blocks).forEach((step) => {
    const { block, ids } = step;
    const [id] = ids;
    const { label } = blocks.find((first) => first.id === id) ?? block;
    if (label) {
      part = { kind: 'heading', id, label, ...(folded.has(id) && { hidden: 0 }) };
      rows.push(part);
    }
    if (part?.hidden !== undefined) return void part.hidden++;
    if (block.kind === 'line') return void rows.push({ kind: 'line', id, block });
    if (block.kind !== 'choice') {
      const last = rows[rows.length - 1];
      if (last?.kind === 'chips') last.steps.push(step);
      else rows.push({ kind: 'chips', id, steps: [step] });
    }
    if (block.kind === 'together') {
      if (chosen !== undefined && (block.id === chosen || block.blocks.some((inner) => inner.id === chosen))) rows.push({ kind: 'timeline', id, block });
    } else if (innerLists(block).length || block.kind === 'choice') rows.push({ kind: 'paths', id, block, paths: pathsOf(block, text) });
    return undefined;
  });
  return rows;
};

/** Paths side by side while each has room, else as tabs */
export const PATH_WIDTH = 180;
export const PATH_GAP = 10;
export const pathWidth = (width: number, paths: number) => Math.floor((width - PATH_GAP * (paths - 1)) / paths);
export const sideBySide = (width: number, paths: number) => paths <= 3 && pathWidth(width, paths) >= PATH_WIDTH;

/**
 * One step up or down as one reads the page: over a line or a chip, into the first path of what comes next, from path to path, and
 * out behind them. The same blocks when there is nowhere to go
 */
export const moveSteps = (blocks: Block[], ids: string[], by: -1 | 1): Block[] => {
  const first = ids.length ? locate(blocks, ids[0]) : undefined;
  if (!first || (first.list && findBlock(blocks, first.list.block)?.kind === 'together')) return blocks; // a part has a time, not a place
  const last = Math.max(...first.items.map(({ id }, i) => (ids.includes(id) ? i : -1)));
  const next = by > 0 ? stepsOf(first.items.slice(last + 1))[0] : stepsOf(first.items.slice(0, first.index)).pop();
  let place: Place | undefined;
  if (next) {
    const inside = pathsOf(next.block);
    const path = by > 0 ? inside[0] : inside[inside.length - 1];
    if (path) place = { list: { block: next.block.id, path: path.path }, after: by > 0 ? null : path.blocks[path.blocks.length - 1]?.id ?? null };
    else if (by > 0) place = { list: first.list, after: next.ids[next.ids.length - 1] };
    else place = { list: first.list, after: first.items[first.index - next.ids.length - 1]?.id ?? null };
  } else place = leaving(blocks, first.list, by);
  return place ? moveBlocksTo(blocks, ids, place) : blocks;
};

/** From the edge of a path: the next path, or outside */
const leaving = (blocks: Block[], list: ListRef, by: -1 | 1): Place | undefined => {
  const parent = list && locate(blocks, list.block);
  if (!list || !parent) return undefined;
  const paths = pathsOf(parent.items[parent.index]);
  const other = paths[paths.findIndex(({ path }) => path === list.path) + by];
  if (other) return { list: { block: list.block, path: other.path }, after: by > 0 ? null : other.blocks[other.blocks.length - 1]?.id ?? null };
  return by > 0 ? { list: parent.list, after: list.block } : placeBefore(parent);
};

/** The steps from one to another, both included: of the innermost list that has both, with everything inside them */
export const stepsBetween = (blocks: Block[], from: string, to: string): string[] => {
  /** itself, then every block around it, with the list each is in */
  const around = (id: string) => {
    const chain: { id: string; list: string; items: Block[] }[] = [];
    for (let at = locate(blocks, id), here = id; at; ) {
      chain.push({ id: here, list: at.list ? `${at.list.block}/${at.list.path}` : '', items: at.items });
      if (!at.list) break;
      here = at.list.block;
      at = locate(blocks, here);
    }
    return chain;
  };
  const [a, b] = [around(from), around(to)];
  for (const one of a) {
    const other = b.find(({ list }) => list === one.list);
    if (!other) continue;
    const [start, end] = [one.id, other.id].map((id) => one.items.findIndex((block) => block.id === id)).sort((x, y) => x - y);
    return wholeSteps(blocks, one.items.slice(start, end + 1).map(({ id }) => id));
  }
  return [];
};

/** A heading as the data keeps it ("At the quay": at_the_quay) and as it is shown */
export const headingLabel = (words: string, taken: string[] = []) => {
  const label = words.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
  let n = 1;
  while (label && taken.includes(n === 1 ? label : `${label}_${n}`)) n++;
  return n === 1 ? label : `${label}_${n}`;
};
export const headingWords = (label: string) => label.replace(/_+/g, ' ').trim().replace(/^./, (letter) => letter.toUpperCase());
