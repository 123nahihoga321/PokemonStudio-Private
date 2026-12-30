import type { StudioCharacter } from '@modelEntities/character';
import type { StudioCondition } from '@modelEntities/worldLogic';
import type { WorldLogicData } from '@components/worldLogic/worldLogicData';
import type { ProjectData } from '@src/GlobalStateProvider';
import { answerIn, collectFacts, conditionLeaves } from '@utils/lines/situation';
import { canBe } from '@utils/memory/reachable';
import { expandCondition } from '@utils/memory/situations';
import { DAY, hoursText, timeText, turnsOfDay } from './dayStrip';
import { leavesWhen, type CharacterThing, type EventThing, type PersonThing } from './mapThings';

// Problems that need the whole day (Habitat H3.2b): a place nobody is ever at, hours in which somebody is nowhere, two people on one tile. Only what is certain
// is told: what depends on the story is seen in "Everybody's day", for the moment shown there.

type Source = { projectData: ProjectData; data: WorldLogicData };
/** More combinations than this are not tried, for each place and each change of the project */
const MOST = 2000;
const ALWAYS: StudioCondition = { all: [] };
const holdsAt = (character: StudioCharacter, order: number): StudioCondition => {
  const place = character.places[order];
  const until = leavesWhen(character.behaviours, place.key);
  return { all: [place.when ?? ALWAYS, ...(until ? [{ not: until }] : [])] };
};
/** They are at this place: it holds and none before it does */
const isAt = (character: StudioCharacter, order: number): StudioCondition => ({ all: [holdsAt(character, order), ...character.places.slice(0, order).map((_, i) => ({ not: holdsAt(character, i) }))] });

const leaves = (condition: StudioCondition, data: WorldLogicData) => conditionLeaves(expandCondition(condition, data));
/** Nothing but the clock decides about it */
const byClock = (condition: StudioCondition, data: WorldLogicData) => leaves(condition, data).every(({ kind }) => kind === 'time' || kind === 'period' || kind === 'weekday');
/** Hours at which something that only depends on the clock is true, in words; undefined when it is another day each day of the week */
const hoursOfDay = (condition: StudioCondition, { data, projectData }: Source): string | undefined => {
  if (leaves(condition, data).some(({ kind }) => kind === 'weekday')) return undefined;
  const facts = collectFacts([condition], data, projectData.quests ?? {});
  const turns = turnsOfDay([condition], data);
  const parts: { from: number; to: number }[] = [];
  turns.forEach((from, i) => {
    if (!answerIn({ time: timeText(from) }, facts, data)(condition)) return;
    const last = parts[parts.length - 1];
    if (last?.to === from) last.to = turns[i + 1] ?? DAY;
    else parts.push({ from, to: turns[i + 1] ?? DAY });
  });
  // over midnight it is one part
  if (parts.length > 1 && parts[0].from === 0 && parts[parts.length - 1].to === DAY) parts[0].from = parts.pop()?.from ?? 0;
  return parts.map(({ from, to }) => hoursText(from, to)).join(' and ');
};

export const placeDayProblems = ({ character, order }: Pick<CharacterThing, 'character' | 'order'>, source: Source, add: (text: string, level?: 'warning' | 'info') => void) => {
  const { data, projectData } = source;
  const possible = (condition: StudioCondition) => canBe(condition, data, projectData.quests ?? {}, MOST)?.possible;
  if (possible(isAt(character, order)) === false)
    add(possible(holdsAt(character, order)) === false ? 'Never here: their “when” can never be true.' : 'Never here: whenever their “when” is true, an earlier place in the list is too.');
  if (order < character.places.length - 1) return;
  const nowhere: StudioCondition = { all: character.places.map((_, i) => ({ not: holdsAt(character, i) })) };
  if (possible(nowhere) === false) return;
  const hours = byClock(nowhere, data) ? hoursOfDay(nowhere, source) : undefined;
  add(hours ? `Nowhere from ${hours}: none of their places fits then.` : 'When none of their places fits, they are nowhere.', 'info');
};

type Doer = PersonThing | EventThing | CharacterThing;
const isThere = (thing: Doer): StudioCondition => (thing.kind === 'character' ? isAt(thing.character, thing.order) : { all: [thing.placement.here ?? ALWAYS, ...[leavesWhen(thing.placement.behaviours)].flatMap((until) => (until ? [{ not: until }] : []))] });
const graphOf = (thing: Doer) => (thing.kind === 'character' ? thing.place.event : thing.placement.event);
/** Two people on one tile: when, in words ('' = always). undefined: never, or the story decides */
export const sameTime = (one: Doer, other: Doer, source: Source): string | undefined => {
  if (graphOf(one) || graphOf(other)) return undefined; // its states decide too
  const both: StudioCondition = { all: [isThere(one), isThere(other)] };
  if (!byClock(both, source.data) || canBe(both, source.data, source.projectData.quests ?? {}, MOST)?.possible !== true) return undefined;
  const hours = hoursOfDay(both, source);
  return hours === 'all day' ? '' : hours ? ` from ${hours}` : ' at some hours';
};
