import React, { useState } from 'react';
import { NO_ENTRY, type StudioEffect, type StudioMomentFor } from '@modelEntities/worldLogic';
import { SymbolInput, NumberField } from './fields';
import { StatePicker } from './StatePicker';
import { CommitInput } from './WorldShell';
import type { WorldLogicData } from './worldLogicData';

// Pokémon in a Then (P1.1): "[everybody in the party] will remember [The night the camp burned]", and a Pokémon that is given with a past

export const MOMENT_FOR_LABELS: Record<StudioMomentFor, string> = { party: 'everybody in the party', first: 'the first in the party', chosen: 'the chosen one' };

export const MomentChange = ({ value, onChange, data }: { value: Extract<StudioEffect, { kind: 'moment' }>; onChange: (value: StudioEffect) => void; data: WorldLogicData }) => (
  <>
    <select aria-label="Who remembers it" value={value.who} onChange={(e) => onChange({ ...value, who: e.target.value as StudioMomentFor })}>
      {Object.entries(MOMENT_FOR_LABELS).map(([who, label]) => (
        <option key={who} value={who}>
          {label}
        </option>
      ))}
    </select>
    will remember
    <StatePicker rows={data.moments} types={['moment']} value={value.uid} onChange={(uid) => onChange({ ...value, uid })} />
    <span className="muted">{value.who === 'chosen' ? 'the Pokémon a When found last' : 'once; eggs do not'}</span>
  </>
);

export const GivePokemon = ({ value, onChange, data }: { value: Extract<StudioEffect, { kind: 'give_pokemon' }>; onChange: (value: StudioEffect) => void; data: WorldLogicData }) => {
  const past = value.past ?? [];
  const setPast = (next: number[]) => onChange({ ...value, past: next.length ? next : undefined });
  const [open, setOpen] = useState(!!value.nickname || past.length > 0);
  return (
    <>
      <SymbolInput label="Pokémon" list={data.creatures} value={value.pokemon} onChange={(pokemon) => onChange({ ...value, pokemon })} />
      level <NumberField label="Level" value={value.level} min={1} max={1000} onChange={(level) => onChange({ ...value, level: level ?? 1 })} />
      <label>
        <input type="checkbox" checked={!!value.shiny} onChange={(e) => onChange({ ...value, shiny: e.target.checked || undefined })} /> shiny
      </label>
      {!open && (
        <button type="button" title="A nickname, and what it lived through before the player knew it" onClick={() => setOpen(true)}>
          ＋ nickname, past
        </button>
      )}
      {open && (
        <span style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center', width: '100%', paddingLeft: 18 }}>
          called
          <CommitInput ariaLabel="Nickname" placeholder="no nickname" value={value.nickname ?? ''} style={{ width: 120 }} onCommit={(nickname) => onChange({ ...value, nickname: nickname.trim() || undefined })} />
          before it came
          {past.map((uid) => (
            <button key={uid} type="button" title="Take it out of its past" onClick={() => setPast(past.filter((other) => other !== uid))}>
              {data.row(uid)?.name ?? '⚠ deleted'} ✕
            </button>
          ))}
          <StatePicker key={past.length} rows={data.moments.filter(({ entry }) => !past.includes(entry.uid))} types={['moment']} value={undefined} onChange={(uid) => uid !== NO_ENTRY && setPast([...past, uid])} />
          <span className="muted">on top of its page, without a day</span>
        </span>
      )}
    </>
  );
};
