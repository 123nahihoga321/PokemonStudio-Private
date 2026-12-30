import { NEW_CLOCK, type DayHours } from '@modelEntities/clock';
import { isBandOp, PERIODS, type StudioCondition, type StudioConditionLeaf } from '@modelEntities/worldLogic';
import type { StudioQuest } from '@modelEntities/quest';
import type { WorldLogicData } from '@components/worldLogic/worldLogicData';
import { answerIn, collectFacts, conditionLeaves, factId, type Fact, type FactValue } from '@utils/lines/situation';
import { expandCondition } from './situations';

/** More combinations than this are not tried: then nothing is claimed */
const MOST = 20_000;

/** The times at which the answer to a question about the clock can change ("18:00") */
export const turnsOf = (leaf: StudioConditionLeaf, hours: DayHours = NEW_CLOCK): string[] =>
  leaf.kind === 'time' ? leaf.range.split('-') : leaf.kind === 'period' ? PERIODS.map((period) => `${String(hours[period] % 24).padStart(2, '0')}:00`) : [];

/** Values of a fact at which some question's answer changes */
const interesting = (fact: Fact, condition: StudioCondition, data: WorldLogicData): FactValue[] => {
  const { control } = fact;
  if (control.type === 'yes_no') return typeof fact.start === 'number' ? [0, 1] : [false, true];
  if (control.type === 'pick') return control.options.map(([id]) => id);
  const asked = conditionLeaves(condition).filter((leaf) => factId(leaf) === fact.id);
  if (control.type === 'clock') return ['12:00', ...asked.flatMap((leaf) => turnsOf(leaf, control.hours))];
  if (control.type === 'text') return [fact.start, '\u0000', ...asked.flatMap((leaf) => (leaf.kind === 'state' ? [String(leaf.value)] : []))];
  const numbers = asked.flatMap((leaf) => {
    if (leaf.kind === 'state') return isBandOp(leaf.op) ? data.bands(data.row(leaf.uid)?.entry ?? NO_ENTRY).map((band) => band.from) : [Number(leaf.value)];
    if (leaf.kind === 'item' || leaf.kind === 'happened') return [leaf.count ?? 1];
    return leaf.kind === 'money' ? [leaf.value] : [];
  });
  const inside = (n: number) => Math.min(control.max ?? Infinity, Math.max(control.min ?? -Infinity, n));
  return [Number(fact.start), ...numbers.flatMap((n) => [n - 1, n, n + 1])].map(inside);
};
const NO_ENTRY = { meter: undefined } as Parameters<WorldLogicData['bands']>[0];

/** Can this be true at some moment, and false at another? undefined: too much to try, or luck and scripts decide */
export const canBe = (source: StudioCondition, data: WorldLogicData, quests: Record<string, StudioQuest>, most = MOST): { possible: boolean; certain: boolean; atStart: boolean } | undefined => {
  const condition = expandCondition(source, data);
  if (conditionLeaves(condition).some((leaf) => leaf.kind === 'script' || leaf.kind === 'chance')) return undefined;
  const facts = collectFacts([condition], data, quests);
  const values = facts.map((fact) => [...new Set(interesting(fact, condition, data))]);
  if (values.reduce((product, list) => product * list.length, 1) > most) return undefined;
  let possible = false;
  let certain = true;
  const situation: Record<string, FactValue> = {};
  const tryAll = (at: number) => {
    if (possible && !certain) return;
    if (at < facts.length) return values[at].forEach((value) => ((situation[facts[at].id] = value), tryAll(at + 1)));
    if (answerIn(situation, facts, data)(condition)) possible = true;
    else certain = false;
  };
  tryAll(0);
  return { possible, certain, atStart: answerIn({}, facts, data)(condition) };
};
