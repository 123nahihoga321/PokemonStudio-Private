import type { DbSymbol } from '@modelEntities/dbSymbol';
import {
  computeWorldStateIds,
  defaultForType,
  FIRST_FREE_SWITCH,
  FIRST_FREE_VARIABLE,
  NEW_FACT,
  NEW_MOMENT,
  NEW_NAMED,
  ownsSwitch,
  ownsVariable,
  stateGroupNamespace,
  toWorldStateKey,
  worldStateFullName,
  type StudioStateGroup,
  type StudioWorldStateEntry,
  type StudioWorldStateIds,
  type StudioWorldStateScope,
  type StudioWorldStateType,
} from '@modelEntities/worldState';

/** One entry with its group, as lists and pickers show it */
export type WorldStateRow = {
  group: StudioStateGroup;
  entry: StudioWorldStateEntry;
  fullName: string;
  /** name for people: the label, or the full name */
  name: string;
  /** lowercase text searched by the filter box: name, tags, description */
  haystack: string;
};

/** Flat, sorted list of every entry (built once per change of the data, then filtered with a plain string search) */
export const buildWorldStateRows = (groups: Record<string, StudioStateGroup>): WorldStateRow[] => {
  const rows: WorldStateRow[] = [];
  Object.values(groups).forEach((group) => {
    group.entries.forEach((entry) => {
      const fullName = worldStateFullName(group, entry);
      rows.push({ group, entry, fullName, name: entry.label?.trim() || fullName, haystack: `${entry.label ?? ''} ${fullName} ${entry.tags.join(' ')} ${entry.description} ${group.description}`.toLowerCase() });
    });
  });
  return rows.sort((a, b) => a.name.localeCompare(b.name));
};

/** Rows matching every word of the query */
export const filterWorldStateRows = (rows: WorldStateRow[], query: string, limit = Infinity): WorldStateRow[] => {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return limit === Infinity ? rows : rows.slice(0, limit);
  const found: WorldStateRow[] = [];
  for (const row of rows) {
    if (words.every((word) => row.haystack.includes(word))) {
      found.push(row);
      if (found.length >= limit) break;
    }
  }
  return found;
};

/** Every switch / variable id already owned by an entry */
export const usedStorageIds = (groups: Record<string, StudioStateGroup>) => {
  const switches = new Set<number>();
  const variables = new Set<number>();
  Object.values(groups).forEach((group) =>
    group.entries.forEach((entry) => {
      if (entry.switchId !== undefined) switches.add(entry.switchId);
      if (entry.variableId !== undefined) variables.add(entry.variableId);
    }),
  );
  return { switches, variables };
};

/** Ids in use outside the world state database: named RMXP switches/variables not imported yet */
export type ReservedStorageIds = { switches: Set<number>; variables: Set<number> };

/**
 * Hands out ids from the counters. Ids are never reused, and reserved ids (used outside the world state database) are
 * skipped, so a new entry never takes a switch or variable that old events already use.
 */
export class WorldStateIdAllocator {
  ids: StudioWorldStateIds;
  private reserved: ReservedStorageIds;

  constructor(ids: StudioWorldStateIds, reserved: ReservedStorageIds = { switches: new Set(), variables: new Set() }) {
    this.ids = { ...ids };
    this.reserved = reserved;
  }

  uid() {
    return this.ids.nextUid++;
  }

  switchId() {
    while (this.reserved.switches.has(this.ids.nextSwitch)) this.ids.nextSwitch++;
    return this.ids.nextSwitch++;
  }

  variableId() {
    while (this.reserved.variables.has(this.ids.nextVariable)) this.ids.nextVariable++;
    return this.ids.nextVariable++;
  }

  /** Make sure nothing at or below these ids is ever handed out again */
  passSwitch(id: number) {
    this.ids.nextSwitch = Math.max(this.ids.nextSwitch, id + 1);
  }

  passVariable(id: number) {
    this.ids.nextVariable = Math.max(this.ids.nextVariable, id + 1);
  }
}

/** A new entry; global flags get a switch, global number/choice/reference get a variable */
export const createWorldStateEntry = (
  allocator: WorldStateIdAllocator,
  key: string,
  type: StudioWorldStateType = 'flag',
  scope: StudioWorldStateScope = 'global',
): StudioWorldStateEntry => {
  const entry: StudioWorldStateEntry = { uid: allocator.uid(), key, type, scope, default: defaultForType(type), description: '', tags: [] };
  if (type === 'choice') entry.choices = ['first', 'second'];
  if (type === 'reference') entry.refKind = 'item';
  if (type === 'fact') entry.fact = NEW_FACT;
  if (type === 'moment') entry.moment = NEW_MOMENT;
  if (type === 'named') entry.named = NEW_NAMED;
  return assignStorage(entry, allocator);
};

/**
 * Keeps the storage id consistent after a type or scope change. An entry keeps its id while it still needs that kind
 * of id; an id it no longer needs is dropped (never handed out again), and a new one is taken from the counters.
 */
export const assignStorage = (entry: StudioWorldStateEntry, allocator: WorldStateIdAllocator): StudioWorldStateEntry => {
  const next = { ...entry };
  if (ownsSwitch(next)) next.switchId ??= allocator.switchId();
  else delete next.switchId;
  if (ownsVariable(next)) next.variableId ??= allocator.variableId();
  else delete next.variableId;
  return next;
};

/** Changes an entry's type, fixing default, limits and choices so it stays valid */
export const changeEntryType = (entry: StudioWorldStateEntry, type: StudioWorldStateType, allocator: WorldStateIdAllocator) => {
  const next: StudioWorldStateEntry = { ...entry, type, default: defaultForType(type) };
  if (type !== 'number') {
    delete next.min;
    delete next.max;
  }
  if (type !== 'number') delete next.meter;
  if (type === 'choice') next.choices = entry.choices?.length ? entry.choices : ['first', 'second'];
  else delete next.choices;
  if (type === 'reference') next.refKind = entry.refKind ?? 'item';
  else delete next.refKind;
  return assignStorage(next, allocator);
};

/** A key not used yet in the group */
export const uniqueKey = (group: Pick<StudioStateGroup, 'entries'>, wanted: string, taken?: Set<string>) => {
  const used = taken ?? new Set(group.entries.map((entry) => entry.key));
  const base = toWorldStateKey(wanted);
  let key = base;
  for (let n = 2; used.has(key); n++) key = `${base}_${n}`;
  used.add(key);
  return key;
};

/** Problems that span entries: duplicate full names and storage ids used twice */
export const worldStateProblems = (groups: Record<string, StudioStateGroup>) => {
  const problems: string[] = [];
  const names = new Map<string, number>();
  const switches = new Map<number, string>();
  const variables = new Map<number, string>();
  Object.values(groups).forEach((group) =>
    group.entries.forEach((entry) => {
      const name = worldStateFullName(group, entry);
      names.set(name, (names.get(name) ?? 0) + 1);
      if (entry.switchId !== undefined) {
        const other = switches.get(entry.switchId);
        if (other) problems.push(`Switch ${entry.switchId} is used by ${other} and ${name}`);
        switches.set(entry.switchId, name);
      }
      if (entry.variableId !== undefined) {
        const other = variables.get(entry.variableId);
        if (other) problems.push(`Variable ${entry.variableId} is used by ${other} and ${name}`);
        variables.set(entry.variableId, name);
      }
    }),
  );
  names.forEach((count, name) => count > 1 && problems.push(`${count} entries are named ${name}`));
  return problems;
};

/** A new, empty group */
export const createStateGroup = (groups: Record<string, StudioStateGroup>, dbSymbol: string, path = ''): StudioStateGroup => {
  const id = Math.max(0, ...Object.values(groups).map((group) => group.id)) + 1;
  return { klass: 'StateGroup', id, dbSymbol: dbSymbol as DbSymbol, path, description: '', entries: [] };
};

/** A dbSymbol for a group path, not used yet */
export const groupSymbolForPath = (groups: Record<string, StudioStateGroup>, path: string) => {
  const base = toWorldStateKey(path.replaceAll('/', '_'));
  let symbol = base.length > 1 ? base : `${base}_group`;
  for (let n = 2; groups[symbol]; n++) symbol = `${base}_${n}`;
  return symbol;
};

export { computeWorldStateIds, stateGroupNamespace, FIRST_FREE_SWITCH, FIRST_FREE_VARIABLE };
