import { lineWordings, type StudioLine, type StudioLineOwner, type StudioLineWording } from '@modelEntities/line';
import type { StudioCondition } from '@modelEntities/worldLogic';
import { expandWhen, type EntryLookup } from '@utils/memory/situations';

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
/** A situation counts as much as its own When: giving a When a name changes no choice */
export const lineFacts = (line: Pick<StudioLine, 'when' | 'owner'>, data: EntryLookup) => conditionFacts(expandWhen(line.when, data)) + (line.owner?.quest ? 1 : 0);

/** The game skips a line that has nothing to say and nothing to play */
export const isPlayable = (line: StudioLine) => line.text !== null || (!!line.scene && ('conversation' in line.scene ? line.scene.conversation !== '' : line.scene.blocks.length > 0));

/** What the game remembers of a speaker's lines */
export type LineMarks = {
  /** when each line was last said: absent = never */
  heard: Record<number, 'before' | 'today'>;
  /** said since the player entered the map */
  visit: number[];
  /** said in the current round */
  round: number[];
  /** said last */
  last?: number;
  /** how many wordings of a line were said this time around */
  wordings?: Record<number, number>;
};
export const NO_MARKS: LineMarks = { heard: {}, visit: [], round: [] };

export type NotChosen = 'empty' | 'once' | 'daily' | 'visit' | 'when' | 'first' | 'unheard' | 'turns' | 'facts' | 'round' | 'last' | 'own';
/**
 * Lines of one kind from one speaker's file. A person placed on the map with words of their own (H2) has two: their own
 * first, then what everyone of their type says. Each keeps its own marks: news said by one sailor is heard from them all.
 */
export type LineSource = {
  lines: StudioLine[];
  holds: (line: StudioLine) => boolean;
  /** how many facts its When checks (lineFacts) */
  facts: (line: StudioLine) => number;
  marks: LineMarks;
};
export type SourceChoice = {
  /** the lines the game picks from at random (by weight), all from one source; none = says nothing */
  best: StudioLine[];
  /** source of the best lines */
  from: number;
  /** per source: why every other line of the kind is not said */
  reasons: Map<number, NotChosen>[];
  /** every line that takes turns was said this round: the round starts again (marks of this kind are forgotten, in every source) */
  newRound: boolean;
};

/** @param last the line said last by this person: its source and key */
export const chooseFrom = (sources: LineSource[], last?: { from: number; key: number }): SourceChoice => {
  const reasons = sources.map(() => new Map<number, NotChosen>());
  const drop = (from: number, list: StudioLine[], reason: NotChosen) => list.forEach((line) => reasons[from].set(line.key, reason));
  const isLast = (from: number, line: StudioLine) => last?.from === from && last.key === line.key;
  const groups = sources.map(({ lines, holds, marks }, from) => {
    const { heard } = marks;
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
      if (reason) reasons[from].set(line.key, reason);
      return !reason;
    });
    const turns = fits.filter((line) => line.priority === 'turns');
    return { fits, first: fits.filter((line) => line.priority === 'first'), unheard: turns.filter((line) => !heard[line.key]), turns };
  });
  const done = (from: number, best: StudioLine[], newRound = false): SourceChoice => ({ best, from: Math.max(from, 0), reasons, newRound });
  if (groups.every((group) => !group.fits.length)) return done(0, []);

  for (const step of ['first', 'unheard'] as const) {
    const from = groups.findIndex((group) => group[step].length);
    if (from < 0) continue;
    const group = groups[from][step];
    groups.forEach(({ fits }, at) => drop(at, at === from ? fits.filter((line) => !group.includes(line)) : fits, step));
    const factsOf = sources[from].facts;
    const facts = Math.max(...group.map(factsOf));
    drop(from, group.filter((line) => factsOf(line) !== facts), 'facts');
    const best = group.filter((line) => factsOf(line) === facts);
    if (best.length < 2 || !best.some((line) => isLast(from, line))) return done(from, best);
    drop(from, best.filter((line) => isLast(from, line)), 'last');
    return done(from, best.filter((line) => !isLast(from, line)));
  }

  // the first source that has something other than the line said last time (else that line again)
  const turns = (list: 'fits' | 'turns', newRound: boolean) => {
    const from = groups.findIndex((group, at) => group[list].some((line) => !isLast(at, line)));
    if (from < 0) return done(groups.findIndex((group) => group[list].length), groups.flatMap((group) => group[list]), newRound);
    groups.forEach((group, at) => {
      if (at !== from) drop(at, group[list], 'own');
      drop(at, group[list].filter((line) => isLast(at, line)), 'last');
    });
    return done(from, groups[from][list].filter((line) => !isLast(from, line)), newRound);
  };
  if (groups.every((group) => !group.turns.length)) return turns('fits', false);

  groups.forEach(({ fits, turns: taking }, at) => drop(at, fits.filter((line) => !taking.includes(line)), 'turns'));
  const fresh = groups.map(({ turns: taking }, at) => taking.filter((line) => !sources[at].marks.round.includes(line.key) && !isLast(at, line)));
  const from = fresh.findIndex((lines) => lines.length);
  if (from < 0) return turns('turns', true);
  groups.forEach(({ turns: taking }, at) => {
    drop(at, taking.filter((line) => !fresh[at].includes(line)), 'round');
    if (at !== from) drop(at, fresh[at], 'own');
  });
  return done(from, fresh[from]);
};

export type LineChoice = Pick<SourceChoice, 'best' | 'newRound'> & { reasons: Map<number, NotChosen> };

/** For someone whose lines are all in one file. @param lines the speaker's lines of one kind */
export const chooseLine = (lines: StudioLine[], holds: LineSource['holds'], facts: LineSource['facts'], marks: LineMarks = NO_MARKS): LineChoice => {
  const { best, reasons, newRound } = chooseFrom([{ lines, holds, facts, marks }], marks.last === undefined ? undefined : { from: 0, key: marks.last });
  return { best, reasons: reasons[0], newRound };
};

/** The marks after a line of this kind was said */
export const afterSaying = (marks: LineMarks, kindKeys: number[], choice: Pick<LineChoice, 'newRound'>, said: StudioLine): LineMarks => {
  const round = choice.newRound ? marks.round.filter((key) => !kindKeys.includes(key)) : marks.round;
  return {
    ...marks,
    heard: { ...marks.heard, [said.key]: 'today' },
    visit: [...marks.visit, said.key],
    round: [...round, said.key],
    last: said.key,
    ...(said.wordings.length && { wordings: { ...marks.wordings, [said.key]: ((marks.wordings?.[said.key] ?? 0) + 1) % (said.wordings.length + 1) } }),
  };
};

/** The wording a line is said with now (World::Lines.wording) */
export const nextWording = (line: StudioLine, marks: LineMarks): StudioLineWording | undefined => {
  const all = lineWordings(line);
  return all[(marks.wordings?.[line.key] ?? 0) % Math.max(all.length, 1)];
};
