import React from 'react';
import { asksWho, type StudioCondition, type StudioConditionLeaf, type StudioEffect, type StudioFactAsk, type StudioFactChange } from '@modelEntities/worldLogic';
import { PickSelect } from './PickSelect';
import { StatePicker } from './StatePicker';
import type { WorldLogicData } from './worldLogicData';

// Facts in a When and in a Then (H4.3), read as sentences: "[The rebel camp] [was told to the player by] [this person]"

export const ASK_LABELS: Record<StudioFactAsk, string> = {
  known: 'the player knows it (heard, true or false)',
  heard: 'the player heard it, but isn’t sure yet',
  confirmed: 'the player knows it is true',
  false: 'the player knows it is false',
  from: 'the player was told it by',
  told: 'the player told it to',
  knows: 'is known by',
};
export const CHANGE_LABELS: Record<StudioFactChange, string> = {
  hear: 'the player hears it',
  confirm: 'the player learns it is true',
  refute: 'the player learns it is false',
  tell: 'the player tells it to',
  learn: 'becomes known to',
};
const changesWho = (change: StudioFactChange) => change === 'tell' || change === 'learn';

/** Whoever has lines: characters, and kinds of background people */
export const PersonSelect = ({ label = 'Who', none, value, onChange, data, without = [] }: { label?: string; none: string; value: string; onChange: (who: string) => void; data: WorldLogicData; without?: string[] }) => (
  <PickSelect
    label={label}
    none={none}
    options={data.speakers.filter(({ key }) => !without.includes(key)).map(({ key, name }) => ({ id: key, label: key.startsWith('@') ? `${name} (background)` : name }))}
    value={value === 'this' ? '' : value}
    onChange={onChange}
  />
);

/** A named character: only they can come along with the player (H5.2) */
export const CharacterSelect = ({ value, onChange, data }: { value: string | undefined; onChange: (who: string | undefined) => void; data: WorldLogicData }) => (
  <PersonSelect none="this person" value={value ?? ''} onChange={(who) => onChange(who || undefined)} data={data} without={data.speakers.map(({ key }) => key).filter((key) => key.startsWith('@'))} />
);

export const FactQuestion = ({ value, onChange, data }: { value: Extract<StudioConditionLeaf, { kind: 'fact' }>; onChange: (value: StudioConditionLeaf) => void; data: WorldLogicData }) => (
  <>
    <StatePicker rows={data.facts} types={['fact']} value={value.uid} onChange={(uid) => onChange({ ...value, uid })} />
    <select aria-label="Fact is" value={value.ask} onChange={(e) => onChange({ kind: 'fact', uid: value.uid, ask: e.target.value as StudioFactAsk, ...(asksWho(e.target.value as StudioFactAsk) && value.who && { who: value.who }) })}>
      {Object.entries(ASK_LABELS).map(([ask, label]) => (
        <option key={ask} value={ask}>
          {label}
        </option>
      ))}
    </select>
    {asksWho(value.ask) && <PersonSelect none="this person" value={value.who ?? ''} onChange={(who) => onChange({ ...value, who: who || undefined })} data={data} />}
  </>
);

export const FactChange = ({ value, onChange, data }: { value: Extract<StudioEffect, { kind: 'fact' }>; onChange: (value: StudioEffect) => void; data: WorldLogicData }) => (
  <>
    <StatePicker rows={data.facts} types={['fact']} value={value.uid} onChange={(uid) => onChange({ ...value, uid })} />
    <select aria-label="Fact changes" value={value.do} onChange={(e) => onChange({ kind: 'fact', uid: value.uid, do: e.target.value as StudioFactChange, ...(changesWho(e.target.value as StudioFactChange) && value.who && { who: value.who }) })}>
      {Object.entries(CHANGE_LABELS).map(([change, label]) => (
        <option key={change} value={change}>
          {label}
        </option>
      ))}
    </select>
    {changesWho(value.do) && <PersonSelect none="this person" value={value.who ?? ''} onChange={(who) => onChange({ ...value, who: who || undefined })} data={data} />}
    {value.do === 'hear' && <PersonSelect label="From" none="from whoever is talking" value={value.who ?? ''} onChange={(who) => onChange({ ...value, who: who || undefined })} data={data} />}
  </>
);

/** What "Option: tell a fact" fills in: offered once the player knows it, until this person was told */
export const tellingOption = (uid: number): { condition: StudioCondition; effects: StudioEffect[] } => ({
  condition: { all: [{ kind: 'fact', uid, ask: 'known' }, { not: { kind: 'fact', uid, ask: 'told' } }] },
  effects: [{ kind: 'fact', uid, do: 'tell' }],
});
