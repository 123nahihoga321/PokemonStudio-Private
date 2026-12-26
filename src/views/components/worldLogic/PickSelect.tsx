import React, { useMemo, useState } from 'react';

export type PickOption = { id: string; label: string };
type Props = {
  label: string;
  options: PickOption[];
  value: string;
  onChange: (id: string) => void;
  /** text of the empty choice; without it nothing can be un-picked */
  none?: string;
  /** an empty choice is marked as missing */
  required?: boolean;
  style?: React.CSSProperties;
};

/** Above this, a plain list is slow to open and to read: the picker gets a search field */
const SEARCH_FROM = 40;
const SHOWN = 60;

/** Picks one thing by its readable name: a plain list when short, a search when long */
export const PickSelect = ({ label, options, value, onChange, none, required, style }: Props) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const current = options.find((option) => option.id === value);
  const matches = useMemo(() => {
    if (!open) return [];
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    return options.filter((option) => words.every((word) => `${option.label} ${option.id}`.toLowerCase().includes(word))).slice(0, SHOWN);
  }, [open, query, options]);
  const border = (required && !value) || (value && !current) ? 'var(--warning)' : undefined;

  if (options.length <= SEARCH_FROM)
    return (
      <select aria-label={label} title={label} value={value} style={{ borderColor: border, maxWidth: 240, ...style }} onChange={(e) => onChange(e.target.value)}>
        {(none !== undefined || !value) && <option value="">{none ?? `pick: ${label.toLowerCase()}…`}</option>}
        {value && !current && <option value={value}>{value} (missing)</option>}
        {options.map((option) => (
          <option key={option.id} value={option.id}>
            {option.label}
          </option>
        ))}
      </select>
    );

  const pick = (id: string) => {
    onChange(id);
    setOpen(false);
    setQuery('');
  };
  return (
    <span style={{ position: 'relative', display: 'inline-block', ...style }}>
      <button type="button" aria-label={label} aria-expanded={open} title={label} style={{ border: `1px solid ${border ?? 'var(--line)'}`, textAlign: 'left', maxWidth: 240 }} onClick={() => setOpen(!open)}>
        {current?.label ?? (value ? `${value} (missing)` : none ?? `pick: ${label.toLowerCase()}…`)} ▾
      </button>
      {open && (
        <div style={{ position: 'absolute', zIndex: 20, top: '100%', left: 0, width: 280, background: 'var(--card)', border: '1px solid var(--line)', borderRadius: 8, padding: 6 }}>
          <input
            autoFocus
            aria-label={`Search: ${label}`}
            placeholder="Search"
            value={query}
            style={{ width: '100%', boxSizing: 'border-box' }}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') setOpen(false);
              if (e.key === 'Enter' && matches[0]) pick(matches[0].id);
            }}
          />
          <div style={{ maxHeight: 260, overflowY: 'auto', marginTop: 4 }}>
            {none !== undefined && !query && <Choice text={none} muted onPick={() => pick('')} />}
            {matches.map((option) => (
              <Choice key={option.id} text={option.label} picked={option.id === value} onPick={() => pick(option.id)} />
            ))}
            {!matches.length && <div className="muted">Nothing found.</div>}
            {matches.length === SHOWN && <div className="muted">Type to see more.</div>}
          </div>
        </div>
      )}
    </span>
  );
};

const Choice = ({ text, picked, muted, onPick }: { text: string; picked?: boolean; muted?: boolean; onPick: () => void }) => (
  <div
    role="option"
    aria-selected={!!picked}
    className={muted ? 'muted' : undefined}
    style={{ padding: '4px 6px', cursor: 'pointer', borderRadius: 6, background: picked ? 'var(--primary-soft)' : undefined, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
    onClick={onPick}
  >
    {text}
  </div>
);
