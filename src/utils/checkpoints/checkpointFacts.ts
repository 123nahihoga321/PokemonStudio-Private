import { middleOf, type DayHours } from '@modelEntities/clock';
import type { CheckpointStart, StudioCheckpoint, StudioCheckpointPlace } from '@modelEntities/checkpoint';
import { WHEREABOUTS, type StudioMemoryKey, type StudioMemoryQuestion, type StudioConditionLeaf } from '@modelEntities/worldLogic';
import type { StudioQuest } from '@modelEntities/quest';
import type { WorldLogicData } from '@components/worldLogic/worldLogicData';
import { questionOf, type PokemonLeaf } from '@utils/memory/pokemonQuestions';
import { CONDITION_LEAF_VALIDATOR } from '@modelEntities/worldLogic';
import { collectFacts, factId, withKnowledge, type Fact, type FactValue, type Situation } from '@utils/lines/situation';
import { knownParty, partyAnswers } from './partyAnswers';

// The facts of a checkpoint are those of "As if", by the same ids: what the map view shows is what the game is started with.

const memoryOf = (key: string): StudioMemoryKey => {
  const [signal, subject, ...detail] = key.split(':');
  return { signal, ...(subject && { subject }), ...(detail.length && { detail: detail.join(':') }) };
};

/** A question about a Pokémon is its own id (P1.2) */
const askedOf = (id: string): PokemonLeaf | undefined => {
  try {
    const leaf = CONDITION_LEAF_VALIDATOR.safeParse(JSON.parse(id.slice('asked:'.length))).data;
    return leaf?.kind === 'pokemon' ? leaf : undefined;
  } catch {
    return undefined;
  }
};

/** The question a fact id stands for (the way back from factId); undefined when it is none */
export const leafOf = (id: string): StudioConditionLeaf | undefined => {
  if (id.startsWith('asked:')) return askedOf(id);
  const at = id.indexOf(':');
  const kind = at < 0 ? id : id.slice(0, at);
  const rest = at < 0 ? '' : id.slice(at + 1);
  const [first, ...others] = rest.split(':');
  const second = others.join(':');
  switch (kind) {
    case 'state':
      return { kind, uid: Number(first), op: 'is', value: true, ...(second && second !== 'this' && { owner: second }) };
    case 'fact':
      return { kind, uid: Number(first), ask: (['from', 'told', 'knows'] as const).find((ask) => ask === others[0]) ?? 'known', ...(others[1] && others[1] !== 'this' && { who: others.slice(1).join(':') }) };
    case 'quest':
      return { kind, quest: rest, is: 'active' };
    case 'objective':
      return { kind, quest: first, ...(/^\d+$/.test(second) ? { index: Number(second) } : { key: second }) };
    case 'item':
      return { kind, item: rest, count: 1 };
    case 'pokemon':
      return { kind, pokemon: first, ...(second && { form: Number(second) }) };
    case 'badge':
      return { kind, badge: Number(second), region: Number(first) };
    case 'with':
      return { kind: 'with_player', ...(rest !== 'this' && { who: rest }) };
    case 'inside':
      return { kind, place: rest };
    case 'way':
      return { kind: 'whereabouts', at: 'way', ...(rest !== 'this' && { who: rest }) };
    case 'at': {
      const [at, where] = [WHEREABOUTS.find((word) => word === others[0]) ?? 'nowhere', others.slice(1).join(':')];
      return { kind: 'whereabouts', at, ...(first !== 'this' && { who: first }), ...(at === 'place' && { place: where }), ...(at === 'map' && where && { map: Number(where) }) };
    }
    case 'money':
      return { kind, op: 'ge', value: 0 };
    case 'time':
      return { kind, range: '00:00-23:59' };
    case 'period':
      return { kind, periods: [] };
    case 'weekday':
      return { kind, days: [] };
    case 'weather':
      return { kind, weathers: [] };
    case 'memory': {
      const [key, window] = rest.split('|');
      const question: StudioMemoryQuestion = { kind: 'happened', ...memoryOf(key), count: 1 };
      if (window?.startsWith('since ')) question.window = { since: memoryOf(window.slice(6)) };
      else if (window) question.window = { days: parseInt(window, 10) };
      return question;
    }
    default:
      return undefined;
  }
};

/** A value or a question about "this character", "this map", "this person" */
const THIS = /^(state:\d+|fact:\d+:\w+|with):this$/;

/** Facts by id, described for people, in a steady order. Ids nobody can read are left out */
export const describeFacts = (ids: string[], data: WorldLogicData, quests: Record<string, StudioQuest>): Fact[] => collectFacts(ids.flatMap((id) => leafOf(id) ?? []), data, quests);

/** Can the game be put in a state where this holds? (not for luck, scripts, where the player stands, and whoever is chosen in a talk) */
export const canBeSet = (id: string) => !/^(chance|script|map|inside|way|at)(:|$)/.test(id) && !(id.startsWith('asked:') && askedOf(id)?.who === 'chosen');

// ---- hour and time of day are one ----------------------------------------------------------------------------------------------

/** Checkpoints of before H3.2b, and the game, also say the time of day: the hour decides, or an hour in the middle of it */
export const oneTime = ({ period, ...facts }: Situation, hours?: DayHours): Situation => (period === undefined || facts.time !== undefined ? facts : { ...facts, time: middleOf(String(period), hours) });

// ---- a checkpoint as a situation -----------------------------------------------------------------------------------------------

const speciesOf = (checkpoint: StudioCheckpoint) => checkpoint.party ?? checkpoint.taken?.party ?? [];

/** Everything a checkpoint says is true */
export const situationOf = (checkpoint: StudioCheckpoint | undefined, hours?: DayHours): Situation => {
  if (!checkpoint) return {};
  const party = checkpoint.party && Object.fromEntries(Object.keys(checkpoint.taken?.facts ?? {}).filter((id) => id.startsWith('pokemon:')).map((id) => [id, false]));
  const facts: Situation = { ...checkpoint.taken?.facts, ...party };
  speciesOf(checkpoint).forEach(({ specie, form }) => {
    facts[`pokemon:${specie}:`] = true;
    facts[`pokemon:${specie}:${Math.max(0, form)}`] = true;
  });
  return oneTime({ ...facts, ...oneTime(checkpoint.facts, hours) }, hours);
};

/**
 * The same for the facts a map asks about: "in the last 3 days" is worked out, a value kept for each character is looked
 * up for whoever asks ("this"), and what is asked about a Pokémon is answered with the party (P1.2)
 */
export const situationFor = (checkpoint: StudioCheckpoint | undefined, facts: Fact[], owners: (id: string) => string[], data: Pick<WorldLogicData, 'hours'> | WorldLogicData): Situation => {
  const situation = situationOf(checkpoint, data.hours);
  if (!checkpoint) return situation;
  const party = facts.some(({ id }) => id.startsWith('asked:')) && 'row' in data ? knownParty(checkpoint, data) : undefined;
  facts.forEach(({ id }) => {
    if (situation[id] !== undefined) return;
    if (id.startsWith('asked:')) {
      const leaf = party && askedOf(id);
      if (leaf && 'row' in data) situation[id] = partyAnswers(questionOf(leaf), party, data);
      return;
    }
    const days = id.match(/^memory:(.+)\|(\d+) days$/);
    const ago = days && checkpoint.taken?.ago[days[1]];
    if (days && Number(days[2]) > 0 && ago !== undefined && ago !== null) situation[id] = ago < Number(days[2]) ? 1 : 0;
    if (THIS.test(id)) {
      const known = owners(id).map((owner) => situation[id.replace(/this$/, owner)]).find((value) => value !== undefined);
      if (known !== undefined) situation[id] = known;
    }
  });
  return situation;
};

/** "For this character" said for each one who asks; everything else unchanged. Leaves out what can't be set */
export const settledFacts = (situation: Situation, owners: (id: string) => string[]): Situation =>
  Object.fromEntries(
    Object.entries(situation).flatMap(([id, value]): [string, FactValue][] => {
      if (!canBeSet(id)) return [];
      const asking = THIS.test(id) ? owners(id) : [];
      return asking.length ? asking.map((owner) => [id.replace(/this$/, owner), value]) : [[id, value]];
    }),
  );

/** What the game is told: the checkpoint, with changes on top, perhaps somewhere else */
export const startOf = (checkpoint: StudioCheckpoint | undefined, changes: Situation = {}, place?: StudioCheckpointPlace): CheckpointStart => {
  const facts: Situation = { ...checkpoint?.facts, ...changes };
  // a new game starts at midnight in PSDK; "As if" starts at noon on a Monday
  if (!checkpoint?.save && facts.time === undefined && facts.period === undefined) facts.time = '12:00';
  if (!checkpoint?.save && facts.weekday === undefined) facts.weekday = '1';
  if (facts.time !== undefined) delete facts.period; // follows from the hour, by the game's own hours
  return {
    name: checkpoint?.name ?? '',
    place: place ?? checkpoint?.place ?? null,
    player: checkpoint?.player ?? { name: '', gender: '', look: '' },
    party: checkpoint?.party ?? null,
    facts: Object.fromEntries(Object.entries(facts).filter(([id]) => canBeSet(id))),
    save: checkpoint?.save ?? '',
  };
};

/** Its name, or what tells it apart */
export const checkpointTitle = (checkpoint: StudioCheckpoint, data: Pick<WorldLogicData, 'mapName'>) => {
  if (checkpoint.name.trim()) return checkpoint.name.trim();
  const place = checkpoint.place ?? checkpoint.taken?.place;
  const time = checkpoint.facts.time ?? checkpoint.taken?.facts.time;
  return [place ? data.mapName(place.map) : 'Start of the project', time, checkpoint.taken?.at && `kept ${checkpoint.taken.at}`].filter(Boolean).join(', ');
};

export { factId };
