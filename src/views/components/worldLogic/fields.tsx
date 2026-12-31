import React, { useId } from 'react';
import type { z } from 'zod';
import type { StudioWorldStateEntry, StudioWorldStateScope } from '@modelEntities/worldState';
import { PickSelect, type PickOption } from './PickSelect';
import { namedWho } from '@modelEntities/pokemonAsk';
import { WHO_LABELS } from '@utils/memory/pokemonQuestions';

type StateValue = boolean | number | string | (boolean | number | string)[];

/** Value of a world state entry, shaped by its type (on/off, number, one of the choices, text) */
export const StateValueInput = ({
  entry,
  value,
  onChange,
  multiple,
}: {
  entry: StudioWorldStateEntry;
  value: StateValue;
  onChange: (value: StateValue) => void;
  multiple?: boolean;
}) => {
  if (entry.type === 'flag') {
    return (
      <select aria-label="Value" value={value === true ? 'on' : 'off'} onChange={(e) => onChange(e.target.value === 'on')}>
        <option value="on">on</option>
        <option value="off">off</option>
      </select>
    );
  }
  if (entry.type === 'choice') {
    const choices = entry.choices ?? [];
    if (multiple) {
      const picked = Array.isArray(value) ? value.map(String) : [];
      return (
        <>
          {choices.map((choice) => (
            <label key={choice}>
              <input
                type="checkbox"
                checked={picked.includes(choice)}
                onChange={(e) => onChange(e.target.checked ? [...picked, choice] : picked.filter((c) => c !== choice))}
              />
              {choice}
            </label>
          ))}
        </>
      );
    }
    const name = typeof value === 'number' ? choices[value] : String(value);
    return (
      <select aria-label="Value" value={name} onChange={(e) => onChange(e.target.value)}>
        {choices.map((choice) => (
          <option key={choice} value={choice}>
            {choice}
          </option>
        ))}
      </select>
    );
  }
  if (entry.type === 'text') return <input aria-label="Value" value={String(value)} onChange={(e) => onChange(e.target.value)} />;
  return (
    <NumberField
      label={entry.type === 'reference' ? `${entry.refKind} id` : 'Value'}
      value={typeof value === 'number' ? value : 0}
      min={entry.min}
      max={entry.max}
      onChange={(n) => onChange(n ?? 0)}
    />
  );
};

const OWNER_HINT: Record<StudioWorldStateScope, string> = {
  global: '',
  event: 'this event, or map_id,event_id',
  character: 'this character, or a character db_symbol',
  map: 'this map, or a map id',
  quest: 'this quest, or a quest db_symbol',
  pokemon: 'the Pokémon a When found last, everybody in the party, or the first in it',
};

type OwnerNames = { named?: { entry: { uid: number }; name: string }[]; speakers: { key: string; name: string }[]; maps: { id: number; label: string }[]; quests: string[]; questName: (symbol: string) => string };
const ownerOptions = (scope: StudioWorldStateScope, data: OwnerNames): PickOption[] | undefined => {
  if (scope === 'character') return data.speakers.filter(({ key }) => !key.startsWith('@')).map(({ key, name }) => ({ id: key, label: name }));
  if (scope === 'map') return data.maps.map(({ id, label }) => ({ id: String(id), label }));
  if (scope === 'pokemon') return [{ id: 'party', label: WHO_LABELS.all }, { id: 'first', label: WHO_LABELS.first }, ...(data.named ?? []).map(({ entry, name }) => ({ id: namedWho(entry.uid) as string, label: `“${name}”, the one with this name in the story` }))];
  if (scope === 'quest') return data.quests.map((id) => ({ id, label: data.questName(id) }));
  return undefined;
};

/** Whose value a scoped entry reads or writes: "this" (the running event / map / character / quest) or a named owner */
export const OwnerInput = ({
  scope,
  value,
  onChange,
  data,
}: {
  scope: StudioWorldStateScope;
  data: OwnerNames;
  value: string | number | number[] | undefined;
  onChange: (owner: string | number | number[] | undefined) => void;
}) => {
  const known = ownerOptions(scope, data);
  if (known) {
    const picked = value === undefined || value === 'this' ? '' : String(value);
    return (
      <span className="muted" title={OWNER_HINT[scope]}>
        of <PickSelect label="Owner" none={scope === 'pokemon' ? WHO_LABELS.chosen : `this ${scope}`} options={known} value={picked} onChange={(id) => onChange(!id ? undefined : scope === 'map' ? Number(id) : id)} />
      </span>
    );
  }
  const text = value === undefined ? 'this' : Array.isArray(value) ? value.join(',') : String(value);
  const parse = (raw: string) => {
    const t = raw.trim();
    if (!t || t === 'this') return undefined;
    if (scope === 'event' && /^\d+\s*,\s*\d+$/.test(t)) return t.split(',').map((n) => Number(n));
    if (scope === 'map' && /^\d+$/.test(t)) return Number(t);
    return t;
  };
  return (
    <label className="muted" title={OWNER_HINT[scope]}>
      of <input aria-label="Owner" style={{ width: 120 }} placeholder={OWNER_HINT[scope]} defaultValue={text} key={text} onBlur={(e) => onChange(parse(e.target.value))} />
    </label>
  );
};

/** Text field with suggestions (quests, items, Pokémon); `free` allows names outside the list, `optional` an empty one */
export const SymbolInput = ({
  label,
  list,
  value,
  onChange,
  free,
  optional,
}: {
  label: string;
  list: string[];
  value: string;
  onChange: (v: string) => void;
  free?: boolean;
  optional?: boolean;
}) => {
  const id = useId();
  const unknown = !free && value !== '' && !list.includes(value);
  return (
    <>
      <input
        aria-label={label}
        placeholder={label}
        list={id}
        value={value}
        title={unknown ? `${value} is not in the project` : label}
        style={{ width: 150, borderColor: unknown || (value === '' && !optional) ? 'var(--warning)' : undefined }}
        onChange={(e) => onChange(e.target.value.trim())}
      />
      <datalist id={id}>
        {list.slice(0, 2000).map((symbol) => (
          <option key={symbol} value={symbol} />
        ))}
      </datalist>
    </>
  );
};

/** A stage or an ending of a quest */
export const QuestWordSelect = ({ label, list, value, onChange, none }: { label: string; list: string[]; value: string | undefined; onChange: (v: string) => void; none?: string }) => (
  <select aria-label={label} value={value ?? ''} style={{ borderColor: !none && !value ? 'var(--warning)' : undefined }} onChange={(e) => onChange(e.target.value)}>
    <option value="">{none ?? `pick a ${label.toLowerCase()}…`}</option>
    {value && !list.includes(value) && <option value={value}>{value} (missing)</option>}
    {list.map((word) => (
      <option key={word} value={word}>
        {word}
      </option>
    ))}
  </select>
);

type ObjectiveRef = { key?: string; index?: number };

/** An objective of a quest: named by its key, or by its position in quests that have no keys yet */
export const ObjectiveSelect = ({
  objectives,
  value,
  onChange,
}: {
  objectives: { key?: string; label: string }[];
  value: ObjectiveRef;
  onChange: (ref: ObjectiveRef) => void;
}) => {
  const current = value.key ?? String(value.index ?? 0);
  const options = objectives.length ? objectives : [{ label: 'objective 1' }];
  const missing = value.key !== undefined && !objectives.some((o) => o.key === value.key);
  // an older reference by position shows the objective it means
  const shown = value.key === undefined ? objectives[value.index ?? 0]?.key ?? current : current;
  return (
    <select
      aria-label="Objective"
      value={shown}
      onChange={(e) => onChange(/^\d+$/.test(e.target.value) ? { key: undefined, index: Number(e.target.value) } : { key: e.target.value, index: undefined })}
    >
      {missing && <option value={current}>{current || 'pick an objective…'} {current && '(missing)'}</option>}
      {options.map((objective, i) => (
        <option key={i} value={objective.key ?? String(i)}>
          {objective.label}
        </option>
      ))}
    </select>
  );
};

/** Whole-number field; `optional` lets it be empty (undefined) */
export const NumberField = ({
  label,
  value,
  onChange,
  min,
  max,
  optional,
  width = 80,
}: {
  label: string;
  value: number | undefined;
  onChange: (value: number | undefined) => void;
  min?: number;
  max?: number;
  optional?: boolean;
  width?: number;
}) => (
  <input
    type="number"
    aria-label={label}
    title={label}
    style={{ width }}
    value={value ?? ''}
    min={min}
    max={max}
    onChange={(e) => {
      if (e.target.value === '') return onChange(optional ? undefined : 0);
      let n = Math.round(Number(e.target.value));
      if (Number.isNaN(n)) return undefined;
      if (min !== undefined) n = Math.max(min, n);
      if (max !== undefined) n = Math.min(max, n);
      return onChange(n);
    }}
  />
);

/** Readable list of zod issues */
export const zodProblems = (result: z.SafeParseReturnType<unknown, unknown>): string[] =>
  result.success ? [] : [...new Set(result.error.issues.map((issue) => `${issue.path.join('.') || 'value'}: ${issue.message}`))];
