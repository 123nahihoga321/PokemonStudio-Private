import React, { useEffect, useMemo, useState } from 'react';
import { useGlobalState } from '@src/GlobalStateProvider';
import { DAYS_AWAY, MEMORY_CSV_FILE_ID, stateGroupNamespace } from '@modelEntities/worldState';
import { MemoryDetail } from '@components/memory/MemoryDetail';
import { GameMoments } from '@components/memory/MomentEditor';
import { UsedBy } from '@components/memory/UsedBy';
import { Fold } from '@components/database/quest/design/designFields';
import { NumberField } from '@components/worldLogic/fields';
import { KIND_NAMES, memoryMark } from '@components/worldLogic/StatePicker';
import { readText, useWorldLogicData, type WorldLogicData } from '@components/worldLogic/worldLogicData';
import { TextField, VirtualList, WorldBoundary, WorldSection, WorldShell } from '@components/worldLogic/WorldShell';
import { MEMORY_KINDS, splitMemoryName, useMemoryEdits, type MemoryEdits, type MemoryKind } from '@hooks/useMemoryEdits';
import { useOpenRequest, useProjectUsage } from '@hooks/useProjectUsage';
import { useWorldStates } from '@hooks/useWorldStates';
import { memoryProblems, statesInTexts, type MemoryProblem } from '@utils/memory/memoryProblems';
import { describeMemoryKey, memoryThing } from '@utils/memory/memoryThings';
import type { MemoryUse } from '@utils/quests/questUsage';
import { importWorldStates } from '@utils/worldState/importWorldStates';
import { filterWorldStateRows, type WorldStateRow } from '@utils/worldState/worldStateUtils';

type Filter = 'things' | 'meters' | 'facts' | 'situations' | 'pokemon' | 'recorded' | 'problems';
const FILTERS: [Filter, string, string][] = [
  ['things', 'Things', 'Yes / no, choices, plain numbers and texts'],
  ['meters', 'Meters', 'Numbers that mean something: named ranges, a change per day'],
  ['facts', 'Facts', 'What the player can know, and who else knows it'],
  ['situations', 'Situations', 'A When with a name, usable everywhere'],
  ['pokemon', 'Pokémon', 'What each Pokémon of the player lived through'],
  ['recorded', 'Recorded', 'What the game remembers by itself'],
  ['problems', 'Problems', ''],
];
const NEW_IN: Record<Filter, readonly MemoryKind[]> = { things: MEMORY_KINDS.filter((kind) => !['meter', 'situation', 'fact', 'moment', 'named'].includes(kind)), meters: ['meter'], facts: ['fact'], situations: ['situation'], pokemon: ['moment', 'named', 'flag', 'number', 'meter', 'choice', 'text'], recorded: [], problems: [] };
const HINTS: Partial<Record<Filter, string>> = {
  things: 'Something the story needs to remember that the game does not record by itself: “the collector was paid”.',
  meters: 'A number with names: a debt that is Clear, Owing or Pressed; a trust that is Cold or Close.',
  facts: 'Something the player can find out: “the rebels meet at the old mill”. It is written in the journal, lines can ask who knows it, and telling it to someone is a choice.',
  situations: 'A When you need in several places, under one name: “the harbour is under attack”. It can also do something when it becomes true.',
  pokemon: 'A moment of your story that a Pokémon can have lived through: “was there the night the camp burned”. A name in the story, by which one Pokémon is found again: “Growlithe”, “the starter”. And values each Pokémon has for itself: “wary of people”.',
};

const filterOf = ({ entry }: WorldStateRow): Filter => (entry.scope === 'pokemon' ? 'pokemon' : entry.type === 'situation' ? 'situations' : entry.type === 'fact' ? 'facts' : entry.type === 'moment' || entry.type === 'named' ? 'pokemon' : entry.meter ? 'meters' : 'things');
type Item = { kind: 'folder'; folder: string; count: number } | { kind: 'row'; row: WorldStateRow } | { kind: 'memory'; key: string; label: string };

/** What was open last, for coming back from a line or a quest */
let lastOpened: { filter: Filter; uid?: number; memory?: string } = { filter: 'things' };

const Memory = () => {
  const [{ projectData, projectText, projectConfig }] = useGlobalState();
  const { groups } = useWorldStates();
  const data = useWorldLogicData();
  const edits = useMemoryEdits();
  const usage = useProjectUsage();
  const language = projectConfig?.language_config?.defaultLanguage ?? 'en';
  const text = (id: number | null) => (id === null ? '' : readText(projectText, language, MEMORY_CSV_FILE_ID, id));
  const [opened, setOpened] = useState(lastOpened);
  const [query, setQuery] = useState('');
  const [closed, setClosed] = useState<Record<string, boolean>>({});
  // what is kept for each Pokémon from now on, or was made a meter, is under another heading: that one is shown with it
  const current = opened.uid === undefined ? undefined : data.row(opened.uid);
  const filter = current && opened.filter !== 'recorded' && opened.filter !== 'problems' ? filterOf(current) : opened.filter;
  useEffect(() => void (lastOpened = opened), [opened]);

  const shownInTexts = useMemo(() => statesInTexts(projectText), [projectText]);
  const problems = useMemo(() => memoryProblems({ data, groups: groups ?? {}, quests: projectData.quests ?? {}, usage, shownInTexts, text: (id) => (id === null ? '' : readText(projectText, language, MEMORY_CSV_FILE_ID, id)) }), [data, groups, projectData.quests, usage, shownInTexts, projectText, language]);
  const byUid = useMemo(() => {
    const map = new Map<number, MemoryProblem[]>();
    problems.forEach((problem) => problem.uid !== undefined && map.set(problem.uid, [...(map.get(problem.uid) ?? []), problem]));
    return map;
  }, [problems]);
  const warnings = problems.filter((problem) => problem.level === 'warning').length;
  const all = useMemo(() => [...data.rows, ...data.situations, ...data.facts, ...data.moments, ...data.named], [data.rows, data.situations, data.facts, data.moments, data.named]);
  const counts = useMemo(() => {
    const count: Record<Filter, number> = { things: 0, meters: 0, facts: 0, situations: 0, pokemon: 0, recorded: usage.byMemory.size, problems: warnings };
    all.forEach((row) => count[filterOf(row)]++);
    return count;
  }, [all, usage, warnings]);

  const show = (uid: number) => {
    const row = data.row(uid);
    if (row) setOpened({ filter: filterOf(row), uid });
  };
  useOpenRequest(({ uid }) => uid !== undefined && show(uid));

  const items = useMemo<Item[]>(() => {
    if (filter === 'recorded') {
      const words = query.toLowerCase().split(/\s+/).filter(Boolean);
      return [...usage.byMemory.keys()]
        .map((key): Item & { kind: 'memory' } => ({ kind: 'memory', key, label: describeKey(key, data) }))
        .filter(({ label }) => words.every((word) => label.toLowerCase().includes(word)))
        .sort((a, b) => a.label.localeCompare(b.label));
    }
    const rows = filterWorldStateRows(all.filter((row) => filterOf(row) === filter), query);
    if (query.trim()) return rows.map((row) => ({ kind: 'row', row }));
    const folders = new Map<string, WorldStateRow[]>();
    rows.forEach((row) => {
      const folder = stateGroupNamespace(row.group);
      const list = folders.get(folder);
      if (list) list.push(row);
      else folders.set(folder, [row]);
    });
    return [...folders.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .flatMap(([folder, list]): Item[] => [{ kind: 'folder', folder, count: list.length }, ...(closed[folder] ? [] : list.map((row): Item => ({ kind: 'row', row })))]);
  }, [filter, query, all, closed, usage, data]);

  const row = current;
  const make = (kind: MemoryKind, name: string) => {
    const { uid } = edits.create({ kind, name, ...(filter === 'pokemon' && { scope: 'pokemon' }) });
    setQuery('');
    setOpened({ filter: filter === 'pokemon' ? filter : kind === 'meter' ? 'meters' : kind === 'situation' ? 'situations' : kind === 'fact' ? 'facts' : kind === 'moment' || kind === 'named' ? 'pokemon' : 'things', uid });
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0, minWidth: 0 }}>
      <div style={{ display: 'flex', gap: 4, padding: '8px 12px', borderBottom: '1px solid var(--line)', alignItems: 'center', flexWrap: 'wrap' }}>
        <h3 style={{ margin: '0 8px 0 0', fontSize: 16 }}>Memory</h3>
        {FILTERS.map(([key, label, title]) => (
          <button key={key} type="button" className="tab" title={title} disabled={filter === key} onClick={() => setOpened({ filter: key })}>
            {key === 'problems' && warnings ? '⚠ ' : ''}
            {label} {counts[key] || (key === 'problems' ? '' : 0)}
          </button>
        ))}
      </div>
      {filter === 'problems' ? (
        <Problems problems={problems} data={data} onOpen={show} edits={edits} text={text} />
      ) : (
        <div style={{ display: 'flex', flex: 1, minHeight: 0 }}>
          <div style={{ width: 300, flex: 'none', borderRight: '1px solid var(--line)', display: 'flex', flexDirection: 'column', padding: 8, gap: 6 }}>
            <input aria-label="Search Memory" placeholder="Search" value={query} onChange={(e) => setQuery(e.target.value)} />
            {filter === 'pokemon' && (
              <button type="button" aria-pressed={!row} style={{ textAlign: 'left', color: 'inherit', background: row ? undefined : 'var(--primary-soft)' }} onClick={() => setOpened({ filter })}>
                ❖ What the game notes by itself
              </button>
            )}
            <NewEntry kinds={NEW_IN[filter]} onMake={make} />
            {!items.length && <div className="muted">{query ? 'Nothing found.' : filter === 'recorded' ? 'No question asks about the past yet.' : `None yet. ${HINTS[filter] ?? ''}`}</div>}
            <div style={{ flex: 1, minHeight: 0 }}>
              <VirtualList
                items={items}
                rowHeight={26}
                height="100%"
                getKey={(item) => (item.kind === 'folder' ? `f:${item.folder}` : item.kind === 'row' ? item.row.entry.uid : item.key)}
                scrollToIndex={items.findIndex((item) => item.kind === 'row' && item.row.entry.uid === opened.uid)}
                renderRow={(item) => {
                  if (item.kind === 'folder')
                    return (
                      <div style={{ cursor: 'pointer', padding: 4, fontWeight: 600, whiteSpace: 'nowrap' }} onClick={() => setClosed({ ...closed, [item.folder]: !closed[item.folder] })}>
                        {closed[item.folder] ? '▸' : '▾'} {item.folder} <span className="muted">{item.count}</span>
                      </div>
                    );
                  const active = item.kind === 'row' ? item.row.entry.uid === opened.uid : item.key === opened.memory;
                  const bad = item.kind === 'row' && byUid.get(item.row.entry.uid)?.some((problem) => problem.level === 'warning');
                  return (
                    <div
                      role="button"
                      title={item.kind === 'row' ? item.row.entry.description || item.row.fullName : item.label}
                      onClick={() => setOpened({ filter, ...(item.kind === 'row' ? { uid: item.row.entry.uid } : { memory: item.key }) })}
                      style={{ cursor: 'pointer', padding: '4px 6px 4px 18px', borderRadius: 4, background: active ? 'var(--primary-soft)' : undefined, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}
                    >
                      {item.kind === 'row' ? (
                        <>
                          {bad ? <span className="warn">⚠</span> : <span className="muted">{memoryMark(item.row.entry)}</span>} {item.row.entry.label?.trim() || item.row.entry.key}
                        </>
                      ) : (
                        item.label
                      )}
                    </div>
                  );
                }}
              />
            </div>
          </div>
          {row && filterOf(row) === filter ? (
            <WorldBoundary key={row.entry.uid} title={row.name}>
              <MemoryDetail row={row} groups={groups} data={data} edits={edits} uses={usage.byUid.get(row.entry.uid) ?? []} problems={byUid.get(row.entry.uid) ?? []} text={text} onDeleted={() => setOpened({ filter })} />
            </WorldBoundary>
          ) : filter === 'pokemon' ? (
            <WorldBoundary key="noted" title="What the game notes by itself">
              <GameMoments edits={edits} text={text} language={language} />
            </WorldBoundary>
          ) : filter === 'recorded' ? (
            <Recorded memoryKey={opened.memory} uses={opened.memory === undefined ? [] : usage.byMemory.get(opened.memory) ?? []} data={data} />
          ) : (
            <div className="muted" style={{ padding: 16, maxWidth: 520 }}>
              {HINTS[filter]}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

const describeKey = (key: string, data: WorldLogicData) => {
  const [signal, subject, ...detail] = key.split(':');
  const words = describeMemoryKey({ signal, subject: subject || undefined, detail: detail.join(':') || undefined }, data);
  return words.charAt(0).toUpperCase() + words.slice(1);
};

/** A name and what it is; the folder goes in front: "oars_rest/Trust in Doran" */
const NewEntry = ({ kinds, onMake }: { kinds: readonly MemoryKind[]; onMake: (kind: MemoryKind, name: string) => void }) => {
  const [name, setName] = useState('');
  if (!kinds.length) return null;
  const { label, folder } = splitMemoryName(name);
  const make = (kind: MemoryKind) => {
    if (!label) return;
    onMake(kind, name);
    setName('');
  };
  return (
    <div>
      <input aria-label="New name" placeholder={`New ${kinds.length === 1 ? KIND_NAMES[kinds[0]] : kinds[0] === 'moment' ? 'moment, name or value' : 'thing'}: type its name`} value={name} style={{ width: '100%', boxSizing: 'border-box' }} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && make(kinds[0])} />
      {label && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginTop: 4 }}>
          {kinds.map((kind) => (
            <button key={kind} type="button" title={kind === 'named' ? 'For one Pokémon: every When and Then finds it by this' : kinds[0] === 'moment' && kind !== 'moment' ? 'Kept for each Pokémon' : undefined} className={kinds.length === 1 ? 'primary' : undefined} onClick={() => make(kind)}>
              ＋ {KIND_NAMES[kind]}
            </button>
          ))}
          <span className="muted" style={{ fontSize: 12, alignSelf: 'center' }}>
            in {folder}
          </span>
        </div>
      )}
    </div>
  );
};

const Recorded = ({ memoryKey, uses, data }: { memoryKey: string | undefined; uses: MemoryUse[]; data: WorldLogicData }) => (
  <div style={{ padding: 16, overflowY: 'auto', flex: 1 }}>
    {memoryKey !== undefined && uses.length > 0 && (
      <>
        <h3>{describeKey(memoryKey, data)}</h3>
        <UsedBy uses={uses} data={data} recorded />
        {!memoryThing(memoryKey.split(':')[0]) && <div className="muted">A signal of your own: some Then or event has to send it.</div>}
      </>
    )}
    <div className="muted" style={{ maxWidth: 560 }}>
      The game writes these down by itself: talks, visits, battles, items, quests, choices. There is nothing to set up, and the player never sees them. The list shows what something in your game asks about.
    </div>
  </div>
);

/** What would not work, and what is only worth knowing; below it the parts few projects need */
type Text = (id: number | null) => string;
const Problems = ({ problems, data, onOpen, edits, text }: { problems: MemoryProblem[]; data: WorldLogicData; onOpen: (uid: number) => void; edits: MemoryEdits; text: Text }) => {
  const list = (level: MemoryProblem['level']) => problems.filter((problem) => problem.level === level);
  const render = (problem: MemoryProblem, i: number) => (
    <div key={i} style={{ margin: '4px 0' }}>
      {problem.uid !== undefined && (
        <button type="button" onClick={() => onOpen(problem.uid as number)}>
          {data.row(problem.uid)?.name}
        </button>
      )}{' '}
      <span className={problem.level === 'warning' ? 'warn' : 'muted'}>{problem.text}</span>
    </div>
  );
  const info = list('info');
  return (
    <div style={{ padding: 16, overflowY: 'auto', flex: 1 }}>
      <WorldSection title="Would not work">
        {!list('warning').length && <div className="muted">Nothing found.</div>}
        {list('warning').slice(0, 200).map(render)}
      </WorldSection>
      <WorldSection title="Worth knowing" hint="Not wrong: often simply not finished. RPG Maker events are not looked into.">
        {!info.length && <div className="muted">Nothing.</div>}
        {info.slice(0, 200).map(render)}
        {info.length > 200 && <div className="muted">…and {info.length - 200} more.</div>}
      </WorldSection>
      <Settings edits={edits} text={text} />
    </div>
  );
};

const Settings = ({ edits, text }: { edits: MemoryEdits; text: Text }) => {
  const { groups, ids, update } = useWorldStates();
  const [status, setStatus] = useState('');
  const runImport = () => {
    if (!edits.sources) return setStatus('RPG Maker’s file is not read yet, or there is none.');
    const result = importWorldStates(groups, ids, edits.sources);
    const { switches, variables } = result.added;
    if (!(switches + variables)) return setStatus('Nothing new: everything with a name is already in Memory.');
    update({ changed: result.changed, ids: result.ids });
    return setStatus(`${switches} switches and ${variables} variables from RPG Maker. Remember to save.`);
  };
  return (
    <Fold title="Details" summary="names of the journal, days away, import from RPG Maker">
      <WorldSection title="The journal" hint="Its button is in the game’s menu once there is something to read. The pages are behind Y, after the quests; a page with nothing on it is not there.">
        {JOURNAL_NAMES.map(({ page, label, about, usual }) => (
          <label key={page} style={{ display: 'flex', gap: 6, alignItems: 'center', margin: '4px 0' }}>
            <span className="muted" style={{ width: 170 }}>
              {label}
            </span>
            <TextField ariaLabel={about} placeholder={usual} value={text(edits.journal?.[page] ?? null)} onCommit={(value) => edits.setPageTitle(page, value)} />
          </label>
        ))}
      </WorldSection>
      <WorldSection title="Coming back after a break" hint="Only when the game follows the computer’s clock. With the game’s own clock every day counts.">
        At most <NumberField label="Days away" value={edits.daysAway ?? DAYS_AWAY} min={1} max={366} onChange={(days) => edits.setDaysAway(days ?? DAYS_AWAY)} /> days count for what changes each day, so nobody returns to a ruined game.
      </WorldSection>
      <WorldSection title="Import" hint="Named switches and variables of RPG Maker keep their numbers. Safe to run again.">
        <button type="button" onClick={runImport}>
          Import RPG Maker switches and variables
        </button>{' '}
        <span className="muted">{status}</span>
        <div className="muted" style={{ marginTop: 6 }}>
          Next free: switch {ids.nextSwitch}, variable {ids.nextVariable}.
        </div>
      </WorldSection>
    </Fold>
  );
};

/** Words of the journal the author can change */
const JOURNAL_NAMES = [
  { page: 'menu', label: 'Button in the menu', about: 'Name of the button in the menu', usual: 'Journal' },
  { page: 'facts', label: 'Facts the player knows', about: 'Name of the page of facts', usual: 'What I know' },
  { page: 'standing', label: 'Meters the player sees', about: 'Name of the page of meters', usual: 'Standing' },
] as const;

/** World › Memory: everything the game knows (H4.2, replaces Database › World state) */
export const MemoryPage = () => (
  <WorldShell>
    <WorldBoundary title="Memory">
      <Memory />
    </WorldBoundary>
  </WorldShell>
);
