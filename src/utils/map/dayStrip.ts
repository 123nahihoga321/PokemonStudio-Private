import type { StudioCharacter } from '@modelEntities/character';
import type { StudioCharacterPlace } from '@modelEntities/characterPlace';
import type { StudioCheckpoint } from '@modelEntities/checkpoint';
import type { StudioCondition, StudioConditionLeaf } from '@modelEntities/worldLogic';
import type { WorldLogicData } from '@components/worldLogic/worldLogicData';
import type { ProjectData } from '@src/GlobalStateProvider';
import { situationFor } from '@utils/checkpoints/checkpointFacts';
import { answerIn, collectFacts, conditionLeaves, type Situation } from '@utils/lines/situation';
import { turnsOf } from '@utils/memory/reachable';
import { expandWhen } from '@utils/memory/situations';
import { withSpot } from './mapEdits';
import { activePlace, leavesWhen, withPlayer } from './mapThings';

// Somebody's day (Habitat H3.2b): where they are at every hour, worked out from the list of places they already have. Nothing of it is saved: an edge that is
// dragged changes the hours in a "when". The game decides the same with World::Places.active_place; custom/tests/world/day_studio.rb compares the two.

export const DAY = 24 * 60;
/** Edges move by a quarter of an hour */
export const QUARTER = 15;
export const minutesOf = (time: string) => {
  const [hour, minute] = time.split(':').map(Number);
  return (((hour || 0) * 60 + (minute || 0)) % DAY + DAY) % DAY;
};
/** "18:00"; the end of the day is midnight */
export const timeText = (minutes: number) => {
  const at = ((Math.round(minutes) % DAY) + DAY) % DAY;
  return `${String(Math.floor(at / 60)).padStart(2, '0')}:${String(at % 60).padStart(2, '0')}`;
};
export const hoursText = (from: number, to: number) => (from === 0 && to === DAY ? 'all day' : `${timeText(from)} to ${timeText(to)}`);

/** Part of a day, in minutes: where they are then. No place: nowhere */
export type DayBlock = { from: number; to: number; place?: StudioCharacterPlace };
export type Day = {
  blocks: DayBlock[];
  /** they come along with the player: their places do not count (H5.2) */
  along: boolean;
};

/** What decides where somebody is */
const conditionsOf = (character: StudioCharacter): (StudioCondition | null)[] => [
  withPlayer(character),
  ...character.places.flatMap((place) => [place.when, leavesWhen(character.behaviours, place.key) ?? null]),
];
const askedBy = (conditions: (StudioCondition | null)[], data: WorldLogicData): StudioConditionLeaf[] => conditions.flatMap((condition) => conditionLeaves(expandWhen(condition, data)));
/** The minutes at which an answer can change */
export const turnsOfDay = (conditions: (StudioCondition | null)[], data: WorldLogicData): number[] =>
  [...new Set([0, ...askedBy(conditions, data).flatMap((leaf) => turnsOf(leaf, data.hours).map(minutesOf))])].sort((a, b) => a - b);

export type DaySource = { projectData: ProjectData; data: WorldLogicData; checkpoint?: StudioCheckpoint; /** what is changed on top of the checkpoint ("As if") */ changes?: Situation };
/** One day of somebody, with everything but the hour as in "As if" */
export const dayOf = (character: StudioCharacter, { projectData, data, checkpoint, changes = {} }: DaySource): Day => {
  const conditions = conditionsOf(character);
  const facts = collectFacts(conditions, data, projectData.quests ?? {}, character.dbSymbol);
  const situation = { ...situationFor(checkpoint, facts, () => [character.dbSymbol], data.hours), ...changes };
  if (answerIn(situation, facts, data)(withPlayer(character))) return { blocks: [{ from: 0, to: DAY }], along: true };
  const turns = turnsOfDay(conditions, data);
  const blocks: DayBlock[] = [];
  turns.forEach((from, i) => {
    const place = activePlace(character, answerIn({ ...situation, time: timeText(from) }, facts, data));
    const to = turns[i + 1] ?? DAY;
    const last = blocks[blocks.length - 1];
    if (last && last.place?.key === place?.key) last.to = to;
    else blocks.push({ from, to, ...(place && { place }) });
  });
  return { blocks, along: false };
};
export const blockAt = (day: Day, minute: number) => day.blocks.find(({ from, to }) => minute >= from && minute < to) ?? day.blocks[0];

// ---- the hours in a "when" ----------------------------------------------------------------------------------------------------

export type Hours = { from: number; to: number };
const isTime = (condition: StudioCondition): condition is Extract<StudioConditionLeaf, { kind: 'time' }> => 'kind' in condition && condition.kind === 'time';
/** The hours of a "when" that says them once, by itself or beside other questions that all have to be true. Otherwise nobody can say what an edge would change */
export const hoursOfWhen = (when: StudioCondition | null, data: WorldLogicData): Hours | undefined => {
  if (!when) return undefined;
  const parts = 'all' in when ? when.all : [when];
  const own = parts.filter(isTime);
  if (own.length !== 1 || askedBy(parts, data).filter(({ kind }) => kind === 'time' || kind === 'period').length !== 1) return undefined;
  const [from, to] = own[0].range.split('-').map(minutesOf);
  return { from, to };
};
export const timeRange = ({ from, to }: Hours) => `${timeText(from)}-${timeText(to)}`;
const withHours = (when: StudioCondition, hours: Hours): StudioCondition => {
  if ('all' in when) return { all: when.all.map((part) => (isTime(part) ? { ...part, range: timeRange(hours) } : part)) };
  return isTime(when) ? { ...when, range: timeRange(hours) } : when;
};

/** An edit of somebody: what changes on them */
export type PlacesEdit = Pick<StudioCharacter, 'places' | 'nextPlace'>;
export const setHours = (character: StudioCharacter, key: string, hours: Hours, data: WorldLogicData): PlacesEdit => ({
  nextPlace: character.nextPlace,
  places: character.places.map((place) => (place.key === key && place.when && hoursOfWhen(place.when, data) && hours.from !== hours.to ? { ...place, when: withHours(place.when, hours) } : place)),
});

// ---- edges ---------------------------------------------------------------------------------------------------------------------

/** Between two parts of the day, also over midnight. ends, begins: the places whose hours say so (both, when one goes where the other starts) */
export type Edge = { at: number; before: number; after: number; ends?: string; begins?: string; /** how far it can go, as minutes after `at` (negative: earlier) */ least: number; most: number };
export const edgesOf = (character: StudioCharacter, { blocks, along }: Day, data: WorldLogicData): Edge[] => {
  if (along || blocks.length < 2) return [];
  return blocks.flatMap((block, after): Edge[] => {
    const before = (after || blocks.length) - 1;
    const other = blocks[before];
    if (other.place?.key === block.place?.key) return []; // over midnight they stay where they are
    const at = block.from;
    const long = (index: number, side: 'from' | 'to') => {
      // the part of the day goes on over midnight
      const { from, to, place } = blocks[index];
      const next = side === 'to' ? blocks[0] : blocks[blocks.length - 1];
      const over = (side === 'to' ? to === DAY && index : from === 0 && index === 0) && next !== blocks[index] && next.place?.key === place?.key;
      return to - from + (over ? next.to - next.from : 0);
    };
    const hours = (place: StudioCharacterPlace | undefined) => hoursOfWhen(place?.when ?? null, data);
    const ends = hours(other.place)?.to === at ? other.place?.key : undefined;
    const begins = hours(block.place)?.from === at ? block.place?.key : undefined;
    // one that comes earlier in the list keeps its hours: the other one going on longer would change nothing
    const first = (a: DayBlock, b: DayBlock) => !!a.place && !!b.place && character.places.findIndex(({ key }) => key === a.place?.key) < character.places.findIndex(({ key }) => key === b.place?.key);
    return [{
      at, before, after, ends, begins,
      least: (!ends && !begins) || (!ends && first(other, block)) ? 0 : Math.min(0, QUARTER - long(before, 'from')),
      most: (!ends && !begins) || (!begins && first(block, other)) ? 0 : Math.max(0, long(after, 'to') - QUARTER),
    }];
  });
};
export const canDrag = ({ least, most }: Edge) => least < 0 || most > 0;
/** Where an edge goes when it is dragged to a minute: a quarter of an hour, and at least one is left on either side */
export const edgeTo = (edge: Edge, minute: number) => {
  const to = Math.round(minute / QUARTER) * QUARTER;
  // the same time of day may lie before or behind it
  const by = [to - edge.at, to - edge.at - DAY, to - edge.at + DAY].map((step) => ({ step, over: Math.max(edge.least - step, step - edge.most, 0) })).sort((a, b) => a.over - b.over || Math.abs(a.step) - Math.abs(b.step))[0].step;
  return (((edge.at + Math.min(edge.most, Math.max(edge.least, by))) % DAY) + DAY) % DAY;
};
export const moveEdge = (character: StudioCharacter, edge: Edge, at: number, data: WorldLogicData): PlacesEdit => {
  const change = (current: PlacesEdit, key: string | undefined, side: 'from' | 'to'): PlacesEdit => {
    const hours = hoursOfWhen(current.places.find((place) => place.key === key)?.when ?? null, data);
    return key && hours ? setHours({ ...character, ...current }, key, { ...hours, [side]: at }, data) : current;
  };
  return change(change({ places: character.places, nextPlace: character.nextPlace }, edge.ends, 'to'), edge.begins, 'from');
};

// ---- somewhere else for some hours --------------------------------------------------------------------------------------------

const overlaps = ({ from, to }: DayBlock, hours: Hours) => (hours.from < hours.to ? from < hours.to && to > hours.from : from < hours.to || to > hours.from);
/**
 * A place for some hours. It comes before every place it takes the hours from, and not before others: what the story decides at another moment stays first
 * @param at where; everything else (what they do there) comes along when it is a copy of one of their places
 */
export const addHours = (character: StudioCharacter, day: Day, hours: Hours, at: Pick<StudioCharacterPlace, 'map' | 'x' | 'y'> & Partial<StudioCharacterPlace>): PlacesEdit & { key: string } => {
  const key = `p${character.nextPlace}`;
  const taken = day.blocks.filter((block) => overlaps(block, hours)).flatMap(({ place }) => (place ? [character.places.findIndex((other) => other.key === place.key)] : []));
  const index = taken.length ? Math.min(...taken) : character.places.length;
  const place: StudioCharacterPlace = { direction: 2, spot: '', event: '', movement: null, ...at, key, when: { kind: 'time', range: timeRange(hours) } };
  return { key, nextPlace: character.nextPlace + 1, places: [...character.places.slice(0, index), place, ...character.places.slice(index)] };
};

/** What a place is called on a strip: its spot or area, else the map when they are only once on it, else the tile */
export const placeName = (character: StudioCharacter, place: StudioCharacterPlace, projectData: ProjectData, data: WorldLogicData): string => {
  const map = Object.values(projectData.maps ?? {}).find(({ id }) => id === place.map);
  const file = map && projectData.eventPlacements?.[map.dbSymbol];
  const spot = place.spot && file?.spots.find(({ key }) => key === place.spot);
  if (spot) return spot.name || spot.key;
  const area = place.activity?.kind === 'stroll' && file?.areas.find(({ key }) => place.activity?.kind === 'stroll' && key === place.activity.area);
  if (area) return area.name || area.key;
  const { x, y } = withSpot(place, file);
  const alone = character.places.every((other) => other.map !== place.map || (other.x === place.x && other.y === place.y));
  if (alone) return data.mapName(place.map);
  return character.places.every((other) => other.map === place.map) ? `x ${x} y ${y}` : `${data.mapName(place.map)} ${x},${y}`;
};

// ---- people on one tile -------------------------------------------------------------------------------------------------------

export type Meeting = Hours & { who: string; with: string };
/** Characters who stand on the same tile at the same time, by the character: one meeting for each part of a day */
export const meetingsOf = (days: { character: StudioCharacter; day: Day }[], projectData: ProjectData): Map<string, Meeting[]> => {
  const files = new Map(Object.values(projectData.eventPlacements ?? {}).map((file) => [file.mapId, file]));
  const byTile = new Map<string, { who: string; block: DayBlock }[]>();
  days.forEach(({ character, day }) =>
    day.blocks.forEach((block) => {
      if (!block.place) return;
      const { x, y } = withSpot(block.place, files.get(block.place.map));
      const tile = `${block.place.map}:${x},${y}`;
      byTile.set(tile, [...(byTile.get(tile) ?? []), { who: character.dbSymbol, block }]);
    }),
  );
  const meetings = new Map<string, Meeting[]>();
  byTile.forEach((there) =>
    there.forEach((one) =>
      there.forEach((other) => {
        const [from, to] = [Math.max(one.block.from, other.block.from), Math.min(one.block.to, other.block.to)];
        if (one.who !== other.who && from < to) meetings.set(one.who, [...(meetings.get(one.who) ?? []), { who: one.who, with: other.who, from, to }]);
      }),
    ),
  );
  return meetings;
};
