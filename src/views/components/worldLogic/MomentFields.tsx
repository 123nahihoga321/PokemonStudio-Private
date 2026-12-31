import React, { useState } from 'react';
import type { StudioNamedWho } from '@modelEntities/pokemonAsk';
import { NO_ENTRY, type StudioEffect, type StudioMomentFor } from '@modelEntities/worldLogic';
import { SymbolInput, NumberField } from './fields';
import { StatePicker } from './StatePicker';
import { WhichPokemon } from './WhichPokemon';
import { CommitInput } from './WorldShell';
import type { WorldLogicData } from './worldLogicData';

// Pokémon in a Then (P1.1): "[everybody in the party] will remember [The night the camp burned]", and a Pokémon that is given with a past

const MOMENT_FOR_LABELS: [Exclude<StudioMomentFor, StudioNamedWho>, string][] = [['party', 'everybody in the party'], ['first', 'the first in the party'], ['chosen', 'the chosen one']];

export const MomentChange = ({ value, onChange, data }: { value: Extract<StudioEffect, { kind: 'moment' }>; onChange: (value: StudioEffect) => void; data: WorldLogicData }) => (
  <>
    <WhichPokemon label="Who remembers it" options={MOMENT_FOR_LABELS} value={value.who} onChange={(who) => onChange({ ...value, who })} data={data} />
    will remember
    <StatePicker rows={data.moments} types={['moment']} value={value.uid} onChange={(uid) => onChange({ ...value, uid })} />
    <span className="muted">{value.who === 'chosen' ? 'the Pokémon a When found last' : 'once; eggs do not'}</span>
  </>
);

export const GivePokemon = ({ value, onChange, data }: { value: Extract<StudioEffect, { kind: 'give_pokemon' }>; onChange: (value: StudioEffect) => void; data: WorldLogicData }) => {
  const past = value.past ?? [];
  const setPast = (next: number[]) => onChange({ ...value, past: next.length ? next : undefined });
  const [open, setOpen] = useState(!!value.nickname || past.length > 0 || value.name !== undefined);
  return (
    <>
      <SymbolInput label="Pokémon" list={data.creatures} value={value.pokemon} onChange={(pokemon) => onChange({ ...value, pokemon })} />
      level <NumberField label="Level" value={value.level} min={1} max={1000} onChange={(level) => onChange({ ...value, level: level ?? 1 })} />
      <label>
        <input type="checkbox" checked={!!value.shiny} onChange={(e) => onChange({ ...value, shiny: e.target.checked || undefined })} /> shiny
      </label>
      {!open && (
        <button type="button" title="A nickname, a name in the story by which every When and Then finds it again, and what it lived through before the player knew it" onClick={() => setOpen(true)}>
          ＋ nickname, name, past
        </button>
      )}
      {open && (
        <span style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center', width: '100%', paddingLeft: 18 }}>
          called
          <CommitInput ariaLabel="Nickname" placeholder="no nickname" value={value.nickname ?? ''} style={{ width: 120 }} onCommit={(nickname) => onChange({ ...value, nickname: nickname.trim() || undefined })} />
          <label title="Every When and Then finds it by this, whatever its nickname and wherever it is. The player cannot release or trade it">
            <input type="checkbox" aria-label="It has a name in the story" checked={value.name !== undefined} onChange={(e) => onChange({ ...value, name: e.target.checked ? NO_ENTRY : undefined })} /> in the story
          </label>
          {value.name !== undefined && <StatePicker rows={data.named} types={['named']} value={value.name} onChange={(name) => onChange({ ...value, name })} />}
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
