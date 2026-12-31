import React, { useMemo, useState } from 'react';
import type { StudioWorldStateEntry, StudioWorldStateType } from '@modelEntities/worldState';
import { lastMemoryFolder, splitMemoryName, useMemoryEdits, type MemoryKind } from '@hooks/useMemoryEdits';
import { filterWorldStateRows, type WorldStateRow } from '@utils/worldState/worldStateUtils';

type StatePickerProps = {
  rows: WorldStateRow[];
  /** uid of the picked entry */
  value: number | undefined;
  /** entry: also there for one that was just made */
  onChange: (uid: number, entry: StudioWorldStateEntry) => void;
  /** only entries of these types */
  types?: StudioWorldStateType[];
  /** only what is kept for each Pokémon, or everything else (P1.2); not said: both */
  kept?: 'pokemon' | 'not pokemon';
};

export const TYPE_MARK: Record<StudioWorldStateType, string> = { flag: '⚑', number: '#', choice: '☰', reference: '→', text: 'T', situation: '◆', fact: '✎', moment: '❖', named: '☆' };
export const memoryMark = (entry: StudioWorldStateEntry) => (entry.meter ? '◐' : TYPE_MARK[entry.type]);
export const KIND_NAMES: Record<MemoryKind, string> = { flag: 'yes / no', number: 'number', meter: 'meter', choice: 'choice', text: 'text', situation: 'situation', fact: 'fact', moment: 'moment', named: 'name of a Pokémon' };
const KEPT = { global: 'once for the game', character: 'for each character', map: 'for each map', quest: 'for each quest', pokemon: 'for each Pokémon' } as const;
const NEW_KINDS: MemoryKind[] = ['flag', 'number', 'meter', 'choice', 'text'];

/** Picks one thing in Memory by its name, tags or description, or makes it on the spot; shows at most 50 matches, so 10,000 stay instant */
export const StatePicker = ({ rows, value, onChange, types, kept }: StatePickerProps) => {
  const [open, setOpen] = useState(false);
  const current = rows.find((row) => row.entry.uid === value);
  return (
    <span style={{ position: 'relative', display: 'inline-block' }}>
      <button type="button" title="Pick from Memory" onClick={() => setOpen(!open)} style={{ minWidth: 160, textAlign: 'left' }}>
        {current ? `${memoryMark(current.entry)} ${current.name}` : value ? '⚠ pick from Memory…' : 'Pick from Memory…'}
      </button>
      {open && (
        <Choices
          rows={rows}
          types={types}
          only={kept}
          value={value}
          onPick={(uid, entry) => {
            onChange(uid, entry);
            setOpen(false);
          }}
          onClose={() => setOpen(false)}
        />
      )}
    </span>
  );
};

const Choices = ({ rows, value, types, only: which, onPick, onClose }: { rows: WorldStateRow[]; value: number | undefined; types?: StudioWorldStateType[]; only: StatePickerProps['kept']; onPick: StatePickerProps['onChange']; onClose: () => void }) => {
  const { create } = useMemoryEdits();
  const [query, setQuery] = useState('');
  const [kept, setKept] = useState<keyof typeof KEPT>(which === 'pokemon' ? 'pokemon' : 'global');
  const pool = useMemo(() => (types || which ? rows.filter(({ entry }) => (!types || types.includes(entry.type)) && (!which || (which === 'pokemon') === (entry.scope === 'pokemon'))) : rows), [rows, types, which]);
  const matches = useMemo(() => filterWorldStateRows(pool, query, 50), [pool, query]);
  // facts, moments and names are the same for the whole game: there is only the one thing to make
  const only = types?.[0] === 'fact' || types?.[0] === 'moment' || types?.[0] === 'named' ? types[0] : undefined;
  const kinds: readonly MemoryKind[] = only ? [only] : NEW_KINDS.filter((kind) => !types || types.includes(kind === 'meter' ? 'number' : (kind as StudioWorldStateType)));
  const { label } = splitMemoryName(query);
  const make = (kind: MemoryKind) => {
    const entry = create({ kind, name: query, scope: only ? 'global' : kept });
    onPick(entry.uid, entry);
  };
  return (
    <div style={{ position: 'absolute', zIndex: 20, top: '100%', left: 0, width: 360, background: 'var(--card)', border: '1px solid var(--line)', borderRadius: 8, padding: 6 }}>
      <input
        autoFocus
        placeholder="Search, or type a new name"
        aria-label="Search Memory"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Escape') onClose();
          if (e.key === 'Enter' && matches[0]) onPick(matches[0].entry.uid, matches[0].entry);
        }}
        style={{ width: '100%', boxSizing: 'border-box' }}
      />
      <div style={{ maxHeight: 240, overflowY: 'auto', marginTop: 4 }}>
        {matches.map((row) => (
          <div
            key={row.entry.uid}
            role="option"
            aria-selected={row.entry.uid === value}
            title={row.fullName}
            onClick={() => onPick(row.entry.uid, row.entry)}
            style={{ padding: '3px 6px', cursor: 'pointer', borderRadius: 4, background: row.entry.uid === value ? 'var(--primary-soft)' : undefined }}
          >
            <span className="muted">{memoryMark(row.entry)}</span> {row.name}
            {row.entry.scope !== 'global' && <span className="muted"> · {row.entry.scope === 'pokemon' ? KEPT.pokemon : `for each ${row.entry.scope}`}</span>}
          </div>
        ))}
        {!matches.length && <div className="muted" style={{ padding: 6 }}>{query ? 'Nothing has that name.' : which === 'pokemon' ? 'Nothing is kept for each Pokémon yet: type a name.' : 'Nothing in Memory yet: type a name.'}</div>}
        {matches.length === 50 && <div className="muted" style={{ padding: 6 }}>First 50 shown; type more to narrow.</div>}
      </div>
      {label && (
        <div style={{ borderTop: '1px solid var(--line)', marginTop: 4, paddingTop: 6 }} aria-label="Make a new one">
          <div>
            New “{label}”{only ? (only === 'named' ? ', for one Pokémon' : ': its words are written on the Memory page') : which === 'pokemon' ? `, kept ${KEPT.pokemon}` : ', kept '}
            {!only && which !== 'pokemon' && (
              <select aria-label="Kept" value={kept} onChange={(e) => setKept(e.target.value as keyof typeof KEPT)}>
                {Object.entries(KEPT).filter(([scope]) => which !== 'not pokemon' || scope !== 'pokemon').map(([scope, words]) => (
                  <option key={scope} value={scope}>
                    {words}
                  </option>
                ))}
              </select>
            )}
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginTop: 4 }}>
            {kinds.map((kind) => (
              <button key={kind} type="button" onClick={() => make(kind)}>
                ＋ {KIND_NAMES[kind]}
              </button>
            ))}
          </div>
          <div className="muted" style={{ marginTop: 4, fontSize: 12 }}>
            In the folder {splitMemoryName(query).folder}{query.includes('/') ? '' : '; for another one write folder/name'}.
          </div>
        </div>
      )}
      {!label && <div className="muted" style={{ fontSize: 12, padding: '4px 6px 0' }}>A new name goes to the folder {lastMemoryFolder()}.</div>}
    </div>
  );
};
