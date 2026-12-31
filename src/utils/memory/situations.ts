import { asksWho, type StudioCondition, type StudioConditionLeaf } from '@modelEntities/worldLogic';
import { pokemonFactId } from './pokemonQuestions';
import { isSituation, situationWhen, type StudioWorldStateEntry } from '@modelEntities/worldState';

// Situations (H4.2): a named When. It has no value of its own, so everything that answers conditions looks at what is in it.
// Runtime: World::Conditions.situation_leaf (4_Systems_805_World.rb).

/** The condition that is never true */
const NEVER: StudioCondition = { any: [] };
/** One place of a character, as far as the question "… is at …" needs it (H3.3) */
export type KnownPlace = { when: StudioCondition; map: number; /** spots and areas its tile is in */ zones: string[] };
export type EntryLookup = {
  row: (uid: number) => { entry: StudioWorldStateEntry } | undefined;
  /** places of a character, first the one that wins; along: does anything ever let them come along with the player? undefined: there is no such character */
  placesOf?: (symbol: string) => { places: KnownPlace[]; along: boolean } | undefined;
};
type Where = Extract<StudioConditionLeaf, { kind: 'whereabouts' }>;
/** A question about the places of a character. "On the way" is not: that is a moment of its own, and so is "this person" */
export const isWhere = (condition: StudioCondition): condition is Where => 'kind' in condition && condition.kind === 'whereabouts' && condition.at !== 'way' && !!condition.who && condition.who !== 'this';
/** Somebody is where the first of their places is whose "when" holds (World::Places.active_place) */
const whereWhen = ({ who = '', at, place, map }: Where, data: EntryLookup): StudioCondition => {
  const known = data.placesOf?.(who);
  if (!known) return NEVER;
  const { places, along } = known;
  const isThere = (order: number): StudioCondition => ({ all: [places[order].when, ...places.slice(0, order).map(({ when }) => ({ not: when }))] });
  const fits = places.flatMap((one, order) => ((at === 'map' ? one.map === map : at === 'place' && one.zones.includes(place ?? '')) ? [isThere(order)] : []));
  const found: StudioCondition = at === 'nowhere' ? { all: places.map(({ when }) => ({ not: when })) } : { any: fits };
  return along ? { all: [{ not: { kind: 'with_player', who } }, found] } : found;
};
/** Every situation replaced by its own When, and every "… is at …" by what decides it; one that is gone, or leads back to itself, is never true (as in the game) */
export const expandCondition = (condition: StudioCondition, data: EntryLookup, open: (number | string)[] = []): StudioCondition => {
  if ('all' in condition) return { all: condition.all.map((child) => expandCondition(child, data, open)) };
  if ('any' in condition) return { any: condition.any.map((child) => expandCondition(child, data, open)) };
  if ('not' in condition) return { not: expandCondition(condition.not, data, open) };
  if (isWhere(condition)) return open.includes(condition.who ?? '') ? NEVER : expandCondition(whereWhen(condition, data), data, [...open, condition.who ?? '']);
  if (condition.kind !== 'situation') return condition;
  const entry = data.row(condition.uid)?.entry;
  if (!entry || !isSituation(entry) || open.includes(condition.uid)) return NEVER;
  return expandCondition(situationWhen(entry), data, [...open, condition.uid]);
};
/** Does the place of a character depend on where they are themselves, through somebody else? Who it leads back over; in the game neither is anywhere then */
export const asksBack = (symbol: string, data: EntryLookup): string | undefined => {
  const askedAbout = (condition: StudioCondition, open: number[] = []): string[] => {
    if ('all' in condition) return condition.all.flatMap((child) => askedAbout(child, open));
    if ('any' in condition) return condition.any.flatMap((child) => askedAbout(child, open));
    if ('not' in condition) return askedAbout(condition.not, open);
    if (isWhere(condition)) return [condition.who ?? ''];
    if (condition.kind !== 'situation' || open.includes(condition.uid)) return [];
    const entry = data.row(condition.uid)?.entry;
    return entry && isSituation(entry) ? askedAbout(situationWhen(entry), [...open, condition.uid]) : [];
  };
  const seen = new Set<string>();
  const leadsBack = (who: string): boolean => {
    if (who === symbol) return true;
    if (seen.has(who)) return false;
    seen.add(who);
    return (data.placesOf?.(who)?.places ?? []).some(({ when }) => askedAbout(when).some(leadsBack));
  };
  return (data.placesOf?.(symbol)?.places ?? []).flatMap(({ when }) => askedAbout(when)).find(leadsBack);
};
export const expandWhen = (condition: StudioCondition | null, data: EntryLookup) => condition && expandCondition(condition, data);

/** Does a condition lead to this situation (through others too)? Using it there would make a circle */
export const leadsTo = (condition: StudioCondition, uid: number, data: EntryLookup, seen = new Set<number>()): boolean => {
  if ('all' in condition) return condition.all.some((child) => leadsTo(child, uid, data, seen));
  if ('any' in condition) return condition.any.some((child) => leadsTo(child, uid, data, seen));
  if ('not' in condition) return leadsTo(condition.not, uid, data, seen);
  if (condition.kind !== 'situation') return false;
  if (condition.uid === uid) return true;
  if (seen.has(condition.uid)) return false;
  seen.add(condition.uid);
  const entry = data.row(condition.uid)?.entry;
  return !!entry && isSituation(entry) && leadsTo(situationWhen(entry), uid, data, seen);
};

/** Why a When cannot be a situation: it must be the same for everyone, whenever it is asked */
export const situationProblem = (condition: StudioCondition, data: EntryLookup): string | undefined => {
  if ('all' in condition || 'any' in condition) {
    for (const child of 'all' in condition ? condition.all : condition.any) {
      const problem = situationProblem(child, data);
      if (problem) return problem;
    }
    return undefined;
  }
  if ('not' in condition) return situationProblem(condition.not, data);
  if (condition.kind === 'chance') return 'Luck cannot be part of a situation: it would be true for one person and false for the next.';
  if (condition.kind === 'pokemon' && condition.who === 'chosen') return 'A situation is the same for everyone: no Pokémon is chosen there. Ask for “one in the party”, or for one by its name in the story; the one it finds is the chosen one of its Then and its scene.';
  if (condition.kind === 'fact' && asksWho(condition.ask) && (!condition.who || condition.who === 'this')) return 'A situation is the same for everyone: say which person is meant, not “this person”.';
  if (condition.kind === 'with_player' && (!condition.who || condition.who === 'this')) return 'A situation is the same for everyone: say who is with the player, not “this person”.';
  if (condition.kind === 'whereabouts' && (!condition.who || condition.who === 'this')) return 'A situation is the same for everyone: say who is meant, not “this person”.';
  if (condition.kind !== 'state' || (condition.owner !== undefined && condition.owner !== 'this')) return undefined;
  const scope = data.row(condition.uid)?.entry.scope ?? 'global';
  return scope === 'global' ? undefined : `A situation is the same for everyone: say which ${scope} is meant, not “this ${scope}”.`;
};

/** Groups with one question are that question; the order of the questions does not matter */
const canonical = (condition: StudioCondition): string => {
  if ('all' in condition || 'any' in condition) {
    const mode = 'all' in condition ? 'all' : 'any';
    const parts = ('all' in condition ? condition.all : condition.any).map(canonical).sort();
    return parts.length === 1 ? parts[0] : `${mode}(${parts.join(',')})`;
  }
  if ('not' in condition) return `not(${canonical(condition.not)})`;
  if (condition.kind === 'pokemon') return pokemonFactId(condition); // also as it was saved before P1.2
  const leaf = condition as unknown as Record<string, unknown>;
  return JSON.stringify(Object.fromEntries(Object.keys(leaf).filter((key) => leaf[key] !== undefined && !((key === 'owner' || key === 'who') && leaf[key] === 'this')).sort().map((key) => [key, leaf[key]])));
};
export const sameCondition = (a: StudioCondition, b: StudioCondition) => canonical(a) === canonical(b);

const isCondition = (node: Record<string, unknown>) => Array.isArray(node.all) || Array.isArray(node.any) || 'not' in node || typeof node.kind === 'string';

/** The same data with every When equal to `condition` replaced by the situation; undefined when there is none */
export const withSituationIn = <T,>(entity: T, condition: StudioCondition, uid: number): { entity: T; count: number } | undefined => {
  const wanted = canonical(condition);
  let count = 0;
  const visit = (node: unknown): unknown => {
    if (Array.isArray(node)) {
      const next = node.map(visit);
      return next.some((child, i) => child !== node[i]) ? next : node;
    }
    if (!node || typeof node !== 'object') return node;
    const object = node as Record<string, unknown>;
    if (isCondition(object) && canonicalOrNothing(object) === wanted) {
      count++;
      return { kind: 'situation', uid };
    }
    let changed = false;
    const next: Record<string, unknown> = {};
    Object.entries(object).forEach(([key, child]) => {
      next[key] = child && typeof child === 'object' ? visit(child) : child;
      changed ||= next[key] !== child;
    });
    return changed ? next : node;
  };
  const next = visit(entity) as T;
  return count ? { entity: next, count } : undefined;
};
/** Many things have a `kind` (jobs, effects, lines): only real conditions can be equal to one */
const canonicalOrNothing = (node: Record<string, unknown>) => {
  try {
    return canonical(node as unknown as StudioCondition);
  } catch {
    return undefined;
  }
};
