import React, { useState } from 'react';
import type { StudioQuestDesign, StudioQuestReward, StudioQuestTarget } from '@modelEntities/quest';
import { newEffect, type StudioCondition, type StudioEffect } from '@modelEntities/worldLogic';
import { ConditionEditor } from '@components/worldLogic/ConditionEditor';
import { EffectEditor, EffectRow } from '@components/worldLogic/EffectEditor';
import { NumberField } from '@components/worldLogic/fields';
import type { WorldLogicData } from '@components/worldLogic/worldLogicData';
import { TextField } from '@components/worldLogic/WorldShell';
import { describeCondition, describeEffect } from '@components/world/event/commands/world/worldCommandSummary';
import { targetFromKey, targetKey } from '@utils/quests/questDesign';

export const Row = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <div style={{ display: 'flex', gap: 8, alignItems: 'center', margin: '6px 0', flexWrap: 'wrap' }}>
    <span className="muted" style={{ width: 90, flex: 'none' }}>
      {label}
    </span>
    {children}
  </div>
);

/** A part of a card that opens on demand; its summary says what is inside */
export const Fold = ({ title, summary, children, startOpen }: { title: string; summary?: string; children: React.ReactNode; startOpen?: boolean }) => {
  const [open, setOpen] = useState(!!startOpen);
  return (
    <div style={{ margin: '6px 0' }}>
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}>
        {open ? '▾' : '▸'} {title}
      </button>{' '}
      {!open && <span className="muted">{summary}</span>}
      {open && <div style={{ padding: '6px 0 0 8px' }}>{children}</div>}
    </div>
  );
};

/** Effects, folded to one line per effect */
export const EffectsFold = ({ title, value, onChange, data, silent }: { title: string; value: StudioEffect[]; onChange: (value: StudioEffect[]) => void; data: WorldLogicData; silent?: boolean }) => (
  <Fold title={title} summary={value.length ? value.map((effect) => describeEffect(effect, data)).join('; ') : 'nothing'}>
    <EffectEditor value={value} onChange={onChange} data={data} silent={silent} />
  </Fold>
);

/** A condition that may be absent */
export const OptionalCondition = ({
  label,
  none,
  value,
  onChange,
  data,
}: {
  label: string;
  none: string;
  value: StudioCondition | null;
  onChange: (value: StudioCondition | null) => void;
  data: WorldLogicData;
}) =>
  value === null ? (
    <div className="muted">
      {none}{' '}
      <button type="button" aria-label={label} onClick={() => onChange({ all: [] })}>
        ＋ Condition
      </button>
    </div>
  ) : (
    <Fold title={label} summary={describeCondition(value, data)} startOpen={'all' in value && !value.all.length}>
      <ConditionEditor value={value} onChange={onChange} data={data} />
      <button type="button" onClick={() => onChange(null)}>
        Remove the condition
      </button>
    </Fold>
  );

/** "3 in-game days", or no limit */
export const TimeLimitField = ({ value, onChange, from }: { value: { days: number } | null; onChange: (value: { days: number } | null) => void; from: string }) => (
  <>
    <NumberField label="Days" value={value?.days} min={1} optional onChange={(days) => onChange(days ? { days } : null)} />
    <span className="muted">{value ? `in-game day${value.days > 1 ? 's' : ''} from ${from}, until midnight` : 'empty = no limit'}</span>
  </>
);

/** Where to go: a stage, an ending, or failing the quest */
export const TargetSelect = ({
  design,
  value,
  onChange,
  none,
  label,
  stageName,
}: {
  design: StudioQuestDesign;
  value: StudioQuestTarget | null;
  onChange: (value: StudioQuestTarget | null) => void;
  none: string;
  label: string;
  stageName: (key: string) => string;
}) => {
  const key = targetKey(value) ?? '';
  const known = ['', 'fail', ...design.stages.map((s) => `stage:${s.key}`), ...design.endings.map((e) => `ending:${e.key}`)];
  return (
    <select aria-label={label} value={key} onChange={(e) => onChange(e.target.value ? targetFromKey(e.target.value) : null)}>
      <option value="">{none}</option>
      {!known.includes(key) && <option value={key}>{key.split(':')[1]} (missing)</option>}
      <optgroup label="Stages">
        {design.stages.map((stage) => (
          <option key={stage.key} value={`stage:${stage.key}`}>
            {stageName(stage.key)}
          </option>
        ))}
      </optgroup>
      <optgroup label="The quest ends">
        {design.endings.map((ending) => (
          <option key={ending.key} value={`ending:${ending.key}`}>
            finished: {ending.key}
          </option>
        ))}
        <option value="fail">failed</option>
      </optgroup>
    </select>
  );
};

/** A change of the first number (trust, standing…) is what rewards mostly are; an item when the project has no number yet */
const firstReward = (data: WorldLogicData): StudioEffect => {
  const number = data.rows.find((row) => row.entry.type === 'number');
  return number ? newEffect('add_state', number.entry.uid) : newEffect('give_item');
};

/** Changes given at the end, each hidden from the journal unless shown */
export const RewardList = ({
  value,
  onChange,
  data,
  text,
  onLabel,
}: {
  value: StudioQuestReward[];
  onChange: (value: StudioQuestReward[]) => void;
  data: WorldLogicData;
  text: (id: number | null) => string;
  /** stores the text shown for reward i */
  onLabel: (index: number, label: string) => void;
}) => {
  const set = (index: number, patch: Partial<StudioQuestReward>) => onChange(value.map((reward, i) => (i === index ? { ...reward, ...patch } : reward)));
  return (
    <div>
      {value.map((reward, i) => (
        <div key={i} style={{ borderBottom: '1px solid var(--line)', padding: '4px 0' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
            <EffectRow value={reward.effect} onChange={(effect) => set(i, { effect })} data={data} />
            <button type="button" className="danger" title="Remove reward" style={{ marginLeft: 'auto' }} onClick={() => onChange(value.filter((_, j) => j !== i))}>
              ✕
            </button>
          </div>
          <div style={{ display: 'flex', gap: 6, alignItems: 'center', marginTop: 4 }}>
            <label title="Off: the player is not told about this change">
              <input type="checkbox" aria-label="Show in the journal" checked={reward.show} onChange={(e) => set(i, { show: e.target.checked })} /> show in the journal
            </label>
            {reward.show && <TextField value={text(reward.label)} placeholder="Reward text (empty = automatic)" onCommit={(label) => onLabel(i, label)} style={{ flex: 1 }} />}
          </div>
        </div>
      ))}
      <button type="button" style={{ marginTop: 6 }} onClick={() => onChange([...value, { effect: firstReward(data), show: false, label: null }])}>
        ＋ Reward or change
      </button>
    </div>
  );
};
