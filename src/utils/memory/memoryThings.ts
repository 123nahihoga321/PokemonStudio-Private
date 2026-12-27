import type { StudioMemoryKey, StudioMemoryQuestion } from '@modelEntities/worldLogic';
import type { WorldLogicData } from '@components/worldLogic/worldLogicData';

// The things the game remembers by itself (Habitat H1), in the author's words. Every question about the past is one of
// these, with who or what it was about and sometimes a detail. Keys: World::Memory in the PSDK fork.

export type MemorySubject = 'character' | 'type' | 'speaker' | 'line' | 'scene' | 'map' | 'place' | 'trainer' | 'item' | 'creature' | 'quest' | 'meter' | 'fact' | 'none';
export type MemoryDetail = 'period' | 'item' | 'giver' | 'option' | 'stage' | 'ending' | 'objective' | 'band' | 'listener';
export type MemoryThing = {
  signal: string;
  /** in the list */
  label: string;
  /** past tense, before the subject: "talked to" */
  verb: string;
  /** when no subject is picked: "talked to anyone" */
  anyone: string;
  subject: MemorySubject;
  detail?: MemoryDetail;
};

const thing = (signal: string, label: string, verb: string, anyone: string, subject: MemorySubject, detail?: MemoryDetail): MemoryThing => ({ signal, label, verb, anyone, subject, detail });

export const MEMORY_THINGS: MemoryThing[] = [
  thing('character.talked', 'Talked to', 'talked to', 'talked to any character', 'character', 'period'),
  thing('type.talked', 'Talked to a kind of person', 'talked to a', 'talked to any background person', 'type', 'period'),
  thing('line.heard', 'Heard the line', 'heard', 'heard any line', 'line'),
  thing('choice.made', 'Chose in a conversation', 'chose in', 'chose something in a conversation', 'scene', 'option'),
  thing('item.given', 'Gave an item to', 'gave something to', 'gave an item to anyone', 'speaker', 'item'),
  thing('item.obtained', 'Received the item', 'received', 'received any item', 'item', 'giver'),
  thing('item.lost', 'Lost or used up the item', 'lost', 'lost any item', 'item'),
  thing('map.entered', 'Visited the map', 'visited', 'entered any map', 'map', 'period'),
  thing('place.entered', 'Visited the spot or area', 'visited', 'visited any named spot or area', 'place', 'period'),
  thing('battle.won', 'Beat the trainer', 'beat', 'won any battle', 'trainer'),
  thing('battle.lost', 'Lost to the trainer', 'lost to', 'lost any battle', 'trainer'),
  thing('pokemon.caught', 'Caught', 'caught', 'caught any Pokémon', 'creature'),
  thing('pokemon.seen', 'Saw in battle', 'saw', 'saw any Pokémon', 'creature'),
  thing('pokemon.defeated', 'Defeated', 'defeated', 'defeated any Pokémon', 'creature'),
  thing('egg.obtained', 'Got an egg', 'got an egg', 'got an egg', 'none'),
  thing('egg.hatched', 'Hatched', 'hatched', 'hatched any egg', 'creature'),
  thing('quest.started', 'Started the quest', 'started quest', 'started any quest', 'quest'),
  thing('quest.stage', 'Reached a stage of', 'moved on in quest', 'moved on in any quest', 'quest', 'stage'),
  thing('quest.objective', 'Did an objective of', 'did an objective of quest', 'did any quest objective', 'quest', 'objective'),
  thing('quest.finished', 'Finished the quest', 'finished quest', 'finished any quest', 'quest', 'ending'),
  thing('quest.failed', 'Failed the quest', 'failed quest', 'failed any quest', 'quest'),
  thing('meter.band', 'Saw a meter reach a new band', 'saw a new band of', 'saw any meter reach a new band', 'meter', 'band'),
  thing('fact.learned', 'Learned the fact', 'learned of', 'learned any fact', 'fact', 'giver'),
  thing('fact.told', 'Told someone the fact', 'told someone of', 'told anyone a fact', 'fact', 'listener'),
  thing('quest.rewarded', 'Got the rewards of', 'got the rewards of quest', 'got the rewards of any quest', 'quest'),
];
export const memoryThing = (signal: string) => MEMORY_THINGS.find((entry) => entry.signal === signal);

/** Recorded on arrival, so the first visit already counts while it lasts; everything else is recorded when it is over */
export const ON_ARRIVAL = ['map.entered', 'place.entered'];
/**
 * "For the first time" only means something for what is happening now: this talk, this visit. For anything else the game
 * reads it as "never" (a battle won earlier can't be happening during a talk), which is never what an author means.
 */
export const FIRST_TIME_THINGS = ['character.talked', 'type.talked', ...ON_ARRIVAL];
export const firstTimeFits = (signal: string) => FIRST_TIME_THINGS.includes(signal);

/** Same key as the game: "signal", "signal:subject", "signal:subject:detail" */
export const memoryKey = ({ signal, subject, detail }: StudioMemoryKey) => (subject ? `${signal}:${subject}${detail ? `:${detail}` : ''}` : signal);

const PERIOD_WORDS: Record<string, string> = { morning: 'in the morning', day: 'during the day', evening: 'in the evening', night: 'at night' };
export const periodWords = (period: string) => PERIOD_WORDS[period] ?? period;

const quoted = (text: string) => {
  const line = text.split('\n')[0].trim();
  return `“${line.length > 40 ? `${line.slice(0, 38)}…` : line}”`;
};

const subjectName = (kind: MemorySubject, subject: string, data: WorldLogicData): string => {
  switch (kind) {
    case 'character':
    case 'speaker':
      return data.speakerName(subject);
    case 'type':
      return data.speakerName(`@${subject}`);
    case 'line': {
      const [speaker, key] = splitLineSubject(subject);
      const line = data.lines(speaker).find((entry) => String(entry.key) === key);
      return `${data.speakerName(speaker)} say ${line ? quoted(line.text) : `line ${key || '?'}`}`;
    }
    case 'scene': {
      const [speaker, key] = splitLineSubject(subject);
      return key ? `${data.speakerName(speaker)}'s line ${key}` : subject;
    }
    case 'map':
      return `map ${data.maps.find((map) => String(map.id) === subject)?.label ?? subject}`;
    case 'place':
      return data.places.find((place) => place.id === subject)?.label ?? subject;
    case 'quest':
      return data.questName(subject);
    case 'fact':
      return `“${data.row(Number(subject))?.name ?? `fact ${subject}`}”`;
    case 'meter': {
      const [uid, owner] = splitMeterSubject(subject);
      const row = data.row(uid);
      return `${row?.name ?? `meter ${uid}`}${owner ? ` of ${row?.entry.scope === 'character' ? data.speakerName(owner) : owner}` : ''}`;
    }
    default:
      return subject;
  }
};

/** "tomas.4" -> ["tomas", "4"]; a conversation has no dot */
export const splitLineSubject = (subject: string): [string, string] => {
  const dot = subject.lastIndexOf('.');
  return dot < 0 ? [subject, ''] : [subject.slice(0, dot), subject.slice(dot + 1)];
};

/** "12.lyra" -> [12, "lyra"], "12" -> [12, ""] */
export const splitMeterSubject = (subject: string): [number, string] => {
  const dot = subject.indexOf('.');
  return dot < 0 ? [Number(subject), ''] : [Number(subject.slice(0, dot)), subject.slice(dot + 1)];
};

/** "talked to Tomas at night" */
export const describeMemoryKey = (key: StudioMemoryKey, data: WorldLogicData): string => {
  const known = memoryThing(key.signal);
  const { subject, detail } = key;
  if (!known) return `${key.signal}${subject ? ` ${subject}` : ''}${detail ? ` ${detail}` : ''} happened`;
  if (!subject) return known.anyone;
  const name = subjectName(known.subject, subject, data);
  if (!detail) return `${known.verb} ${name}`;
  switch (known.detail) {
    case 'period':
      return `${known.verb} ${name} ${periodWords(detail)}`;
    case 'item':
      return `gave ${detail} to ${name}`;
    case 'giver':
      return `${known.verb} ${name} from ${data.speakerName(detail)}`;
    case 'listener':
      return `told ${data.speakerName(detail)} of ${name}`;
    case 'option':
      return `chose ${quoted(data.options(subject).find((option) => option.id === detail)?.text ?? `option ${detail}`)} in ${name}`;
    case 'stage':
      return `reached stage ${detail} of quest ${name}`;
    case 'ending':
      return `finished quest ${name} with ending ${detail}`;
    case 'objective':
      return `did objective ${detail} of quest ${name}`;
    case 'band': {
      const row = data.row(splitMeterSubject(subject)[0]);
      return `saw ${name} reach ${(row && data.bands(row.entry).find(({ key }) => key === detail)?.name) ?? detail}`;
    }
    default:
      return `${known.verb} ${name} ${detail}`;
  }
};

/** "talked to Tomas at least 3 times today" */
export const describeMemory = (question: StudioMemoryQuestion, data: WorldLogicData): string => {
  const what = describeMemoryKey(question, data);
  const count = question.count ?? 1;
  const times = `${count} time${count === 1 ? '' : 's'}`;
  const { window } = question;
  const when = !window
    ? ''
    : 'since' in window
      ? ` since the player ${describeMemoryKey(window.since, data)}`
      : window.days <= 0
        ? ' today'
        : ` in the last ${window.days} day${window.days === 1 ? '' : 's'}`;
  switch (question.op ?? 'ge') {
    case 'never':
      return `never ${what}${when}`;
    case 'first':
      return firstTimeFits(question.signal) ? `this is the first time the player ${what}${when}` : `never ${what}${when} (“for the first time” only fits talks and visits)`;
    case 'eq':
      return `${what} exactly ${times}${when}`;
    case 'lt':
      return `${what} fewer than ${times}${when}`;
    default:
      return `${what}${count > 1 ? ` at least ${times}` : ''}${when}`;
  }
};
