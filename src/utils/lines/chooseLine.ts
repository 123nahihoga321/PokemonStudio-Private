import type { StudioLine, StudioLineImportance, StudioLineOwner } from '@modelEntities/line';
import type { StudioCondition } from '@modelEntities/worldLogic';

// How the game chooses a line, step by step (World::Lines.choose in 4_Systems_809_World_Lines.rb). The Why? panel uses this
// copy; custom/tests/world/lines_studio.rb plays the same situations in both and fails when they differ.

const RANK: Record<StudioLineImportance, number> = { important: 2, normal: 1, filler: 0 };
export const lineRank = (line: Pick<StudioLine, 'importance'>) => RANK[line.importance];

/** What a quest stage or ending adds to the line's When */
export const ownerCondition = (owner: StudioLineOwner | null): StudioCondition | null => {
  if (!owner?.quest) return null;
  return 'stage' in owner
    ? { kind: 'quest', quest: owner.quest, is: 'at_stage', stage: owner.stage }
    : { kind: 'quest', quest: owner.quest, is: 'ended_with', ending: owner.ending };
};

/** When and owner together; null = always */
export const lineCondition = (line: Pick<StudioLine, 'when' | 'owner'>): StudioCondition | null => {
  const owner = ownerCondition(line.owner);
  return owner && line.when ? { all: [owner, line.when] } : owner ?? line.when;
};

/** Facts a condition checks: each question 1, "all" the sum, "any" its smallest branch, "not" what it wraps, chance and script nothing */
export const conditionFacts = (condition: StudioCondition | null): number => {
  if (!condition) return 0;
  if ('all' in condition) return condition.all.reduce((sum, child) => sum + conditionFacts(child), 0);
  if ('any' in condition) return condition.any.length ? Math.min(...condition.any.map(conditionFacts)) : 0;
  if ('not' in condition) return conditionFacts(condition.not);
  return condition.kind === 'chance' || condition.kind === 'script' ? 0 : 1;
};
export const lineFacts = (line: Pick<StudioLine, 'when' | 'owner'>) => conditionFacts(line.when) + (line.owner?.quest ? 1 : 0);

/** The game skips a line that has nothing to say and nothing to play */
export const isPlayable = (line: StudioLine) => line.text !== null || (!!line.scene && ('conversation' in line.scene ? line.scene.conversation !== '' : line.scene.blocks.length > 0));

/** When a line was last said: absent = never */
export type HeardMarks = Record<number, 'before' | 'today'>;
export type NotChosen = 'empty' | 'once' | 'daily' | 'when' | 'importance' | 'facts' | 'heard' | 'last';
export type LineChoice = {
  /** the lines the game picks from at random (by weight); none = says nothing */
  best: StudioLine[];
  /** why every other line is not said */
  reasons: Map<number, NotChosen>;
};

export const chooseLine = (lines: StudioLine[], holds: (line: StudioLine) => boolean, heard: HeardMarks = {}, last?: number): LineChoice => {
  const reasons = new Map<number, NotChosen>();
  const drop = (list: StudioLine[], reason: NotChosen) => list.forEach((line) => reasons.set(line.key, reason));
  let best = lines.filter((line) => {
    const reason: NotChosen | undefined = !isPlayable(line)
      ? 'empty'
      : line.repeat === 'once' && heard[line.key]
        ? 'once'
        : line.repeat === 'daily' && heard[line.key] === 'today'
          ? 'daily'
          : holds(line)
            ? undefined
            : 'when';
    if (reason) reasons.set(line.key, reason);
    return !reason;
  });
  const keep = (test: (line: StudioLine) => boolean, reason: NotChosen) => {
    drop(best.filter((line) => !test(line)), reason);
    best = best.filter(test);
  };
  if (!best.length) return { best, reasons };
  const rank = Math.max(...best.map(lineRank));
  keep((line) => lineRank(line) === rank, 'importance');
  const facts = Math.max(...best.map(lineFacts));
  keep((line) => lineFacts(line) === facts, 'facts');
  if (best.some((line) => !heard[line.key])) keep((line) => !heard[line.key], 'heard');
  if (best.length > 1 && last !== undefined) keep((line) => line.key !== last, 'last');
  return { best, reasons };
};
