import type { StudioStateGroup, StudioWorldStateEntry, StudioWorldStateIds } from '@modelEntities/worldState';
import { createStateGroup, usedStorageIds, uniqueKey, WorldStateIdAllocator } from './worldStateUtils';

export type WorldStateImportSources = { switches: (string | null)[]; variables: (string | null)[]; storyEvents: string };
export type WorldStateImportResult = {
  /** Groups that were created or changed (to save) */
  changed: Record<string, StudioStateGroup>;
  ids: StudioWorldStateIds;
  added: { switches: number; variables: number; storyFlags: number; storyNumbers: number };
};

export const IMPORTED_GROUP = 'imported';
export const STORY_GROUP = 'story_events';
/** PSDK's own switches and variables (Yuki::Sw 1-100, Yuki::Var 1-56): imported with an "engine" tag */
const ENGINE_SWITCH_MAX = 100;
const ENGINE_VARIABLE_MAX = 56;

type StoryNode = { [key: string]: unknown };

/** Story events names used as flags (flag steps, flag conditions, "only once" blocks, schedule rules) */
const storyFlagNames = (doc: StoryNode) => {
  const flags = new Set<string>();
  const walk = (node: unknown) => {
    if (!node || typeof node !== 'object') return;
    const n = node as StoryNode;
    if (typeof n.name === 'string' && n.name && (n.t === 'flag' || n.kind === 'flag' || n.kind === 'flag_off')) flags.add(n.name);
    if (n.t === 'once' && n.uid !== undefined) flags.add(`once_${n.uid}`);
    if (typeof n.flag === 'string' && n.flag && 'time' in n) flags.add(n.flag); // NPC schedule rule
    Object.values(n).forEach(walk);
  };
  walk(doc.events);
  walk(doc.quests);
  walk(doc.npcs);
  return flags;
};

/** Ids Story events owns (one number serves as both a switch and a variable there) */
export const storyEventIds = (storyEvents: string): number[] => {
  if (!storyEvents.trim()) return [];
  try {
    const doc = JSON.parse(storyEvents) as { values?: Record<string, unknown> };
    return Object.values(doc.values ?? {}).filter((id): id is number => typeof id === 'number' && Number.isInteger(id) && id > 0);
  } catch {
    return [];
  }
};

/**
 * Imports RMXP switch/variable names (Data/System.rxdata) and Story events values into the world state database,
 * keeping their ids. Idempotent: an id already owned by an entry is skipped, so running it twice adds nothing.
 */
export const importWorldStates = (
  groups: Record<string, StudioStateGroup>,
  ids: StudioWorldStateIds,
  sources: WorldStateImportSources,
): WorldStateImportResult => {
  const used = usedStorageIds(groups);
  const allocator = new WorldStateIdAllocator(ids);
  const changed: Record<string, StudioStateGroup> = {};
  const added = { switches: 0, variables: 0, storyFlags: 0, storyNumbers: 0 };
  const groupFor = (dbSymbol: string, path: string, description: string) => {
    if (!changed[dbSymbol]) {
      const existing = groups[dbSymbol];
      changed[dbSymbol] = existing
        ? { ...existing, entries: [...existing.entries] }
        : { ...createStateGroup({ ...groups, ...changed }, dbSymbol, path), description };
    }
    return changed[dbSymbol];
  };
  const keysOf = new Map<string, Set<string>>();
  const add = (group: StudioStateGroup, name: string, entry: Omit<StudioWorldStateEntry, 'uid' | 'key'>) => {
    let keys = keysOf.get(group.dbSymbol);
    if (!keys) keysOf.set(group.dbSymbol, (keys = new Set(group.entries.map((e) => e.key))));
    group.entries.push({ uid: allocator.uid(), key: uniqueKey(group, name, keys), ...entry });
  };

  // 1. RMXP names (what old events use)
  sources.switches.forEach((name, id) => {
    if (id === 0 || !name?.trim() || used.switches.has(id)) return;
    const group = groupFor(IMPORTED_GROUP, IMPORTED_GROUP, 'Switches and variables named in RPG Maker (Data/System.rxdata)');
    add(group, name, { type: 'flag', scope: 'global', switchId: id, default: false, description: `RMXP switch ${id}: ${name}`, tags: id <= ENGINE_SWITCH_MAX ? ['engine'] : ['rmxp'] });
    used.switches.add(id);
    allocator.passSwitch(id);
    added.switches++;
  });
  sources.variables.forEach((name, id) => {
    if (id === 0 || !name?.trim() || used.variables.has(id)) return;
    const group = groupFor(IMPORTED_GROUP, IMPORTED_GROUP, 'Switches and variables named in RPG Maker (Data/System.rxdata)');
    add(group, name, { type: 'number', scope: 'global', variableId: id, default: 0, description: `RMXP variable ${id}: ${name}`, tags: id <= ENGINE_VARIABLE_MAX ? ['engine'] : ['rmxp'] });
    used.variables.add(id);
    allocator.passVariable(id);
    added.variables++;
  });

  // 2. Story events values: a flag if used as a flag, otherwise a number; same id
  if (sources.storyEvents.trim()) {
    let doc: StoryNode = {};
    try {
      doc = JSON.parse(sources.storyEvents) as StoryNode;
    } catch {
      doc = {};
    }
    const values = (doc.values ?? {}) as Record<string, unknown>;
    const flags = storyFlagNames(doc);
    Object.entries(values)
      .filter((pair): pair is [string, number] => typeof pair[1] === 'number' && Number.isInteger(pair[1]) && pair[1] > 0)
      .sort((a, b) => a[1] - b[1])
      .forEach(([name, id]) => {
        const isFlag = flags.has(name) && !/^(rel_|fac_)/.test(name);
        if (isFlag ? used.switches.has(id) : used.variables.has(id)) return;
        const group = groupFor(STORY_GROUP, 'story', 'Flags and values of the Story events page (same switch / variable numbers)');
        const tags = ['story_events', ...(name.startsWith('once_') ? ['once'] : []), ...(name.startsWith('rel_') ? ['relationship'] : []), ...(name.startsWith('fac_') ? ['faction'] : [])];
        if (isFlag) {
          add(group, name, { type: 'flag', scope: 'global', switchId: id, default: false, description: `Story events flag ${name}`, tags });
          used.switches.add(id);
          added.storyFlags++;
        } else {
          add(group, name, { type: 'number', scope: 'global', variableId: id, default: 0, description: `Story events value ${name}`, tags });
          used.variables.add(id);
          added.storyNumbers++;
        }
        // Story events uses the number for both kinds, so new world state ids move past it on both counters
        allocator.passSwitch(id);
        allocator.passVariable(id);
      });
  }
  return { changed, ids: allocator.ids, added };
};
