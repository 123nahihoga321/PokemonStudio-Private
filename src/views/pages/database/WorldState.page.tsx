import React, { useEffect, useMemo, useState } from 'react';
import { askConfirm } from '@components/worldLogic/askConfirm';
import {
  WORLD_STATE_REF_KINDS,
  WORLD_STATE_SCOPES,
  WORLD_STATE_TYPES,
  stateGroupNamespace,
  toWorldStateKey,
  worldStateEntryProblem,
  worldStateFullName,
  type StudioStateGroup,
  type StudioWorldStateEntry,
  type StudioWorldStateRefKind,
  type StudioWorldStateScope,
  type StudioWorldStateType,
} from '@modelEntities/worldState';
import { ALWAYS, type StudioCondition, type StudioEffect } from '@modelEntities/worldLogic';
import { useWorldStates } from '@hooks/useWorldStates';
import {
  assignStorage,
  buildWorldStateRows,
  changeEntryType,
  createStateGroup,
  createWorldStateEntry,
  filterWorldStateRows,
  groupSymbolForPath,
  uniqueKey,
  worldStateProblems,
  WorldStateIdAllocator,
  type ReservedStorageIds,
} from '@utils/worldState/worldStateUtils';
import { importWorldStates, storyEventIds, type WorldStateImportSources } from '@utils/worldState/importWorldStates';
import { CommitInput, VirtualList, WorldSection, WorldShell } from '@components/worldLogic/WorldShell';
import { ConditionEditor } from '@components/worldLogic/ConditionEditor';
import { EffectEditor } from '@components/worldLogic/EffectEditor';
import { useWorldLogicData } from '@components/worldLogic/worldLogicData';

const TYPE_LABELS: Record<StudioWorldStateType, string> = { flag: 'Flag (on/off)', number: 'Number', choice: 'Choice', reference: 'Reference', text: 'Text' };
const SCOPE_LABELS: Record<StudioWorldStateScope, string> = { global: 'Global', event: 'Per event', character: 'Per character', map: 'Per map', quest: 'Per quest' };
const ROW_HEIGHT = 34;
const ENTRY_COLUMNS = '180px 120px 115px 150px 170px 120px minmax(120px, 1fr) 96px 28px';

type ListItem = { kind: 'folder'; folder: string; count: number } | { kind: 'group'; group: StudioStateGroup; indent: boolean } | { kind: 'entry'; group: StudioStateGroup; entry: StudioWorldStateEntry; fullName: string };

const EMPTY_RESERVED: ReservedStorageIds = { switches: new Set(), variables: new Set() };

/** Ids used outside the database (named RMXP switches/variables, Story events values), so new entries never take them */
const reservedFrom = (sources: WorldStateImportSources | null): ReservedStorageIds => {
  if (!sources) return EMPTY_RESERVED;
  const story = storyEventIds(sources.storyEvents);
  const named = (list: (string | null)[]) => list.flatMap((name, id) => (name?.trim() ? [id] : []));
  return { switches: new Set([...named(sources.switches), ...story]), variables: new Set([...named(sources.variables), ...story]) };
};

const storageLabel = (entry: StudioWorldStateEntry) => {
  if (entry.switchId !== undefined) return `switch ${entry.switchId}`;
  if (entry.variableId !== undefined) return `variable ${entry.variableId}`;
  return entry.scope === 'global' ? 'self variable' : `per ${entry.scope}`;
};

const WorldState = () => {
  const { groups, ids, selected, projectPath, update } = useWorldStates();
  const [tab, setTab] = useState<'database' | 'builder'>('database');
  const [query, setQuery] = useState('');
  const [closed, setClosed] = useState<Record<string, boolean>>({});
  const [focusUid, setFocusUid] = useState<number | undefined>();
  const [sources, setSources] = useState<WorldStateImportSources | null>(null);
  const [status, setStatus] = useState('');
  const [newGroupPath, setNewGroupPath] = useState('');

  useEffect(() => {
    if (!projectPath) return;
    window.api.worldStateImportSources({ projectPath }, setSources, ({ errorMessage }) => setStatus(`Could not read System.rxdata / story_events.json: ${errorMessage}`));
  }, [projectPath]);
  const reserved = useMemo(() => reservedFrom(sources), [sources]);
  const allocator = () => new WorldStateIdAllocator(ids, reserved);

  const rows = useMemo(() => buildWorldStateRows(groups), [groups]);
  const problems = useMemo(() => worldStateProblems(groups), [groups]);
  const sortedGroups = useMemo(() => Object.values(groups).sort((a, b) => stateGroupNamespace(a).localeCompare(stateGroupNamespace(b))), [groups]);
  const group: StudioStateGroup | undefined = groups[selected] ?? sortedGroups[0];

  // Left list: folders (first part of the path) and groups, or matching entries while searching
  const listItems = useMemo<ListItem[]>(() => {
    if (query.trim()) return filterWorldStateRows(rows, query).map((row) => ({ kind: 'entry', group: row.group, entry: row.entry, fullName: row.fullName }));
    const items: ListItem[] = [];
    const byFolder = new Map<string, StudioStateGroup[]>();
    sortedGroups.forEach((g) => {
      const namespace = stateGroupNamespace(g);
      const folder = namespace.includes('.') ? namespace.split('.')[0] : '';
      byFolder.set(folder, [...(byFolder.get(folder) ?? []), g]);
    });
    [...byFolder.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .forEach(([folder, list]) => {
        if (folder) items.push({ kind: 'folder', folder, count: list.length });
        if (!folder || !closed[folder]) list.forEach((g) => items.push({ kind: 'group', group: g, indent: !!folder }));
      });
    return items;
  }, [query, rows, sortedGroups, closed]);

  const saveGroup = (next: StudioStateGroup, newIds = ids) => update({ changed: { [next.dbSymbol]: next }, ids: newIds });
  const setEntry = (uid: number, patch: (entry: StudioWorldStateEntry) => StudioWorldStateEntry, newIds = ids) => {
    if (!group) return;
    saveGroup({ ...group, entries: group.entries.map((entry) => (entry.uid === uid ? patch(entry) : entry)) }, newIds);
  };

  const addGroup = () => {
    const path = newGroupPath.split('/').map((part) => toWorldStateKey(part)).filter((part) => part !== 'unnamed').join('/');
    if (!path) return setStatus('Type a name for the group first, e.g. verdale/bridge');
    if (sortedGroups.some((g) => g.path === path)) return setStatus(`A group ${path} already exists`);
    const symbol = groupSymbolForPath(groups, path);
    update({ changed: { [symbol]: createStateGroup(groups, symbol, path) }, select: symbol });
    setNewGroupPath('');
    setStatus(`Group ${path.replaceAll('/', '.')} created. Remember to save.`);
    return undefined;
  };
  const deleteGroup = async () => {
    if (!group) return;
    if (group.entries.length && !await askConfirm(`Delete ${stateGroupNamespace(group)} and its ${group.entries.length} entries? Their ids are never handed out again.`)) return;
    const next = sortedGroups.find((g) => g.dbSymbol !== group.dbSymbol);
    update({ deleted: [group.dbSymbol], select: next?.dbSymbol ?? '__undef__' });
  };
  const addEntry = (type: StudioWorldStateType) => {
    if (!group) return;
    const alloc = allocator();
    const entry = createWorldStateEntry(alloc, uniqueKey(group, `new_${type}`), type);
    saveGroup({ ...group, entries: [...group.entries, entry] }, alloc.ids);
    setFocusUid(entry.uid);
  };
  const runImport = () => {
    if (!sources) return setStatus('Import sources not read yet');
    const result = importWorldStates(groups, ids, sources);
    const total = result.added.switches + result.added.variables + result.added.storyFlags + result.added.storyNumbers;
    if (!total) return setStatus('Nothing new to import: every named switch, variable and Story events value already has an entry.');
    update({ changed: result.changed, ids: result.ids, select: Object.keys(result.changed)[0] });
    setStatus(
      `Imported ${result.added.switches} switches and ${result.added.variables} variables from RPG Maker, ${result.added.storyFlags} flags and ${result.added.storyNumbers} values from Story events. Remember to save.`,
    );
    return undefined;
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0 }}>
      <div style={{ display: 'flex', gap: 4, padding: '8px 12px', borderBottom: '1px solid var(--line)', alignItems: 'center' }}>
        <button className="tab" disabled={tab === 'database'} onClick={() => setTab('database')}>
          World state
        </button>
        <button className="tab" disabled={tab === 'builder'} onClick={() => setTab('builder')}>
          Condition builder
        </button>
        <span className="muted" style={{ marginLeft: 12 }}>
          {rows.length} entries in {sortedGroups.length} groups · next ids: switch {ids.nextSwitch}, variable {ids.nextVariable}
        </span>
        <span style={{ marginLeft: 'auto' }} className="muted">
          {status}
        </span>
      </div>
      {tab === 'builder' ? (
        <Builder />
      ) : (
        <div style={{ display: 'flex', flex: 1, minHeight: 0 }}>
          <div style={{ width: 300, borderRight: '1px solid var(--line)', display: 'flex', flexDirection: 'column', padding: 8, gap: 6 }}>
            <input placeholder="Search name, tag or description" aria-label="Search world state" value={query} onChange={(e) => setQuery(e.target.value)} />
            <div style={{ display: 'flex', gap: 4 }}>
              <input
                placeholder="new group, e.g. verdale/bridge"
                aria-label="New group path"
                value={newGroupPath}
                style={{ flex: 1 }}
                onChange={(e) => setNewGroupPath(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && addGroup()}
              />
              <button onClick={addGroup}>＋ Group</button>
            </div>
            <button onClick={runImport} title="Adds named switches and variables of Data/System.rxdata and the values of Story events, keeping their ids. Safe to run again.">
              Import RPG Maker switches/variables and Story events values
            </button>
            <div className="muted">{query.trim() ? `${listItems.length} matching entries` : ''}</div>
            <div style={{ flex: 1, minHeight: 0 }}>
              <VirtualList
                items={listItems}
                rowHeight={26}
                height="100%"
                getKey={(item) => (item.kind === 'folder' ? `f:${item.folder}` : item.kind === 'group' ? `g:${item.group.dbSymbol}` : `e:${item.entry.uid}`)}
                scrollToIndex={listItems.findIndex((item) => item.kind === 'group' && item.group.dbSymbol === group?.dbSymbol)}
                renderRow={(item) => {
                  if (item.kind === 'folder')
                    return (
                      <div style={{ cursor: 'pointer', padding: '4px 4px', fontWeight: 600 }} onClick={() => setClosed({ ...closed, [item.folder]: !closed[item.folder] })}>
                        {closed[item.folder] ? '▸' : '▾'} {item.folder} <span className="muted">({item.count})</span>
                      </div>
                    );
                  const active = item.group.dbSymbol === group?.dbSymbol && (item.kind === 'group' || item.entry.uid === focusUid);
                  return (
                    <div
                      role="button"
                      style={{
                        cursor: 'pointer',
                        padding: '4px 6px',
                        paddingLeft: item.kind === 'group' && item.indent ? 20 : 6,
                        borderRadius: 4,
                        background: active ? 'var(--primary-soft)' : undefined,
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                      }}
                      onClick={() => {
                        update({ select: item.group.dbSymbol });
                        setFocusUid(item.kind === 'entry' ? item.entry.uid : undefined);
                      }}
                    >
                      {item.kind === 'group' ? (
                        <>
                          {stateGroupNamespace(item.group)} <span className="muted">{item.group.entries.length}</span>
                        </>
                      ) : (
                        <>
                          {item.fullName} <span className="muted">{item.entry.type}</span>
                        </>
                      )}
                    </div>
                  );
                }}
              />
            </div>
          </div>
          <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', padding: 12, gap: 8 }}>
            {problems.length > 0 && (
              <div className="warn">
                {problems.slice(0, 4).map((problem) => (
                  <div key={problem}>⚠ {problem}</div>
                ))}
                {problems.length > 4 && <div>…and {problems.length - 4} more</div>}
              </div>
            )}
            {!group ? (
              <WorldSection title="No world state yet" hint="Create a group (left), or import the switches and variables your project already uses.">
                <div className="muted">Groups are namespaces: a group verdale/bridge with a flag repaired gives the name verdale.bridge.repaired.</div>
              </WorldSection>
            ) : (
              <GroupEditor
                group={group}
                focusUid={focusUid}
                onChange={(next) => saveGroup(next)}
                onDelete={deleteGroup}
                onAdd={addEntry}
                onEntry={(uid, patch) => setEntry(uid, patch)}
                onEntryWithIds={(uid, build) => {
                  const alloc = allocator();
                  setEntry(uid, (entry) => build(entry, alloc), alloc.ids);
                }}
                onRemoveEntry={(uid) => saveGroup({ ...group, entries: group.entries.filter((entry) => entry.uid !== uid) })}
              />
            )}
          </div>
        </div>
      )}
    </div>
  );
};

type GroupEditorProps = {
  group: StudioStateGroup;
  focusUid?: number;
  onChange: (group: StudioStateGroup) => void;
  onDelete: () => void;
  onAdd: (type: StudioWorldStateType) => void;
  onEntry: (uid: number, patch: (entry: StudioWorldStateEntry) => StudioWorldStateEntry) => void;
  onEntryWithIds: (uid: number, build: (entry: StudioWorldStateEntry, allocator: WorldStateIdAllocator) => StudioWorldStateEntry) => void;
  onRemoveEntry: (uid: number) => void;
};

const GroupEditor = ({ group, focusUid, onChange, onDelete, onAdd, onEntry, onEntryWithIds, onRemoveEntry }: GroupEditorProps) => {
  const [filter, setFilter] = useState('');
  const entries = useMemo(() => {
    const words = filter.toLowerCase().split(/\s+/).filter(Boolean);
    return words.length ? group.entries.filter((e) => words.every((w) => `${e.key} ${e.tags.join(' ')} ${e.description}`.toLowerCase().includes(w))) : group.entries;
  }, [group.entries, filter]);
  return (
    <>
      <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
        <h3 style={{ margin: 0 }}>{stateGroupNamespace(group)}</h3>
        <span className="muted">file {group.dbSymbol}.json</span>
        <label className="muted">
          path{' '}
          <CommitInput
            ariaLabel="Group path"
            value={group.path}
            title="Folder-like name; / becomes . in full names. Renaming keeps every id."
            onCommit={(text) => {
              const path = text
                .split('/')
                .map((part) => part.trim())
                .filter(Boolean)
                .map((part) => toWorldStateKey(part))
                .join('/');
              onChange({ ...group, path });
              return path;
            }}
          />
        </label>
        <CommitInput ariaLabel="Group description" placeholder="description" value={group.description} style={{ flex: 1, minWidth: 160 }} onCommit={(text) => onChange({ ...group, description: text })} />
        <button className="danger" onClick={onDelete}>
          Delete group
        </button>
      </div>
      <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
        <span className="muted">Add:</span>
        {WORLD_STATE_TYPES.map((type) => (
          <button key={type} onClick={() => onAdd(type)}>
            ＋ {TYPE_LABELS[type]}
          </button>
        ))}
        <input placeholder="Filter this group" aria-label="Filter group" value={filter} onChange={(e) => setFilter(e.target.value)} style={{ marginLeft: 'auto' }} />
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: ENTRY_COLUMNS, gap: 6, color: 'var(--muted)', fontSize: 12, padding: '0 4px' }}>
        <span>Name</span>
        <span>Type</span>
        <span>Scope</span>
        <span>Default</span>
        <span>Limits / options</span>
        <span>Tags</span>
        <span>Description</span>
        <span>Storage</span>
        <span />
      </div>
      <div style={{ flex: 1, minHeight: 0 }}>
        {!entries.length && <div className="muted">{group.entries.length ? 'Nothing matches the filter.' : 'No entries yet: add one above.'}</div>}
        <VirtualList
          items={entries}
          rowHeight={ROW_HEIGHT}
          height="100%"
          getKey={(entry) => entry.uid}
          scrollToIndex={focusUid === undefined ? undefined : entries.findIndex((entry) => entry.uid === focusUid)}
          renderRow={(entry) => (
            <EntryRow
              group={group}
              entry={entry}
              focused={entry.uid === focusUid}
              onPatch={(patch) => onEntry(entry.uid, patch)}
              onPatchWithIds={(build) => onEntryWithIds(entry.uid, build)}
              onRemove={() => {
                void askConfirm(`Delete ${worldStateFullName(group, entry)}? Its ${storageLabel(entry)} is never handed out again.`).then((ok) => ok && onRemoveEntry(entry.uid));
              }}
            />
          )}
        />
      </div>
    </>
  );
};

type EntryRowProps = {
  group: StudioStateGroup;
  entry: StudioWorldStateEntry;
  focused: boolean;
  onPatch: (patch: (entry: StudioWorldStateEntry) => StudioWorldStateEntry) => void;
  onPatchWithIds: (build: (entry: StudioWorldStateEntry, allocator: WorldStateIdAllocator) => StudioWorldStateEntry) => void;
  onRemove: () => void;
};

const parseInteger = (text: string) => (/^-?\d+$/.test(text.trim()) ? Number(text.trim()) : undefined);

const EntryRow = ({ group, entry, focused, onPatch, onPatchWithIds, onRemove }: EntryRowProps) => {
  const problem = worldStateEntryProblem(entry);
  return (
    <div
      data-uid={entry.uid}
      style={{
        display: 'grid',
        gridTemplateColumns: ENTRY_COLUMNS,
        gap: 6,
        alignItems: 'center',
        padding: '2px 4px',
        borderRadius: 4,
        background: focused ? 'var(--primary-soft)' : undefined,
      }}
      title={problem ? `⚠ ${problem}` : `${worldStateFullName(group, entry)} (uid ${entry.uid})`}
    >
      <CommitInput
        ariaLabel="Entry name"
        value={entry.key}
        onCommit={(text) => {
          const wanted = toWorldStateKey(text);
          const key = wanted === entry.key ? wanted : uniqueKey({ entries: group.entries.filter((e) => e.uid !== entry.uid) }, wanted);
          onPatch((e) => ({ ...e, key }));
          return key;
        }}
      />
      <select aria-label="Type" value={entry.type} onChange={(e) => onPatchWithIds((current, alloc) => changeEntryType(current, e.target.value as StudioWorldStateType, alloc))}>
        {WORLD_STATE_TYPES.map((type) => (
          <option key={type} value={type}>
            {TYPE_LABELS[type]}
          </option>
        ))}
      </select>
      <select aria-label="Scope" value={entry.scope} onChange={(e) => onPatchWithIds((current, alloc) => assignStorage({ ...current, scope: e.target.value as StudioWorldStateScope }, alloc))}>
        {WORLD_STATE_SCOPES.map((scope) => (
          <option key={scope} value={scope}>
            {SCOPE_LABELS[scope]}
          </option>
        ))}
      </select>
      <DefaultField entry={entry} onPatch={onPatch} />
      <LimitsField entry={entry} onPatch={onPatch} />
      <CommitInput
        ariaLabel="Tags"
        placeholder="tags, comma separated"
        value={entry.tags.join(', ')}
        onCommit={(text) => {
          const tags = [...new Set(text.split(',').map((tag) => toWorldStateKey(tag)).filter((tag) => tag !== 'unnamed'))];
          onPatch((e) => ({ ...e, tags }));
          return tags.join(', ');
        }}
      />
      <CommitInput ariaLabel="Description" placeholder="what it means" value={entry.description} onCommit={(text) => onPatch((e) => ({ ...e, description: text }))} />
      <span className="muted" style={{ fontSize: 12 }} title="Stable storage, never changes when you rename">
        {problem ? '⚠ ' : ''}
        {storageLabel(entry)}
      </span>
      <button className="danger" title="Delete entry" onClick={onRemove}>
        ✕
      </button>
    </div>
  );
};

const DefaultField = ({ entry, onPatch }: { entry: StudioWorldStateEntry; onPatch: EntryRowProps['onPatch'] }) => {
  switch (entry.type) {
    case 'flag':
      return (
        <select aria-label="Default" value={entry.default ? 'on' : 'off'} onChange={(e) => onPatch((current) => ({ ...current, default: e.target.value === 'on' }))}>
          <option value="off">off</option>
          <option value="on">on</option>
        </select>
      );
    case 'choice':
      return (
        <select aria-label="Default" value={Number(entry.default)} onChange={(e) => onPatch((current) => ({ ...current, default: Number(e.target.value) }))}>
          {(entry.choices ?? []).map((choice, i) => (
            <option key={i} value={i}>
              {choice}
            </option>
          ))}
        </select>
      );
    case 'text':
      return <CommitInput ariaLabel="Default" value={String(entry.default)} onCommit={(text) => onPatch((current) => ({ ...current, default: text }))} />;
    default:
      return (
        <CommitInput
          ariaLabel="Default"
          value={String(entry.default)}
          onCommit={(text) => {
            const n = parseInteger(text);
            if (n === undefined) return null;
            const clamped = Math.min(entry.max ?? Infinity, Math.max(entry.min ?? -Infinity, n));
            onPatch((current) => ({ ...current, default: clamped }));
            return String(clamped);
          }}
        />
      );
  }
};

const LimitsField = ({ entry, onPatch }: { entry: StudioWorldStateEntry; onPatch: EntryRowProps['onPatch'] }) => {
  if (entry.type === 'number') {
    const setLimit = (which: 'min' | 'max', text: string) => {
      const n = text.trim() === '' ? undefined : parseInteger(text);
      if (text.trim() !== '' && n === undefined) return null;
      onPatch((current) => {
        const next = { ...current, [which]: n };
        if (n === undefined) delete next[which];
        if (next.min !== undefined && next.max !== undefined && next.min > next.max) {
          if (which === 'min') next.max = next.min;
          else next.min = next.max;
        }
        const value = Number(next.default);
        next.default = Math.min(next.max ?? Infinity, Math.max(next.min ?? -Infinity, value));
        return next;
      });
      return n === undefined ? '' : String(n);
    };
    return (
      <span style={{ display: 'flex', gap: 4 }}>
        <CommitInput ariaLabel="Min" placeholder="min" style={{ width: 70 }} value={entry.min === undefined ? '' : String(entry.min)} onCommit={(text) => setLimit('min', text)} />
        <CommitInput ariaLabel="Max" placeholder="max" style={{ width: 70 }} value={entry.max === undefined ? '' : String(entry.max)} onCommit={(text) => setLimit('max', text)} />
      </span>
    );
  }
  if (entry.type === 'choice') {
    return (
      <CommitInput
        ariaLabel="Choices"
        placeholder="calm, angry, sad"
        title="Options, comma separated; stored as their position, so add new options at the end"
        value={(entry.choices ?? []).join(', ')}
        onCommit={(text) => {
          const choices = text.split(',').map((choice) => choice.trim()).filter(Boolean);
          if (!choices.length) return null;
          onPatch((current) => ({ ...current, choices, default: Math.min(Number(current.default), choices.length - 1) }));
          return choices.join(', ');
        }}
      />
    );
  }
  if (entry.type === 'reference') {
    return (
      <select aria-label="Refers to" value={entry.refKind} onChange={(e) => onPatch((current) => ({ ...current, refKind: e.target.value as StudioWorldStateRefKind }))}>
        {WORLD_STATE_REF_KINDS.map((kind) => (
          <option key={kind} value={kind}>
            {kind}
          </option>
        ))}
      </select>
    );
  }
  return <span className="muted">—</span>;
};

/** Build a condition and effects, then copy the JSON (for condition?/run_effects in scripts until events use them in milestone 2) */
const Builder = () => {
  const data = useWorldLogicData();
  const [condition, setCondition] = useState<StudioCondition>(ALWAYS);
  const [effects, setEffects] = useState<StudioEffect[]>([]);
  return (
    <div style={{ overflowY: 'auto', padding: 12 }}>
      <WorldSection title="Condition" hint="The same blocks will gate event states, dialogue lines, quests, schedules and shops. In a script: condition?(json).">
        <ConditionEditor value={condition} onChange={setCondition} data={data} />
        <pre aria-label="Condition JSON" style={{ whiteSpace: 'pre-wrap', fontSize: 11 }} className="muted">
          {JSON.stringify(condition)}
        </pre>
      </WorldSection>
      <WorldSection title="Effects" hint="Changes to the world, in order. In a script: run_effects(json).">
        <EffectEditor value={effects} onChange={setEffects} data={data} />
        <pre aria-label="Effects JSON" style={{ whiteSpace: 'pre-wrap', fontSize: 11 }} className="muted">
          {JSON.stringify(effects)}
        </pre>
      </WorldSection>
    </div>
  );
};

class WorldStateBoundary extends React.Component<{ children: React.ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    return (
      <div style={{ padding: 16 }}>
        <h3>World state hit a problem</h3>
        <pre style={{ whiteSpace: 'pre-wrap' }} className="muted">
          {error.message}
        </pre>
        <button onClick={() => this.setState({ error: null })}>Try again</button>
      </div>
    );
  }
}

export const WorldStatePage = () => (
  <WorldShell>
    <WorldStateBoundary>
      <WorldState />
    </WorldStateBoundary>
  </WorldShell>
);
