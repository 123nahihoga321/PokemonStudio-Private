import type { StudioStateGroup, StudioWorldStateEntry, StudioWorldStateIds } from '@modelEntities/worldState';
import { createStateGroup, usedStorageIds, uniqueKey, WorldStateIdAllocator } from './worldStateUtils';

export type WorldStateImportSources = { switches: (string | null)[]; variables: (string | null)[] };
export type WorldStateImportResult = {
  /** Groups that were created or changed (to save) */
  changed: Record<string, StudioStateGroup>;
  ids: StudioWorldStateIds;
  added: { switches: number; variables: number };
};

export const IMPORTED_GROUP = 'imported';
/** PSDK's own switches and variables (Yuki::Sw 1-100, Yuki::Var 1-56): imported with an "engine" tag */
const ENGINE_SWITCH_MAX = 100;
const ENGINE_VARIABLE_MAX = 56;

/**
 * Imports RMXP switch/variable names (Data/System.rxdata) into the world state database,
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
  const added = { switches: 0, variables: 0 };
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
  return { changed, ids: allocator.ids, added };
};
