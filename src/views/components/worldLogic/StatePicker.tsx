import React, { useMemo, useState } from 'react';
import type { StudioWorldStateType } from '@modelEntities/worldState';
import { filterWorldStateRows, type WorldStateRow } from '@utils/worldState/worldStateUtils';

type StatePickerProps = {
  rows: WorldStateRow[];
  /** uid of the picked entry */
  value: number | undefined;
  onChange: (uid: number) => void;
  /** only entries of these types */
  types?: StudioWorldStateType[];
};

const TYPE_MARK: Record<StudioWorldStateType, string> = { flag: '⚑', number: '#', choice: '☰', reference: '→', text: 'T' };

/** Picks one world state entry by searching its name, tags or description; shows at most 50 matches, so 10,000 entries stay instant */
export const StatePicker = ({ rows, value, onChange, types }: StatePickerProps) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const pool = useMemo(() => (types ? rows.filter((row) => types.includes(row.entry.type)) : rows), [rows, types]);
  const current = rows.find((row) => row.entry.uid === value);
  const matches = useMemo(() => (open ? filterWorldStateRows(pool, query, 50) : []), [open, pool, query]);
  return (
    <span style={{ position: 'relative', display: 'inline-block' }}>
      <button type="button" title="Pick a world state entry" onClick={() => setOpen(!open)} style={{ minWidth: 160, textAlign: 'left' }}>
        {current ? `${TYPE_MARK[current.entry.type]} ${current.fullName}` : value ? `⚠ missing entry #${value}` : 'Pick world state…'}
      </button>
      {open && (
        <div
          style={{ position: 'absolute', zIndex: 20, top: '100%', left: 0, width: 360, background: 'var(--card)', border: '1px solid var(--line)', borderRadius: 8, padding: 6 }}
        >
          <input autoFocus placeholder="Search name, tag or description" aria-label="Search world state" value={query} onChange={(e) => setQuery(e.target.value)} style={{ width: '100%', boxSizing: 'border-box' }} />
          <div style={{ maxHeight: 260, overflowY: 'auto', marginTop: 4 }}>
            {matches.map((row) => (
              <div
                key={row.entry.uid}
                role="option"
                aria-selected={row.entry.uid === value}
                onClick={() => {
                  onChange(row.entry.uid);
                  setOpen(false);
                }}
                style={{ padding: '3px 6px', cursor: 'pointer', borderRadius: 4, background: row.entry.uid === value ? 'var(--primary-soft)' : undefined }}
              >
                <span className="muted">{TYPE_MARK[row.entry.type]}</span> {row.fullName}
                {row.entry.scope !== 'global' && <span className="muted"> · per {row.entry.scope}</span>}
              </div>
            ))}
            {!matches.length && <div className="muted" style={{ padding: 6 }}>Nothing matches.</div>}
            {matches.length === 50 && <div className="muted" style={{ padding: 6 }}>First 50 shown; type more to narrow.</div>}
          </div>
        </div>
      )}
    </span>
  );
};
