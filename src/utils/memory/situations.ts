import { asksWho, type StudioCondition } from '@modelEntities/worldLogic';
import { isSituation, situationWhen, type StudioWorldStateEntry } from '@modelEntities/worldState';

// Situations (H4.2): a named When. It has no value of its own, so everything that answers conditions looks at what is in it.
// Runtime: World::Conditions.situation_leaf (4_Systems_805_World.rb).

export type EntryLookup = { row: (uid: number) => { entry: StudioWorldStateEntry } | undefined };
/** The condition that is never true */
const NEVER: StudioCondition = { any: [] };

/** Every situation replaced by its own When; one that is gone, or leads back to itself, is never true (as in the game) */
export const expandCondition = (condition: StudioCondition, data: EntryLookup, open: number[] = []): StudioCondition => {
  if ('all' in condition) return { all: condition.all.map((child) => expandCondition(child, data, open)) };
  if ('any' in condition) return { any: condition.any.map((child) => expandCondition(child, data, open)) };
  if ('not' in condition) return { not: expandCondition(condition.not, data, open) };
  if (condition.kind !== 'situation') return condition;
  const entry = data.row(condition.uid)?.entry;
  if (!entry || !isSituation(entry) || open.includes(condition.uid)) return NEVER;
  return expandCondition(situationWhen(entry), data, [...open, condition.uid]);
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
  if (condition.kind === 'fact' && asksWho(condition.ask) && (!condition.who || condition.who === 'this')) return 'A situation is the same for everyone: say which person is meant, not “this person”.';
  if (condition.kind === 'with_player' && (!condition.who || condition.who === 'this')) return 'A situation is the same for everyone: say who is with the player, not “this person”.';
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
