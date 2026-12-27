import type { StudioQuest } from '@modelEntities/quest';
import { isBandOp } from '@modelEntities/worldLogic';
import { isSituation, situationWhen, worldStateEntryProblem, type StudioStateGroup, type StudioWorldStateEntry } from '@modelEntities/worldState';
import { conditionProblems } from '@components/worldLogic/ConditionEditor';
import { effectProblems } from '@components/worldLogic/EffectEditor';
import type { WorldLogicData } from '@components/worldLogic/worldLogicData';
import { memoryReferenceProblems } from '@utils/lines/lineProblems';
import { questReferenceProblems } from '@utils/quests/questProblems';
import type { MemoryUse, QuestUsageIndex } from '@utils/quests/questUsage';
import { worldStateProblems } from '@utils/worldState/worldStateUtils';
import { canBe } from './reachable';
import { leadsTo, situationProblem } from './situations';

export type MemoryProblem = { /** absent: about several entries */ uid?: number; text: string; level: 'warning' | 'info' };
export type MemoryProblemContext = {
  data: WorldLogicData;
  groups: Record<string, StudioStateGroup>;
  quests: Record<string, StudioQuest>;
  usage: QuestUsageIndex;
  /** full names written in texts as {state:name} */
  shownInTexts: Set<string>;
};

/** Bands some question or Then is about; undefined: a question about the number itself, which may mean any of them */
const askedBands = (entry: StudioWorldStateEntry, uses: MemoryUse[], order: string[]): Set<string> | undefined => {
  const asked = new Set<string>();
  for (const { kind, what } of uses) {
    if (kind !== 'reads' || !what) continue;
    if (what.kind === 'state') {
      if (!isBandOp(what.op)) return undefined;
      const at = order.indexOf(String(what.value));
      order.forEach((key, i) => (what.op === 'band_is' ? i === at : what.op === 'band_ge' ? i >= at : i <= at) && asked.add(key));
    } else if (what.kind === 'happened') {
      if (!what.detail) return undefined;
      asked.add(what.detail);
    }
  }
  entry.meter?.bands.forEach((band) => band.then.length && asked.add(band.key));
  return asked;
};

const meterProblems = (entry: StudioWorldStateEntry, uses: MemoryUse[], data: WorldLogicData, add: (text: string, level?: MemoryProblem['level']) => void) => {
  const { meter } = entry;
  if (!meter) return;
  const bands = data.bands(entry);
  bands.forEach((band, i) => {
    if (i && band.from === bands[i - 1].from) add(`${bands[i - 1].name} and ${band.name} begin at the same number: only the second one exists.`);
    if (entry.max !== undefined && band.from > entry.max) add(`${band.name} begins at ${band.from}, above the highest value: it is never reached.`);
    if (i && entry.min !== undefined && band.from <= entry.min) add(`${bands[i - 1].name} is never reached: ${band.name} already begins at the lowest value.`);
  });
  meter.bands.forEach((band) => effectProblems(band.then).forEach((problem) => add(`Then of a band: ${problem}`)));
  const { daily, show } = meter;
  if (daily?.when) conditionProblems(daily.when, 'each day, only while').forEach((problem) => add(problem));
  if (daily?.way === 'toward' && ((entry.min !== undefined && daily.to < entry.min) || (entry.max !== undefined && daily.to > entry.max))) add(`Each day it moves towards ${daily.to}, which is outside its limits.`);
  if (show.see !== 'never') {
    if (show.when && show.see === 'when') conditionProblems(show.when, 'the player sees it when').forEach((problem) => add(problem));
    if (show.see === 'when' && !show.when) add('The player sees it when…: say when.');
    if (show.as === 'word' && !bands.length) add('The player sees it as a word, but it has no bands to name.');
    if (show.as === 'word' && meter.bands.some((band) => band.name === null)) add('The player sees it as a word: give every band a name.');
  }
  const asked = askedBands(entry, uses, bands.map(({ key }) => key));
  const silent = asked && uses.length ? bands.filter(({ key }) => !asked.has(key)) : [];
  if (silent.length && show.see === 'never') add(`Nothing reacts to ${silent.map(({ name }) => name).join(', ')}.`, 'info');
};

const situationProblems = (entry: StudioWorldStateEntry, { data, quests }: MemoryProblemContext, add: (text: string, level?: MemoryProblem['level']) => void) => {
  const when = situationWhen(entry);
  const problem = situationProblem(when, data);
  if (problem) add(problem);
  conditionProblems(when, 'when').forEach((text) => add(text));
  effectProblems(entry.then ?? []).forEach((text) => add(text));
  if (leadsTo(when, entry.uid, data)) return add('It leads back to itself: there it counts as false.');
  if ('all' in when && !when.all.length) return add('It has no When, so it is always true.');
  const answers = canBe(when, data, quests);
  if (!answers) return undefined;
  if (!answers.possible) return add('It can never be true: its questions exclude each other.');
  if (answers.certain) return add('It is always true.');
  if (answers.atStart && entry.then?.length) add('It is already true in a new game. Its Then runs when it becomes true again after having been false.', 'info');
  return undefined;
};

/** What would not work, or does nothing, in the author's words */
export const memoryProblems = (context: MemoryProblemContext): MemoryProblem[] => {
  const { data, groups, quests, usage, shownInTexts } = context;
  const problems: MemoryProblem[] = worldStateProblems(groups).map((text) => ({ text, level: 'warning' }));
  const scripts = usage.scripts.join('\n');
  [...data.rows, ...data.situations].forEach(({ entry, fullName }) => {
    const add = (text: string, level: MemoryProblem['level'] = 'warning') => problems.push({ uid: entry.uid, text, level });
    const broken = worldStateEntryProblem(entry);
    if (broken) add(broken);
    const uses = usage.byUid.get(entry.uid) ?? [];
    meterProblems(entry, uses, data, add);
    if (isSituation(entry)) situationProblems(entry, context, add);
    if (entry.meter || entry.when) {
      const inside = [entry.when, entry.then, entry.meter];
      [...questReferenceProblems(inside, quests), ...memoryReferenceProblems(inside, data)].forEach((text) => add(text));
    }
    // engine switches and what came from RPG Maker are used where Studio cannot see it
    if (entry.tags.includes('engine') || entry.tags.includes('rmxp') || scripts.includes(fullName)) return;
    const read = uses.some((use) => use.kind === 'reads') || shownInTexts.has(fullName) || (entry.meter && entry.meter.show.see !== 'never');
    if (isSituation(entry)) {
      if (!read && !entry.then?.length) add('No When uses it, and it has no Then.', 'info');
      return;
    }
    const changed = uses.some((use) => use.kind === 'changes') || !!entry.meter?.daily;
    if (!read && !changed) add('Nothing asks about it or changes it.', 'info');
    else if (!read) add('It is changed, but nothing asks about it.', 'info');
    else if (!changed) add('Something asks about it, but nothing changes it.', 'info');
  });
  return problems;
};

/** Full names written in texts, e.g. "You owe {state:oars_rest.debt}" */
export const statesInTexts = (projectText: Record<number, string[][]> | undefined): Set<string> => {
  const found = new Set<string>();
  Object.values(projectText ?? {}).forEach((file) => file.forEach((row) => row.forEach((text) => {
    if (text.includes('{state:')) for (const [, name] of text.matchAll(/\{state:([\w.]+)\}/g)) found.add(name);
  })));
  return found;
};
