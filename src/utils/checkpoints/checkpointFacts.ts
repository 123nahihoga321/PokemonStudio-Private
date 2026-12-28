import type { CheckpointStart, StudioCheckpoint, StudioCheckpointPlace } from '@modelEntities/checkpoint';
import type { StudioMemoryKey, StudioMemoryQuestion, StudioConditionLeaf } from '@modelEntities/worldLogic';
import type { StudioQuest } from '@modelEntities/quest';
import type { WorldLogicData } from '@components/worldLogic/worldLogicData';
import { collectFacts, factId, withKnowledge, type Fact, type FactValue, type Situation } from '@utils/lines/situation';

// The facts of a checkpoint are those of "As if", by the same ids: what the map view shows is what the game is started with.

const memoryOf = (key: string): StudioMemoryKey => {
  const [signal, subject, ...detail] = key.split(':');
  return { signal, ...(subject && { subject }), ...(detail.length && { detail: detail.join(':') }) };
};

/** The question a fact id stands for (the way back from factId); undefined when it is none */
export const leafOf = (id: string): StudioConditionLeaf | undefined => {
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

/** Can the game be put in a state where this holds? (not for luck, scripts, and where the player stands) */
export const canBeSet = (id: string) => !/^(chance|script|map|inside)(:|$)/.test(id);

// ---- hour and time of day go together ------------------------------------------------------------------------------------------

/** PSDK's default hours (Yuki::TJN::TIME); a game with other hours is still right: the hour decides there */
export const periodAt = (clock: string) => {
  const hour = Number(clock.split(':')[0]);
  return hour >= 22 || hour < 7 ? 'night' : hour < 11 ? 'morning' : hour < 19 ? 'day' : 'evening';
};
const MIDDLE: Record<string, string> = { morning: '09:00', day: '12:00', evening: '20:00', night: '22:00' };

/** A changed fact, and what follows from it. under: what is true where the situation says nothing (the checkpoint) */
export const withFact = (situation: Situation, id: string, value: FactValue, under: Situation = {}): Situation => {
  const next = withKnowledge(situation, id, value, under);
  if (id === 'time') next.period = periodAt(String(value));
  if (id === 'period' && (situation.time === undefined || periodAt(String(situation.time)) !== value)) next.time = MIDDLE[String(value)] ?? '12:00';
  return next;
};

// ---- a checkpoint as a situation -----------------------------------------------------------------------------------------------

const speciesOf = (checkpoint: StudioCheckpoint) => checkpoint.party ?? checkpoint.taken?.party ?? [];

/** Everything a checkpoint says is true */
export const situationOf = (checkpoint: StudioCheckpoint | undefined): Situation => {
  if (!checkpoint) return {};
  const party = checkpoint.party && Object.fromEntries(Object.keys(checkpoint.taken?.facts ?? {}).filter((id) => id.startsWith('pokemon:')).map((id) => [id, false]));
  const facts: Situation = { ...checkpoint.taken?.facts, ...party };
  speciesOf(checkpoint).forEach(({ specie, form }) => {
    facts[`pokemon:${specie}:`] = true;
    facts[`pokemon:${specie}:${Math.max(0, form)}`] = true;
  });
  return { ...facts, ...checkpoint.facts };
};

/**
 * The same for the facts a map asks about: "in the last 3 days" is worked out, and a value kept for each character is looked
 * up for whoever asks ("this")
 */
export const situationFor = (checkpoint: StudioCheckpoint | undefined, facts: Fact[], owners: (id: string) => string[]): Situation => {
  const situation = situationOf(checkpoint);
  if (!checkpoint) return situation;
  facts.forEach(({ id }) => {
    if (situation[id] !== undefined) return;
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
