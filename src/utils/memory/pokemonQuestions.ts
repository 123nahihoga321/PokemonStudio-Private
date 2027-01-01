import type { StudioCondition, StudioConditionLeaf, StudioEffect, StudioMomentFor } from '@modelEntities/worldLogic';
import { isBandOp, NO_ENTRY } from '@modelEntities/worldLogic';
import { OWN_CHOSEN } from '@modelEntities/ownPokemon';
import { canBeNot, namedUid, POKEMON_WHO, type StudioPokemonPlace, type StudioLivedKind, type StudioPokemonAsk, type StudioPokemonAskKind, type StudioPokemonCount, type StudioPokemonHealth, type StudioPokemonWho, type MET_STATES, type MET_WAYS } from '@modelEntities/pokemonAsk';
import type { WorldLogicData } from '@components/worldLogic/worldLogicData';
import { expandCondition, type EntryLookup } from './situations';

// The question "A Pokémon…" (P1.2) in words and as a fact of "As if", and "the chosen one": the Pokémon a When found.

export type PokemonLeaf = Extract<StudioConditionLeaf, { kind: 'pokemon' }>;
export type PokemonQuestion = { who: StudioPokemonWho; asks: StudioPokemonAsk[] };

/** What is asked, also by a question that was saved before P1.2 ("this species is in the party") */
export const questionOf = ({ who, asks, pokemon, form }: PokemonLeaf): PokemonQuestion => ({ who: who ?? 'one', asks: asks ?? [{ ask: 'species', pokemon: pokemon ?? '', ...(form !== undefined && { form }) }] });

/** "Is this species in the party?", the simplest form */
const onlySpecies = ({ who, asks }: PokemonQuestion) => {
  const [first] = asks;
  return who === 'one' && asks.length === 1 && first.ask === 'species' && !first.family && !first.no ? first : undefined;
};

const ordered = (ask: StudioPokemonAsk) => Object.fromEntries(Object.entries(ask).filter(([key, value]) => value !== undefined && !((key === 'no' || key === 'family') && !value) && !(key === 'who' && !value)).sort(([a], [b]) => (a === 'ask' ? -1 : b === 'ask' ? 1 : a.localeCompare(b))));
/** The same text for the same question: two of them are one fact */
export const pokemonFactId = (leaf: PokemonLeaf) => {
  const question = questionOf(leaf);
  const species = onlySpecies(question);
  return species ? `pokemon:${species.pokemon}:${species.form ?? ''}` : `asked:${JSON.stringify({ kind: 'pokemon', who: question.who, asks: question.asks.map(ordered) })}`;
};

// ---- in words --------------------------------------------------------------------------------------------------------------------

export const WHO_LABELS: Record<(typeof POKEMON_WHO)[number], string> = { one: 'one in the party', first: 'the first in the party', all: 'everybody in the party', chosen: 'the chosen one' };
/** Who is meant, in words: “Growlithe” for a name in the story (P1.3) */
export const whoWords = (who: StudioPokemonWho | StudioMomentFor | undefined, data: Pick<WorldLogicData, 'row'>): string => {
  const name = namedUid(who);
  if (name !== undefined) return name === NO_ENTRY ? '?' : `“${data.row(name)?.name ?? 'a name that is gone'}”`;
  return who === 'party' ? WHO_LABELS.all : WHO_LABELS[(who ?? 'chosen') as (typeof POKEMON_WHO)[number]];
};
export const PLACE_LABELS: Record<StudioPokemonPlace, string> = { party: 'in the party', box: 'in a box', daycare: 'at the daycare', away: 'away (it can come back)', gone: 'gone for good', nobody: 'nobody yet: no Pokémon was given the name' };
const PLACE_WORDS: Record<StudioPokemonPlace, string> = { ...PLACE_LABELS, away: 'away', nobody: 'nobody yet' };
export const HEALTH_LABELS: Record<StudioPokemonHealth, string> = { unhurt: 'not hurt (half of its health or more)', hurt: 'hurt (under half)', badly: 'badly hurt (under a third)', fallen: 'fallen' };
const HEALTH_WORDS: Record<StudioPokemonHealth, string> = { unhurt: 'not hurt', hurt: 'hurt', badly: 'badly hurt', fallen: 'fallen' };
export const MET_LABELS: Record<(typeof MET_WAYS)[number], string> = { caught: 'caught', hatched: 'hatched from an egg', given: 'given by somebody', traded: 'got by trade', joined: 'joining in another way', older: 'there before the game kept records' };
export const MET_STATE_LABELS: Record<(typeof MET_STATES)[number], string> = { unhurt: 'not hurt', hurt: 'wounded, or worse', barely: 'barely alive' };
export const LIVED_LABELS: Record<StudioLivedKind, string> = {
  first_win: 'its first win',
  beat: 'beating…',
  fell: 'falling to…',
  stronger: 'beating a much stronger one',
  first_fall: 'its first fall',
  last: 'being the last one standing',
  evolved: 'evolving',
  back: 'coming back after a long time',
};
export const COUNT_LABELS: Record<StudioPokemonCount, string> = {
  battles: 'battles it fought in',
  turns: 'turns it fought',
  beat: 'opponents it beat',
  beat_stronger: 'stronger ones it beat',
  fell: 'times it fell',
  fell_stronger: 'times it fell to a stronger one',
  pulled_back: 'times it was pulled back badly hurt',
  held_on: 'times it stood to the end badly hurt',
  party_days: 'days it was in the party',
};
/** Which moment of the game a question is about, as the Memory page lists them */
export const NOTED_AS: Record<StudioLivedKind, string> = { first_win: 'first_win', beat: 'person', fell: 'person', stronger: 'stronger', first_fall: 'first_fall', last: 'last', evolved: 'evolved', back: 'back' };
const SIGNS: Record<string, string> = { eq: '=', ne: '≠', gt: '>', ge: '≥', lt: '<', le: '≤', is: 'is', in: 'is one of', band_is: 'is', band_ge: 'is at least', band_le: 'is at most' };

const nameIn = (list: { id: string; label: string }[] | undefined, id: string) => (id ? list?.find((one) => one.id === id)?.label ?? id : '?');
/** Somebody a Pokémon fought or came from: a character, a kind of background people, or "trainer:symbol" */
export const personName = (who: string, data: WorldLogicData) => (who.startsWith('trainer:') ? data.trainerName(who.slice(8)) : data.speakerName(who));

const describeState = ({ uid, op, value }: Extract<StudioPokemonAsk, { ask: 'state' }>, data: WorldLogicData) => {
  const row = data.row(uid);
  const name = `“${row?.name ?? (uid === NO_ENTRY ? '?' : 'something that is gone')}”`;
  if (isBandOp(op)) return `${name} ${SIGNS[op]} ${(row && data.bands(row.entry).find(({ key }) => key === value)?.name) ?? '(a band that is gone)'}`;
  return op === 'is' ? `${name} is ${value === true ? 'on' : 'off'}` : `${name} ${SIGNS[op]} ${Array.isArray(value) ? value.join('/') : String(value)}`;
};
export const describeAsk = (ask: StudioPokemonAsk, data: WorldLogicData): string => {
  const said = (yes: string, no: string) => ('no' in ask && ask.no ? no : yes);
  switch (ask.ask) {
    case 'species':
      return `${said('is', 'is not')} ${nameIn(data.creatureOptions, ask.pokemon)}${ask.form !== undefined && !ask.family ? ` (form ${ask.form})` : ''}${ask.family ? ' or what it evolves into' : ''}`;
    case 'type':
      return `${said('is', 'is not')} of the type ${nameIn(data.typeOptions, ask.type)}`;
    case 'level':
      return `has level ${SIGNS[ask.op]} ${ask.value}`;
    case 'move':
      return `${said('knows', 'does not know')} ${nameIn(data.moveOptions, ask.move)}`;
    case 'item':
      return ask.item ? `${said('holds', 'does not hold')} ${data.itemName(ask.item)}` : said('holds something', 'holds nothing');
    case 'health':
      return `${said('is', 'is not')} ${HEALTH_WORDS[ask.is]}`;
    case 'friendship':
      return `has friendship ${SIGNS[ask.op]} ${ask.value}`;
    case 'met':
      return ask.how === 'joined' ? said('joined in another way', 'did not join in another way') : `${said('was', 'was not')} ${MET_LABELS[ask.how]}`;
    case 'met_at':
      return `${said('joined', 'did not join')} at ${nameIn(data.zoneOptions, ask.place)}`;
    case 'met_from':
      return `${said('came', 'did not come')} from ${ask.who ? personName(ask.who, data) : '?'}`;
    case 'met_state':
      return `${said('was', 'was not')} ${MET_STATE_LABELS[ask.is]} when it was caught`;
    case 'lived': {
      if (typeof ask.moment === 'number') return `${said('lived through', 'did not live through')} “${ask.moment === NO_ENTRY ? '?' : data.row(ask.moment)?.name ?? 'a moment that is gone'}”`;
      const who = ask.who ? personName(ask.who, data) : 'somebody who matters';
      if (ask.moment === 'beat') return `${said('beat', 'never beat')} ${who}`;
      if (ask.moment === 'fell') return `${said('fell', 'never fell')} to ${who}`;
      return `${said('lived through', 'did not live through')} ${LIVED_LABELS[ask.moment]}`;
    }
    case 'used':
      return `${COUNT_LABELS[ask.count]} ${SIGNS[ask.op]} ${ask.value}`;
    case 'days':
      return `is with the player ${SIGNS[ask.op]} ${ask.value} days`;
    case 'state':
      return describeState(ask, data);
    case 'where':
      return `${said('is', 'is not')} ${PLACE_WORDS[ask.is]}`;
  }
};

/** "one in the party is Magikarp and was barely alive when it was caught" */
export const describePokemon = (leaf: PokemonLeaf, data: WorldLogicData): string => {
  const { who, asks } = questionOf(leaf);
  return `${whoWords(who, data)} ${asks.length ? asks.map((ask) => describeAsk(ask, data)).join(' and ') : 'is there'}`;
};
/** A question of before stays as short as it was */
export const speciesAsked = (leaf: PokemonLeaf) => onlySpecies(questionOf(leaf));

// ---- making and checking ---------------------------------------------------------------------------------------------------------------

export const newAsk = (ask: StudioPokemonAskKind): StudioPokemonAsk => {
  switch (ask) {
    case 'species':
      return { ask, pokemon: '' };
    case 'type':
      return { ask, type: '' };
    case 'level':
      return { ask, op: 'ge', value: 10 };
    case 'move':
      return { ask, move: '' };
    case 'item':
      return { ask, item: '' };
    case 'health':
      return { ask, is: 'hurt' };
    case 'friendship':
      return { ask, op: 'ge', value: 100 };
    case 'met':
      return { ask, how: 'caught' };
    case 'met_at':
      return { ask, place: '' };
    case 'met_from':
      return { ask, who: '' };
    case 'met_state':
      return { ask, is: 'barely' };
    case 'lived':
      return { ask, moment: 'first_win' };
    case 'used':
      return { ask, count: 'fell', op: 'ge', value: 1 };
    case 'days':
      return { ask, op: 'ge', value: 5 };
    case 'state':
      return { ask, uid: NO_ENTRY, op: 'is', value: true };
    case 'where':
      return { ask, is: 'party' };
  }
};

const missing = (ask: StudioPokemonAsk): string | undefined => {
  if (ask.ask === 'species' && !ask.pokemon) return 'pick a Pokémon';
  if (ask.ask === 'type' && !ask.type) return 'pick a type';
  if (ask.ask === 'move' && !ask.move) return 'pick a move';
  if (ask.ask === 'met_at' && !ask.place) return 'pick where';
  if (ask.ask === 'met_from' && !ask.who) return 'pick from whom';
  if (ask.ask === 'lived' && ask.moment === NO_ENTRY) return 'pick a moment';
  if (ask.ask === 'state' && ask.uid === NO_ENTRY) return 'pick what is kept for each Pokémon';
  return undefined;
};
/** Kinds of rows of which a Pokémon can only have one answer */
const ONE_ANSWER: StudioPokemonAskKind[] = ['met', 'met_at', 'met_from'];
/** Rows no Pokémon can meet together */
const excluded = (asks: StudioPokemonAsk[]): string | undefined => {
  const yes = asks.filter((ask) => !(canBeNot(ask) && ask.no));
  const different = (kind: StudioPokemonAskKind) => new Set(yes.filter((ask) => ask.ask === kind).map((ask) => JSON.stringify(ordered(ask)))).size > 1;
  if (different('where')) return 'no Pokémon is in two places at once';
  if (yes.some((ask) => ask.ask === 'where' && ask.is === 'nobody') && asks.length > 1) return 'while nobody has the name, nothing else is true of it';
  if (ONE_ANSWER.some(different)) return 'no Pokémon can be all of this: how, where and from whom the player got it is only one thing each';
  const species = yes.filter((ask) => ask.ask === 'species');
  if (species.filter(({ family }) => !family).length > 1 && new Set(species.map(({ pokemon }) => pokemon)).size > 1) return 'no Pokémon is of two species: for “one or the other” use a group “Any of these is true”';
  const health = new Set(yes.flatMap((ask) => (ask.ask === 'health' ? [ask.is] : [])));
  if ((health.has('unhurt') && health.size > 1) || (health.has('fallen') && health.size > 1)) return 'no Pokémon can be all of this at once';
  return undefined;
};
export const askProblems = (asks: StudioPokemonAsk[], who?: StudioPokemonWho): string[] => [...(namedUid(who) === NO_ENTRY ? ['pick a name in the story'] : []), ...asks.flatMap((ask) => missing(ask) ?? []), ...(excluded(asks) ? [excluded(asks) as string] : [])];

// ---- the chosen one ----------------------------------------------------------------------------------------------------------------------

const isPokemon = (condition: StudioCondition): condition is PokemonLeaf => 'kind' in condition && condition.kind === 'pokemon';
/** Is a Pokémon certainly found when this is true? NOT and "everybody" find nobody */
export const findsOne = (condition: StudioCondition | null, data: EntryLookup): boolean => {
  const finds = (one: StudioCondition): boolean => {
    if ('all' in one) return one.all.some(finds);
    if ('any' in one) return one.any.length > 0 && one.any.every(finds);
    return isPokemon(one) && ['one', 'first'].includes(questionOf(one).who);
  };
  return !!condition && finds(expandCondition(condition, data));
};
/** Can a Pokémon be found somewhere in this (a scene, a line…)? */
export const mayFind = (part: unknown): boolean => {
  if (Array.isArray(part)) return part.some(mayFind);
  if (!part || typeof part !== 'object') return false;
  const node = part as Record<string, unknown>;
  if (node.kind === 'situation' || node.kind === 'choose_pokemon') return true; // a situation is looked into only where it matters
  return (node.kind === 'pokemon' && ['one', 'first', undefined].includes(node.who as StudioPokemonWho | undefined)) || Object.values(node).some(mayFind);
};
/** Does a question or change ask for the chosen one? keptForEach: is this an entry kept for each Pokémon? */
export const asksForChosen = (part: unknown, keptForEach: (uid: number) => boolean): boolean => {
  if (part === OWN_CHOSEN) return true; // a step about it (P2)
  if (Array.isArray(part)) return part.some((one) => asksForChosen(one, keptForEach));
  if (!part || typeof part !== 'object') return false;
  const node = part as Record<string, unknown>;
  if ((node.kind === 'pokemon' || node.kind === 'moment' || node.kind === 'change_pokemon') && node.who === 'chosen') return true;
  if (node.type === 'pokemon' && node.pokemon === 'chosen') return true; // it says something
  if (/^(set|add|toggle)_state$/.test(String(node.kind)) && (node.owner === undefined || node.owner === 'this') && keptForEach(Number(node.uid))) return true;
  return Object.values(node).some((one) => asksForChosen(one, keptForEach));
};
export const keptForEach = (data: EntryLookup) => (uid: number) => data.row(uid)?.entry.scope === 'pokemon';
export const saysChosen = (text: string) => text.includes('{chosen');
/** Nobody talks and nothing was asked when these run, so no Pokémon is chosen */
export const nobodyIsChosen = (effects: StudioEffect[], data: EntryLookup) => asksForChosen(effects, keptForEach(data));
