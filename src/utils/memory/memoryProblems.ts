import type { StudioQuest } from '@modelEntities/quest';
import { isBandOp, type StudioEffect, type StudioFactChange } from '@modelEntities/worldLogic';
import { isFact, isMoment, isNamed, isSituation, NEW_FACT, NEW_MOMENT, situationWhen, worldStateEntryProblem, type StudioStateGroup, type StudioWorldStateEntry } from '@modelEntities/worldState';
import { conditionProblems } from '@components/worldLogic/ConditionEditor';
import { effectProblems } from '@components/worldLogic/EffectEditor';
import type { WorldLogicData } from '@components/worldLogic/worldLogicData';
import { memoryReferenceProblems } from '@utils/lines/lineProblems';
import { questReferenceProblems } from '@utils/quests/questProblems';
import type { MemoryUse, QuestUsageIndex } from '@utils/quests/questUsage';
import { worldStateProblems } from '@utils/worldState/worldStateUtils';
import { asLines, MANY_TOLD, withExamples } from './pokemonMoments';
import { findsOne, nobodyIsChosen } from './pokemonQuestions';
import { canBe } from './reachable';
import { readStart } from './sceneStarts';
import { leadsTo, situationProblem } from './situations';
import { namedUid } from '@modelEntities/pokemonAsk';

export type MemoryProblem = { /** absent: about several entries */ uid?: number; text: string; level: 'warning' | 'info' };
export type MemoryProblemContext = {
  data: WorldLogicData;
  groups: Record<string, StudioStateGroup>;
  quests: Record<string, StudioQuest>;
  usage: QuestUsageIndex;
  /** full names written in texts as {state:name} */
  shownInTexts: Set<string>;
  /** a text of Memory in the default language */
  text: (id: number | null) => string;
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
  if (entry.scope !== 'character' && meter.bands.some((band) => nobodyIsTold(band.then))) add('The Then of a band is about “this person”, but nobody is talking then: say who.');
  if (entry.scope !== 'pokemon' && meter.bands.some((band) => nobodyIsChosen(band.then, data))) add('The Then of a band is about the chosen Pokémon, but none is chosen then: say “everybody” or “the first in the party”.');
  if (entry.scope === 'pokemon' && meter.daily) add('It is kept for each Pokémon: a change per day does nothing there yet.');
  meter.bands.forEach((band) => effectProblems(band.then).forEach((problem) => add(`Then of a band: ${problem}`)));
  const { daily, show } = meter;
  if (daily?.when) conditionProblems(daily.when, 'each day, only while').forEach((problem) => add(problem));
  if (daily?.way === 'toward' && ((entry.min !== undefined && daily.to < entry.min) || (entry.max !== undefined && daily.to > entry.max))) add(`Each day it moves towards ${daily.to}, which is outside its limits.`);
  if (show.see !== 'never') {
    if (show.when && show.see === 'when') conditionProblems(show.when, 'the player sees it when').forEach((problem) => add(problem));
    if (show.see === 'when' && !show.when) add('The player sees it when…: say when.');
    if (show.as === 'bar' && (entry.min === undefined || entry.max === undefined)) add('The player sees it as a bar: give it a lowest and a highest number.');
    if (show.as === 'word' && !bands.length) add('The player sees it as a word, but it has no bands to name.');
    if (show.as === 'word' && meter.bands.some((band) => band.name === null)) add('The player sees it as a word: give every band a name.');
  }
  const asked = askedBands(entry, uses, bands.map(({ key }) => key));
  const silent = asked && uses.length ? bands.filter(({ key }) => !asked.has(key)) : [];
  if (silent.length && show.see === 'never') add(`Nothing reacts to ${silent.map(({ name }) => name).join(', ')}.`, 'info');
};

/** Nobody is talking when these run, so "this person" is nobody */
const nobodyIsTold = (effects: StudioEffect[]) => effects.some((effect) => (effect.kind === 'companion' || (effect.kind === 'fact' && (effect.do === 'tell' || effect.do === 'learn'))) && (!effect.who || effect.who === 'this'));

const factProblems = (entry: StudioWorldStateEntry, uses: MemoryUse[], outside: boolean, text: (id: number | null) => string, data: WorldLogicData, add: (text: string, level?: MemoryProblem['level']) => void) => {
  const { show, heard, knownBy } = entry.fact ?? NEW_FACT;
  if (nobodyIsChosen(entry.then ?? [], data)) add('Its Then is about the chosen Pokémon, but none is chosen then: say “everybody” or “the first in the party”.');
  effectProblems(entry.then ?? []).forEach((problem) => add(problem));
  if (show.when && show.see === 'when') conditionProblems(show.when, 'the player sees it while').forEach((problem) => add(problem));
  const asked = new Set(uses.flatMap(({ what }) => (what?.kind === 'fact' && 'ask' in what ? [what.ask] : [])));
  const done = new Set(uses.flatMap(({ what }) => (what?.kind === 'fact' && 'do' in what ? [what.do] : [])));
  const learned = done.has('hear') || done.has('confirm') || done.has('refute');
  if (learned && show.see !== 'never' && !text(heard).trim()) add('The journal has no words for it yet: only its title is shown.');
  if (outside) return;
  if (!uses.length) return add('Nobody tells it, and nothing asks about it.', 'info');
  if (!learned && (show.see !== 'never' || asked.has('known') || asked.has('heard') || asked.has('from'))) add('The player never hears it: give a line the Then “A fact: the player hears it”.');
  if (asked.has('confirmed') && !done.has('confirm')) add('Something asks whether it is known to be true, but nothing confirms it.');
  if (asked.has('false') && !done.has('refute')) add('Something asks whether it is known to be false, but nothing says so.');
  if (asked.has('told') && !done.has('tell')) add('Something asks whether the player told it to someone, but they never can.');
  if (asked.has('knows') && !knownBy.length && !['hear', 'confirm', 'refute', 'tell', 'learn'].some((change) => done.has(change as StudioFactChange))) add('Something asks who knows it, but nobody ever does.');
  if (learned && show.see === 'never' && !asked.size && !entry.then?.length) add('The player learns it, but never sees it and nothing asks about it.', 'info');
  return undefined;
};

/** Something a Pokémon can remember (P1.1) */
const momentProblems = (entry: StudioWorldStateEntry, uses: MemoryUse[], outside: boolean, text: (id: number | null) => string, add: (text: string, level?: MemoryProblem['level']) => void) => {
  const { see, text: id } = entry.moment ?? NEW_MOMENT;
  const sentence = text(id).trim() || entry.label?.trim() || entry.key;
  if (see && asLines(withExamples(sentence)).length > 1) add('Its sentence is long: on the page it takes a second line.', 'info');
  const given = uses.some(({ kind }) => kind === 'changes');
  const asked = uses.some(({ kind }) => kind === 'reads');
  if (!given && !outside) add(`${asked ? 'Something asks for it, but no' : 'No'} Pokémon ever gets it: give a line or scene the Then “it will remember this”.`, asked ? 'warning' : 'info');
  else if (given && !asked && !see && !outside) add('The player does not read it, and nothing asks about it yet.', 'info');
};

/** A name in the story (P1.3) */
const namedProblems = (entry: StudioWorldStateEntry, uses: MemoryUse[], inTexts: boolean, outside: boolean, add: (text: string, level?: MemoryProblem['level']) => void) => {
  if (outside) return;
  const changes = uses.flatMap(({ what }) => (what?.kind === 'change_pokemon' && namedUid(what.who) === entry.uid ? [what.do] : []));
  const gives = ({ what }: MemoryUse) => (what?.kind === 'give_pokemon' || (what?.kind === 'change_pokemon' && what.do === 'name')) && what.name === entry.uid;
  const given = uses.some(gives);
  const meant = inTexts || uses.some((use) => !gives(use));
  if (!given) add(`${meant ? 'Something is about it, but no' : 'No'} Pokémon is ever given this name: use “Give Pokémon” or “Change a Pokémon › is called” in a Then.`, meant ? 'warning' : 'info');
  else if (!meant) add('A Pokémon gets this name, but nothing asks about it or changes it yet.', 'info');
  if (changes.includes('back') && !changes.includes('away') && !changes.includes('leave') && !entry.named?.free) add('It comes back somewhere, but nothing lets it go away.', 'info');
};

const situationProblems = (entry: StudioWorldStateEntry, { data, quests }: MemoryProblemContext, add: (text: string, level?: MemoryProblem['level']) => void) => {
  const when = situationWhen(entry);
  const problem = situationProblem(when, data);
  if (problem) add(problem);
  conditionProblems(when, 'when').forEach((text) => add(text));
  effectProblems(entry.then ?? []).forEach((text) => add(text));
  if (nobodyIsTold(entry.then ?? [])) add('Its Then is about “this person”, but nobody is talking then: say who.');
  if (!findsOne(when, data) && nobodyIsChosen(entry.then ?? [], data)) add('Its Then is about the chosen Pokémon, but its When finds none: ask “A Pokémon… › one in the party”.');
  if (leadsTo(when, entry.uid, data)) return add('It leads back to itself: there it counts as false.');
  if ('all' in when && !when.all.length) return add('It has no When, so it is always true.');
  const answers = canBe(when, data, quests);
  if (!answers) return undefined;
  if (!answers.possible) return add('It can never be true: its questions exclude each other.');
  if (answers.certain) return add('It is always true.');
  if (entry.scene && !data.conversations.includes(entry.scene)) add(`It plays the scene ${entry.scene}, which does not exist.`);
  if (answers.atStart && !(entry.scene && readStart(when).where) && (entry.then?.length || entry.scene)) add('It is already true in a new game. Its Then runs when it becomes true again after having been false.', 'info');
  return undefined;
};

/** What would not work, or does nothing, in the author's words */
export const memoryProblems = (context: MemoryProblemContext): MemoryProblem[] => {
  const { data, groups, quests, usage, shownInTexts } = context;
  const problems: MemoryProblem[] = worldStateProblems(groups).map((text) => ({ text, level: 'warning' }));
  const scripts = usage.scripts.join('\n');
  const told = data.moments.filter(({ entry }) => (entry.moment ?? NEW_MOMENT).see && usage.byUid.get(entry.uid)?.length).length;
  if (told > MANY_TOLD) problems.push({ text: `${told} moments that the player reads are given: a Pokémon that lives through more than ${MANY_TOLD} of them has less room for its own (24 lines are kept).`, level: 'info' });
  [...data.rows, ...data.situations, ...data.facts, ...data.moments, ...data.named].forEach(({ entry, fullName }) => {
    const add = (text: string, level: MemoryProblem['level'] = 'warning') => problems.push({ uid: entry.uid, text, level });
    const broken = worldStateEntryProblem(entry);
    if (broken) add(broken);
    const uses = usage.byUid.get(entry.uid) ?? [];
    meterProblems(entry, uses, data, add);
    if (isSituation(entry)) situationProblems(entry, context, add);
    if (entry.meter || entry.when || entry.fact) {
      const inside = [entry.when, entry.then, entry.meter, entry.fact];
      [...questReferenceProblems(inside, quests), ...memoryReferenceProblems(inside, data)].forEach((text) => add(text));
    }
    // RPG Maker events can teach a fact by its switch, but Studio does not see that
    if (isFact(entry)) return void factProblems(entry, uses, entry.tags.includes('rmxp') || scripts.includes(fullName) || shownInTexts.has(fullName) || uses.some((use) => !use.what), context.text, data, add);
    if (isNamed(entry)) return void namedProblems(entry, uses, shownInTexts.has(fullName) || shownInTexts.has(`named:${entry.key}`), scripts.includes(fullName), add);
    if (isMoment(entry)) return void momentProblems(entry, uses, scripts.includes(fullName), context.text, add);
    // engine switches and what came from RPG Maker are used where Studio cannot see it
    if (entry.tags.includes('engine') || entry.tags.includes('rmxp') || scripts.includes(fullName)) return;
    const read = uses.some((use) => use.kind === 'reads') || shownInTexts.has(fullName) || (entry.meter && entry.meter.show.see !== 'never');
    if (isSituation(entry)) {
      if (!read && !entry.then?.length && !entry.scene) add('No When uses it, and it has no Then.', 'info');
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
    if (text.includes('{named:')) for (const [, name] of text.matchAll(/\{named:([\w.]+)\}/g)) found.add(name.includes('.') ? name : `named:${name}`); // by its key alone
  })));
  return found;
};
