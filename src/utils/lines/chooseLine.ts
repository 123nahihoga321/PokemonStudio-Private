import type { StudioLine, StudioLineOwner } from '@modelEntities/line';
import type { StudioCondition } from '@modelEntities/worldLogic';

// How the game chooses a line, step by step (World::Lines.candidates in 4_Systems_809_World_Lines.rb). The Why? panel uses
// this copy; custom/tests/world/lines_studio.rb plays random situations in both and fails when they differ.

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

/** What the game remembers of a speaker's lines */
export type LineMarks = {
  /** when each line was last said: absent = never */
  heard: Record<number, 'before' | 'today'>;
  /** said since the player entered the map */
  visit: number[];
  /** small talk said in the current round */
  round: number[];
  /** said last */
  last?: number;
};
export const NO_MARKS: LineMarks = { heard: {}, visit: [], round: [] };

export type NotChosen = 'empty' | 'once' | 'daily' | 'visit' | 'when' | 'must' | 'news' | 'small' | 'facts' | 'round' | 'last';
export type LineChoice = {
  /** the lines the game picks from at random (by weight); none = says nothing */
  best: StudioLine[];
  /** why every other line of the kind is not said */
  reasons: Map<number, NotChosen>;
  /** every small talk line was said this round: the round starts again (marks of this kind are forgotten) */
  newRound: boolean;
};

/** @param lines the speaker's lines of one kind */
export const chooseLine = (lines: StudioLine[], holds: (line: StudioLine) => boolean, marks: LineMarks = NO_MARKS): LineChoice => {
  const reasons = new Map<number, NotChosen>();
  const drop = (list: StudioLine[], reason: NotChosen) => list.forEach((line) => reasons.set(line.key, reason));
  const { heard, last } = marks;
  const fits = lines.filter((line) => {
    const reason: NotChosen | undefined = !isPlayable(line)
      ? 'empty'
      : line.repeat === 'once' && heard[line.key]
        ? 'once'
        : line.repeat === 'daily' && heard[line.key] === 'today'
          ? 'daily'
          : line.repeat === 'visit' && marks.visit.includes(line.key)
            ? 'visit'
            : holds(line)
              ? undefined
              : 'when';
    if (reason) reasons.set(line.key, reason);
    return !reason;
  });
  const notLast = (group: StudioLine[]) => {
    if (group.length < 2 || !group.some((line) => line.key === last)) return group;
    drop(group.filter((line) => line.key === last), 'last');
    return group.filter((line) => line.key !== last);
  };
  const firstSpecific = (group: StudioLine[], reason: NotChosen) => {
    drop(fits.filter((line) => !group.includes(line)), reason);
    const facts = Math.max(...group.map(lineFacts));
    drop(group.filter((line) => lineFacts(line) !== facts), 'facts');
    return notLast(group.filter((line) => lineFacts(line) === facts));
  };
  const done = (best: StudioLine[], newRound = false): LineChoice => ({ best, reasons, newRound });
  if (!fits.length) return done([]);

  const must = fits.filter((line) => line.role === 'must');
  if (must.length) return done(firstSpecific(must, 'must'));
  const news = fits.filter((line) => line.role === 'news' && !heard[line.key]);
  if (news.length) return done(firstSpecific(news, 'news'));
  const small = fits.filter((line) => line.role === 'small' || line.role === 'news');
  if (!small.length) return done(notLast(fits));

  drop(fits.filter((line) => !small.includes(line)), 'small');
  const fresh = small.filter((line) => !marks.round.includes(line.key));
  if (!fresh.length) return done(notLast(small), true);
  drop(small.filter((line) => !fresh.includes(line)), 'round');
  return done(notLast(fresh));
};

/** The marks after a line of this kind was said */
export const afterSaying = (marks: LineMarks, kindKeys: number[], choice: LineChoice, said: StudioLine): LineMarks => {
  const round = choice.newRound ? marks.round.filter((key) => !kindKeys.includes(key)) : marks.round;
  return {
    heard: { ...marks.heard, [said.key]: 'today' },
    visit: [...marks.visit, said.key],
    round: [...round, said.key],
    last: said.key,
  };
};
