import type { StudioCondition, StudioConditionLeaf } from '@modelEntities/worldLogic';
import { periodAt, type DayHours } from '@modelEntities/clock';
import { asksWho, isBandOp, NO_ENTRY, WEATHERS } from '@modelEntities/worldLogic';
import type { StudioQuest } from '@modelEntities/quest';
import { bandIndex, type StudioWorldStateEntry } from '@modelEntities/worldState';
import type { WorldLogicData } from '@components/worldLogic/worldLogicData';
import { describeCondition } from '@components/world/event/commands/world/worldCommandSummary';
import { describeMemoryKey, memoryKey, ON_ARRIVAL } from '@utils/memory/memoryThings';
import { partyAnswers } from '@utils/checkpoints/partyAnswers';
import { describePokemon, pokemonFactId, questionOf, speciesAsked } from '@utils/memory/pokemonQuestions';
import { expandCondition, isWhere } from '@utils/memory/situations';

// A made-up moment of the game for the Why? panel: only the facts some line asks about, each starting as in a new game.
// Conditions are answered with the game's rules (World::Conditions in 4_Systems_805_World.rb).

export type FactValue = boolean | number | string;
/** fact id -> value; a fact that is not there has its starting value */
export type Situation = Record<string, FactValue>;
export type FactGroup = 'Quests' | 'What happened' | 'Memory' | 'What is known' | 'Now' | 'Player' | 'Luck and scripts';
export type Fact = {
  id: string;
  group: FactGroup;
  label: string;
  start: FactValue;
  /** written after the control */
  unit?: string;
  control: { type: 'yes_no' } | { type: 'number'; min?: number; max?: number; bands?: { key: string; from: number; name: string }[] } | { type: 'pick'; options: [string, string][] } | { type: 'text' } | { type: 'clock'; hours?: DayHours };
};

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const yesNo = { type: 'yes_no' } as const;

const windowId = (leaf: Extract<StudioConditionLeaf, { kind: 'happened' }>) =>
  !leaf.window ? '' : 'since' in leaf.window ? `|since ${memoryKey(leaf.window.since)}` : `|${Math.max(0, leaf.window.days)} days`;

export const factId = (leaf: StudioConditionLeaf): string => {
  switch (leaf.kind) {
    case 'state':
      return `state:${leaf.uid}:${leaf.owner === undefined ? 'this' : String(leaf.owner)}`;
    case 'situation':
      return `situation:${leaf.uid}`; // never a fact: it follows from what its own When asks (collectFacts looks inside)
    case 'fact':
      return asksWho(leaf.ask) ? `fact:${leaf.uid}:${leaf.ask}:${leaf.who || 'this'}` : `fact:${leaf.uid}`;
    case 'quest':
      return `quest:${leaf.quest}`;
    case 'objective':
      return `objective:${leaf.quest}:${leaf.key || (leaf.index ?? 0)}`;
    case 'item':
      return `item:${leaf.item}`;
    case 'pokemon':
      return pokemonFactId(leaf);
    case 'badge':
      return `badge:${leaf.region ?? 1}:${leaf.badge}`;
    case 'chance':
      return `chance:${leaf.percent}`;
    case 'script':
      return `script:${leaf.code}`;
    case 'happened':
      return `memory:${memoryKey(leaf)}${windowId(leaf)}`;
    case 'with_player':
      return `with:${leaf.who || 'this'}`;
    case 'inside':
      return `inside:${leaf.place}`;
    case 'whereabouts': // of a character: only "on the way" is a fact of its own, the rest follows from their places (expandCondition)
      return leaf.at === 'way' ? `way:${leaf.who || 'this'}` : `at:${leaf.who || 'this'}:${leaf.at}:${leaf.at === 'map' ? leaf.map ?? '' : leaf.at === 'place' ? leaf.place ?? '' : ''}`;
    case 'period':
      return 'time'; // morning or night follows from the hour (H3.2b): one fact, said either way
    default:
      return leaf.kind; // money, time, weekday, weather, map: one value for the whole situation
  }
};

/** Every question of a condition, situations as they are: expandCondition first to look inside */
export const conditionLeaves = (condition: StudioCondition | null): StudioConditionLeaf[] => {
  if (!condition) return [];
  if ('all' in condition) return condition.all.flatMap(conditionLeaves);
  if ('any' in condition) return condition.any.flatMap(conditionLeaves);
  if ('not' in condition) return conditionLeaves(condition.not);
  return [condition];
};

/** Where a quest can be, as one list: "stage:find", "ending:returned", "rewarded:returned"… */
const questPlaces = (symbol: string, data: WorldLogicData): [string, string][] => {
  const info = data.questInfo[symbol];
  const stages = info?.stages.length ? info.stages : [''];
  const endings = info?.endings.length ? info.endings : [''];
  return [
    ['locked', 'not available yet'],
    ['available', 'available, not started'],
    ...stages.map((stage): [string, string] => [`stage:${stage}`, stage ? `at stage ${stage}` : 'in progress']),
    ...endings.map((ending): [string, string] => [`ending:${ending}`, `finished${ending ? `: ${ending}` : ''}, reward not given`]),
    ...endings.map((ending): [string, string] => [`rewarded:${ending}`, `finished${ending ? `: ${ending}` : ''}, rewarded`]),
    ['failed', 'failed'],
  ];
};

const KNOWN_AS: [string, string][] = [['unknown', 'not known'], ['heard', 'heard'], ['confirmed', 'known to be true'], ['false', 'known to be false']];

/** The hour, and with it the time of day */
export const timeFact = (hours: DayHours | undefined): Fact => ({ id: 'time', group: 'Now', label: 'time', start: '12:00', control: { type: 'clock', hours } });

/** self: who "this person" is, when it is one person's lines that ask */
const describeFact = (leaf: StudioConditionLeaf, data: WorldLogicData, quests: Record<string, StudioQuest>, self?: string): Fact => {
  const id = factId(leaf);
  switch (leaf.kind) {
    case 'state': {
      const row = data.row(leaf.uid);
      const owner = leaf.owner === undefined || leaf.owner === 'this' ? '' : ` of ${row?.entry.scope === 'character' ? data.speakerName(String(leaf.owner)) : String(leaf.owner)}`;
      return { id, group: 'Memory', label: `${row?.name ?? `#${leaf.uid}`}${owner}`, start: row ? stateStart(row.entry) : false, control: row ? stateControl(row.entry, data) : yesNo };
    }
    case 'situation':
      return { id, group: 'Memory', label: describeCondition(leaf, data), start: false, control: yesNo };
    case 'fact': {
      const row = data.row(leaf.uid);
      const name = row?.name ?? (leaf.uid === NO_ENTRY ? 'a fact (not picked yet)' : 'a fact that is gone');
      if (!asksWho(leaf.ask)) return { id, group: 'What is known', label: name, start: 'unknown', control: { type: 'pick', options: KNOWN_AS } };
      const who = !leaf.who || leaf.who === 'this' ? undefined : leaf.who;
      const person = who ? data.speakerName(who) : 'this person';
      const label = leaf.ask === 'knows' ? `${person} knows: ${name}` : leaf.ask === 'told' ? `the player told ${person}: ${name}` : `${person} told the player: ${name}`;
      return { id, group: 'What is known', label, start: leaf.ask === 'knows' && !!row?.entry.fact?.knownBy.includes(who ?? self ?? ''), control: yesNo };
    }
    case 'quest': {
      const quest = quests[leaf.quest];
      const locked = !!quest?.requires?.length || !!quest?.verdia?.availableWhen;
      return { id, group: 'Quests', label: data.questName(leaf.quest), start: locked ? 'locked' : 'available', control: { type: 'pick', options: questPlaces(leaf.quest, data) } };
    }
    case 'objective':
      return { id, group: 'Quests', label: describeCondition(leaf, data), start: false, control: yesNo };
    case 'item':
      return { id, group: 'Player', label: `${leaf.item || '?'} in the bag`, start: 0, control: { type: 'number', min: 0 } };
    case 'pokemon': {
      const species = speciesAsked(leaf);
      return { id, group: 'Player', label: species ? `${species.pokemon || '?'} in the party` : describePokemon(leaf, data), start: partyAnswers(questionOf(leaf), [], data), control: yesNo }; // only “nobody has the name yet” is true at the start
    }
    case 'badge':
      return { id, group: 'Player', label: `badge ${leaf.badge}`, start: false, control: yesNo };
    case 'money':
      return { id, group: 'Player', label: 'money', start: 0, control: { type: 'number', min: 0 } };
    case 'with_player':
      return { id, group: 'Player', label: describeCondition(leaf, data), start: false, control: yesNo };
    case 'time':
    case 'period':
      return timeFact(data.hours);
    case 'weekday':
      return { id, group: 'Now', label: 'day', start: '1', control: { type: 'pick', options: DAYS.map((day, i) => [String(i), day]) } };
    case 'weather':
      return { id, group: 'Now', label: 'weather', start: '', control: { type: 'pick', options: [['', 'clear'], ...WEATHERS.map((word): [string, string] => [word, word])] } };
    case 'map':
      return { id, group: 'Now', label: 'map', start: '', control: { type: 'pick', options: [['', 'another map'], ...data.maps.map((map): [string, string] => [String(map.id), map.label])] } };
    case 'whereabouts':
    case 'inside':
      return { id, group: 'Now', label: describeCondition(leaf, data), start: false, control: yesNo };
    case 'chance':
      return { id, group: 'Luck and scripts', label: `the ${leaf.percent}% chance comes up`, start: false, control: yesNo };
    case 'script':
      return { id, group: 'Luck and scripts', label: `script is true: ${leaf.code}`, start: false, control: yesNo };
    case 'happened': {
      const { window } = leaf;
      const what = describeMemoryKey(leaf, data);
      if (window && 'days' in window && window.days > 0) return { id, group: 'What happened', label: `${what} in the last ${window.days} days`, start: 0, control: yesNo };
      const when = !window ? '' : 'since' in window ? ` since the player ${describeMemoryKey(window.since, data)} (set by hand)` : ' today';
      return { id, group: 'What happened', label: `${what}${when}`, unit: 'times', start: 0, control: { type: 'number', min: 0 } };
    }
  }
};

/** A choice is stored by its position and asked about by its word */
const stateStart = (entry: StudioWorldStateEntry): FactValue => (entry.type === 'choice' && typeof entry.default === 'number' ? entry.choices?.[entry.default] ?? '' : entry.default);
const stateControl = (entry: StudioWorldStateEntry, data: WorldLogicData): Fact['control'] => {
  if (entry.type === 'flag') return yesNo;
  if (entry.type === 'choice') return { type: 'pick', options: (entry.choices ?? []).map((choice) => [choice, choice]) };
  if (entry.type === 'text') return { type: 'text' };
  return { type: 'number', min: entry.min, max: entry.max, ...(entry.meter?.bands.length && { bands: data.bands(entry) }) };
};

const GROUPS: FactGroup[] = ['Quests', 'What happened', 'Memory', 'What is known', 'Now', 'Player', 'Luck and scripts'];
/** What the conditions ask about, each fact once, in a steady order */
export const collectFacts = (conditions: (StudioCondition | null)[], data: WorldLogicData, quests: Record<string, StudioQuest>, self?: string): Fact[] => {
  const facts = new Map<string, Fact>();
  conditions.flatMap((condition) => (condition ? conditionLeaves(expandCondition(condition, data)) : [])).forEach((leaf) => {
    // who told the player only matters once they know it
    const asked = leaf.kind === 'fact' && leaf.ask === 'from' ? [{ ...leaf, ask: 'known' as const }, leaf] : [leaf];
    asked.forEach((question) => {
      const id = factId(question);
      if (!facts.has(id)) facts.set(id, describeFact(question, data, quests, self));
    });
  });
  return [...facts.values()].sort((a, b) => GROUPS.indexOf(a.group) - GROUPS.indexOf(b.group) || a.label.localeCompare(b.label));
};

const compare = (op: string, a: FactValue, b: unknown) => {
  switch (op) {
    case 'is':
    case 'eq':
      return a === b;
    case 'ne':
      return a !== b;
    case 'gt':
      return a > (b as FactValue);
    case 'ge':
      return a >= (b as FactValue);
    case 'lt':
      return a < (b as FactValue);
    case 'le':
      return a <= (b as FactValue);
    default:
      return Array.isArray(b) && b.includes(a);
  }
};
const minutes = (clock: string) => {
  const [hours, mins] = clock.split(':').map(Number);
  return (hours || 0) * 60 + (mins || 0);
};

const questHolds = (leaf: Extract<StudioConditionLeaf, { kind: 'quest' }>, place: string) => {
  const [where, word = ''] = place.split(':');
  const finished = where === 'ending' || where === 'rewarded';
  switch (leaf.is) {
    case 'not_started':
      return where === 'locked' || where === 'available';
    case 'available':
      return where === 'available';
    case 'active':
      return where === 'stage';
    case 'at_stage':
      return where === 'stage' && word === leaf.stage;
    case 'finished':
      return finished;
    case 'ended_with':
      return finished && word === leaf.ending;
    case 'unrewarded':
      return where === 'ending';
    case 'rewarded':
      return where === 'rewarded';
    case 'failed':
      return where === 'failed';
  }
};

/** The band the value is in, against the band asked about (World::Conditions.band_test) */
const bandHolds = (leaf: Extract<StudioConditionLeaf, { kind: 'state' }>, value: FactValue, data: WorldLogicData) => {
  const entry = data.row(leaf.uid)?.entry;
  const bands = entry ? data.bands(entry) : [];
  const wanted = bands.findIndex((band) => band.key === leaf.value);
  if (wanted < 0) return false;
  const now = bandIndex(bands, Number(value));
  return leaf.op === 'band_is' ? now === wanted : leaf.op === 'band_ge' ? now >= wanted : now <= wanted;
};

const leafHolds = (leaf: StudioConditionLeaf, value: FactValue, data: WorldLogicData): boolean => {
  switch (leaf.kind) {
    case 'fact':
      if (asksWho(leaf.ask)) return !!value;
      return leaf.ask === 'known' ? !!value && value !== 'unknown' : value === leaf.ask;
    case 'state':
      return isBandOp(leaf.op) ? bandHolds(leaf, value, data) : compare(leaf.op, value, leaf.value);
    case 'quest':
      return questHolds(leaf, String(value));
    case 'item':
      return compare(leaf.op ?? 'ge', Number(value), leaf.count);
    case 'money':
      return compare(leaf.op, Number(value), leaf.value);
    case 'time': {
      const now = minutes(String(value));
      const [from, to] = leaf.range.split('-').map(minutes);
      return from <= to ? now >= from && now < to : now >= from || now < to;
    }
    case 'weekday':
      return leaf.days.includes(Number(value));
    case 'period':
      return leaf.periods.includes(periodAt(String(value), data.hours));
    case 'weather':
      return (leaf.weathers as string[]).includes(String(value));
    case 'map':
      return value !== '' && leaf.maps.includes(Number(value));
    case 'happened': {
      const times = Number(value);
      const count = leaf.count ?? 1;
      const op = leaf.op ?? 'ge';
      if (op === 'never') return times === 0;
      if (op === 'first') return times === (ON_ARRIVAL.includes(leaf.signal) ? 1 : 0);
      return op === 'eq' ? times === count : op === 'lt' ? times < count : times >= count;
    }
    default:
      return !!value;
  }
};

export type Answer = (condition: StudioCondition | null) => boolean;
/** Answers conditions in a situation */
export const answerIn = (situation: Situation, facts: Fact[], data: WorldLogicData): Answer => {
  const starts = new Map(facts.map((fact) => [fact.id, fact.start]));
  const holds: Answer = (condition) => {
    if (!condition) return true;
    if ('all' in condition) return condition.all.every(holds);
    if ('any' in condition) return condition.any.some(holds);
    if ('not' in condition) return !holds(condition.not);
    if (condition.kind === 'situation' || isWhere(condition)) return holds(expandCondition(condition, data));
    const id = factId(condition);
    if (condition.kind === 'fact' && condition.ask === 'from' && !holds({ kind: 'fact', uid: condition.uid, ask: 'known' })) return false;
    return leafHolds(condition, situation[id] ?? starts.get(id) ?? false, data);
  };
  return holds;
};

/**
 * A changed fact, with what follows from it as in the game (World::Facts): whoever told the player knows it, and so does everyone
 * the player told; nobody can have told something unknown. under: what is true where `situation` says nothing
 */
export const withKnowledge = (situation: Situation, id: string, value: FactValue, under: Situation = {}): Situation => {
  const next = { ...situation, [id]: value };
  const [, fact, ask, who] = id.match(/^(fact:\d+)(?::(from|told|knows):(.+))?$/) ?? [];
  if (!fact) return next;
  const forget = (keep?: string) => Object.keys({ ...under, ...next }).filter((other) => other.startsWith(`${fact}:from:`) && other !== keep).forEach((other) => (next[other] = false));
  if (!ask) {
    if (value === 'unknown') forget();
  } else if (value && ask !== 'knows') {
    next[`${fact}:knows:${who}`] = true;
    if (ask === 'from') {
      forget(id);
      if ((next[fact] ?? under[fact] ?? 'unknown') === 'unknown') next[fact] = 'heard';
    }
  } else if (!value && ask === 'knows') {
    ['from', 'told'].forEach((other) => (next[`${fact}:${other}:${who}`] ?? under[`${fact}:${other}:${who}`]) && (next[`${fact}:${other}:${who}`] = false));
  }
  return next;
};

/** The questions that make a condition false, in words */
export const whyFalse = (condition: StudioCondition | null, holds: Answer, data: WorldLogicData): string[] => {
  if (!condition || holds(condition)) return [];
  if ('all' in condition) return condition.all.flatMap((child) => whyFalse(child, holds, data));
  if ('any' in condition) return [condition.any.length ? `none of: ${condition.any.map((child) => describeCondition(child, data)).join(', ')}` : 'an empty "any" group'];
  if ('not' in condition) return [`it is true that ${describeCondition(condition.not, data)}`];
  if (condition.kind === 'situation' || isWhere(condition)) {
    const inside = whyFalse(expandCondition(condition, data), holds, data).map((reason) => reason.replace(/^not true: /, 'not: '));
    return [`not true: ${describeCondition(condition, data)}${inside.length ? ` (${inside.join('; ')})` : ''}`];
  }
  return [`not true: ${describeCondition(condition, data)}`];
};

/**
 * The situation after the player talked to someone: the memories of that talk that the lines read go up by one. Counts
 * "since" something else stay as they are: this situation does not know whether that other thing happened.
 */
export const afterTalk = (situation: Situation, facts: Fact[], speaker: string, said: number[], hours?: DayHours): Situation => {
  const type = speaker.startsWith('@');
  const talked = `${type ? 'type' : 'character'}.talked`;
  const symbol = speaker.replace(/^@/, '');
  const period = periodAt(String(situation.time ?? '12:00'), hours);
  const keys = [
    talked,
    `${talked}:${symbol}`,
    `${talked}:${symbol}:${period}`,
    ...said.flatMap((key) => ['line.heard', `line.heard:${speaker}`, `line.heard:${speaker}.${key}`]),
  ];
  const next = { ...situation };
  facts.forEach((fact) => {
    if (!fact.id.startsWith('memory:') || fact.id.includes('|since ')) return;
    const times = keys.filter((key) => fact.id === `memory:${key}` || fact.id.startsWith(`memory:${key}|`)).length;
    if (times) next[fact.id] = fact.control.type === 'yes_no' ? 1 : Number(next[fact.id] ?? fact.start) + times;
  });
  return next;
};
