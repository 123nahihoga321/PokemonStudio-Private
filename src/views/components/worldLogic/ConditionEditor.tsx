import React from 'react';
import {
  COMPARE_OPS,
  CONDITION_LEAF_VALIDATOR,
  KNOWN_SIGNALS,
  newConditionLeaf,
  QUEST_CONDITION_STATES,
  type StudioCondition,
  type StudioConditionLeaf,
  type StudioConditionLeafKind,
} from '@modelEntities/worldLogic';
import type { WorldLogicData } from './worldLogicData';
import { StatePicker } from './StatePicker';
import { StateValueInput, ObjectiveSelect, OwnerInput, QuestWordSelect, SymbolInput, NumberField, zodProblems } from './fields';

export const CONDITION_KIND_LABELS: Record<StudioConditionLeafKind, string> = {
  state: 'World state',
  quest: 'Quest is…',
  objective: 'Quest objective done',
  item: 'Has item',
  pokemon: 'Has Pokémon in party',
  badge: 'Has badge',
  money: 'Money',
  time: 'Time of day',
  weekday: 'Day of the week',
  chance: 'Random chance',
  happened: 'Has happened',
  script: 'Ruby script',
};
const OP_LABELS: Record<string, string> = { is: 'is', eq: '=', ne: '≠', gt: '>', ge: '≥', lt: '<', le: '≤', in: 'is one of' };
const QUEST_STATE_LABELS: Record<string, string> = {
  not_started: 'not started',
  available: 'available (can start)',
  active: 'in progress',
  at_stage: 'at stage…',
  finished: 'finished',
  ended_with: 'finished with ending…',
  unrewarded: 'finished, reward not given',
  rewarded: 'rewarded',
  failed: 'failed',
};
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

type Props = { value: StudioCondition; onChange: (value: StudioCondition) => void; data: WorldLogicData };

/** Builds a condition from blocks: any world state comparison, quests, items, time… in All / Any / Not groups */
/** Problems of every block, each checked on its own so the message names the block */
export const conditionProblems = (value: StudioCondition, where = 'condition'): string[] => {
  if ('all' in value) return value.all.flatMap((child, i) => conditionProblems(child, `${where} ${i + 1}`));
  if ('any' in value) return value.any.flatMap((child, i) => conditionProblems(child, `${where} ${i + 1}`));
  if ('not' in value) return conditionProblems(value.not, where);
  const label = `${where} (${CONDITION_KIND_LABELS[value.kind] ?? value.kind})`;
  const problems = zodProblems(CONDITION_LEAF_VALIDATOR.safeParse(value)).map((problem) => `${label}: ${problem}`);
  if ((value.kind === 'quest' || value.kind === 'objective') && !value.quest) problems.push(`${label}: pick a quest`);
  if (value.kind === 'quest' && value.quest && value.is === 'at_stage' && !value.stage) problems.push(`${label}: pick a stage`);
  if (value.kind === 'quest' && value.quest && value.is === 'ended_with' && !value.ending) problems.push(`${label}: pick an ending`);
  if (value.kind === 'item' && !value.item) problems.push(`${label}: pick an item`);
  if (value.kind === 'pokemon' && !value.pokemon) problems.push(`${label}: pick a Pokémon`);
  return problems;
};

export const ConditionEditor = ({ value, onChange, data }: Props) => {
  const problems = conditionProblems(value);
  return (
    <div>
      <ConditionNode value={value} onChange={onChange} data={data} depth={0} />
      {problems.length > 0 && (
        <div className="warn" style={{ marginTop: 6 }}>
          {problems.slice(0, 5).map((problem) => (
            <div key={problem}>⚠ {problem}</div>
          ))}
        </div>
      )}
    </div>
  );
};

/** The first objective of a quest, by key when it has one */
export const firstObjective = (data: WorldLogicData, quest: string): { key?: string; index?: number } => {
  const key = data.questInfo[quest]?.objectives[0]?.key;
  return key ? { key } : { index: 0 };
};

type NodeProps = Props & { depth: number; onRemove?: () => void };

const ConditionNode = ({ value, onChange, data, depth, onRemove }: NodeProps) => {
  const remove = onRemove && (
    <button type="button" className="danger" title="Remove" onClick={onRemove}>
      ✕
    </button>
  );
  if ('not' in value) {
    return (
      <div style={{ borderLeft: '3px solid var(--warning)', paddingLeft: 8, margin: '4px 0' }}>
        <b>NOT</b> <button type="button" onClick={() => onChange(value.not)}>Remove NOT</button> {remove}
        <ConditionNode value={value.not} onChange={(inner) => onChange({ not: inner })} data={data} depth={depth + 1} />
      </div>
    );
  }
  if ('all' in value || 'any' in value) {
    const mode = 'all' in value ? 'all' : 'any';
    const children = 'all' in value ? value.all : value.any;
    const setChildren = (list: StudioCondition[]) => onChange(mode === 'all' ? { all: list } : { any: list });
    const firstUid = data.rows[0]?.entry.uid ?? 1;
    return (
      <div style={{ borderLeft: `3px solid ${depth ? 'var(--line)' : 'var(--primary)'}`, paddingLeft: 8, margin: '4px 0' }}>
        <select aria-label="Group mode" value={mode} onChange={(e) => onChange(e.target.value === 'all' ? { all: children } : { any: children })}>
          <option value="all">All of these are true</option>
          <option value="any">Any of these is true</option>
        </select>{' '}
        <button type="button" onClick={() => onChange({ not: value })}>Wrap in NOT</button> {remove}
        {!children.length && <div className="muted">{mode === 'all' ? 'Always true (no condition yet).' : 'Never true (add a condition).'}</div>}
        {children.map((child, i) => (
          <ConditionNode
            key={i}
            value={child}
            data={data}
            depth={depth + 1}
            onChange={(next) => setChildren(children.map((c, j) => (j === i ? next : c)))}
            onRemove={() => setChildren(children.filter((_, j) => j !== i))}
          />
        ))}
        <div style={{ marginTop: 4 }}>
          <select
            aria-label="Add condition"
            value=""
            onChange={(e) => e.target.value && setChildren([...children, newConditionLeaf(e.target.value as StudioConditionLeafKind, firstUid)])}
          >
            <option value="">＋ Add condition…</option>
            {Object.entries(CONDITION_KIND_LABELS).map(([kind, label]) => (
              <option key={kind} value={kind}>
                {label}
              </option>
            ))}
          </select>{' '}
          <button type="button" onClick={() => setChildren([...children, { any: [] }])}>＋ Group</button>
        </div>
      </div>
    );
  }
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center', padding: '3px 0' }}>
      <select
        aria-label="Condition kind"
        value={value.kind}
        onChange={(e) => onChange(newConditionLeaf(e.target.value as StudioConditionLeafKind, data.rows[0]?.entry.uid ?? 1))}
      >
        {Object.entries(CONDITION_KIND_LABELS).map(([kind, label]) => (
          <option key={kind} value={kind}>
            {label}
          </option>
        ))}
      </select>
      <LeafFields value={value} onChange={onChange} data={data} />
      {remove}
    </div>
  );
};

const LeafFields = ({ value, onChange, data }: { value: StudioConditionLeaf; onChange: (v: StudioConditionLeaf) => void; data: WorldLogicData }) => {
  switch (value.kind) {
    case 'state': {
      const row = data.rows.find((r) => r.entry.uid === value.uid);
      const type = row?.entry.type;
      const ops = type === 'flag' ? ['is'] : type === 'text' ? ['eq', 'ne'] : type === 'choice' ? ['eq', 'ne', 'in'] : ['eq', 'ne', 'gt', 'ge', 'lt', 'le'];
      const freshValue = (op: string) => (type === 'flag' ? true : op === 'in' ? [] : type === 'choice' ? row?.entry.choices?.[0] ?? '' : type === 'text' ? '' : 0);
      return (
        <>
          <StatePicker rows={data.rows} value={value.uid} onChange={(uid) => {
            const next = data.rows.find((r) => r.entry.uid === uid)?.entry.type;
            const op = next === 'flag' ? 'is' : next === 'text' || next === 'choice' ? 'eq' : 'ge';
            onChange({ kind: 'state', uid, op, value: next === 'flag' ? true : next === 'text' ? '' : next === 'choice' ? data.rows.find((r) => r.entry.uid === uid)?.entry.choices?.[0] ?? '' : 0 });
          }} />
          <select aria-label="Comparison" value={value.op} onChange={(e) => onChange({ ...value, op: e.target.value as typeof value.op, value: freshValue(e.target.value) })}>
            {ops.map((op) => (
              <option key={op} value={op}>
                {OP_LABELS[op]}
              </option>
            ))}
          </select>
          {row && <StateValueInput entry={row.entry} value={value.value} multiple={value.op === 'in'} onChange={(v) => onChange({ ...value, value: v })} />}
          {row && row.entry.scope !== 'global' && <OwnerInput scope={row.entry.scope} value={value.owner} onChange={(owner) => onChange({ ...value, owner })} />}
        </>
      );
    }
    case 'quest':
      return (
        <>
          <SymbolInput label="Quest" list={data.quests} value={value.quest} onChange={(quest) => onChange({ kind: 'quest', quest, is: value.is })} />
          <select aria-label="Quest state" value={value.is} onChange={(e) => onChange({ kind: 'quest', quest: value.quest, is: e.target.value as typeof value.is })}>
            {QUEST_CONDITION_STATES.map((s) => (
              <option key={s} value={s}>
                {QUEST_STATE_LABELS[s]}
              </option>
            ))}
          </select>
          {value.is === 'at_stage' && (
            <QuestWordSelect label="Stage" list={data.questInfo[value.quest]?.stages ?? []} value={value.stage} onChange={(stage) => onChange({ ...value, stage })} />
          )}
          {value.is === 'ended_with' && (
            <QuestWordSelect label="Ending" list={data.questInfo[value.quest]?.endings ?? []} value={value.ending} onChange={(ending) => onChange({ ...value, ending })} />
          )}
        </>
      );
    case 'objective':
      return (
        <>
          <SymbolInput label="Quest" list={data.quests} value={value.quest} onChange={(quest) => onChange({ kind: 'objective', quest, ...firstObjective(data, quest) })} />
          <ObjectiveSelect objectives={data.questInfo[value.quest]?.objectives ?? []} value={value} onChange={(ref) => onChange({ kind: 'objective', quest: value.quest, ...ref })} />
        </>
      );
    case 'item':
      return (
        <>
          <SymbolInput label="Item" list={data.items} value={value.item} onChange={(item) => onChange({ ...value, item })} />
          <select aria-label="Comparison" value={value.op ?? 'ge'} onChange={(e) => onChange({ ...value, op: e.target.value as (typeof COMPARE_OPS)[number] })}>
            {COMPARE_OPS.map((op) => (
              <option key={op} value={op}>
                {OP_LABELS[op]}
              </option>
            ))}
          </select>
          <NumberField label="Count" value={value.count} min={0} onChange={(count) => onChange({ ...value, count: count ?? 0 })} />
        </>
      );
    case 'pokemon':
      return (
        <>
          <SymbolInput label="Pokémon" list={data.creatures} value={value.pokemon} onChange={(pokemon) => onChange({ ...value, pokemon })} />
          <label className="muted">
            form <NumberField label="Form (empty = any)" value={value.form} min={0} optional onChange={(form) => onChange({ ...value, form })} />
          </label>
        </>
      );
    case 'badge':
      return (
        <>
          <NumberField label="Badge" value={value.badge} min={1} max={8} onChange={(badge) => onChange({ ...value, badge: badge ?? 1 })} />
          <label className="muted">
            region <NumberField label="Region" value={value.region ?? 1} min={1} onChange={(region) => onChange({ ...value, region })} />
          </label>
        </>
      );
    case 'money':
      return (
        <>
          <select aria-label="Comparison" value={value.op} onChange={(e) => onChange({ ...value, op: e.target.value as typeof value.op })}>
            {COMPARE_OPS.map((op) => (
              <option key={op} value={op}>
                {OP_LABELS[op]}
              </option>
            ))}
          </select>
          <NumberField label="Money" value={value.value} onChange={(money) => onChange({ ...value, value: money ?? 0 })} />
        </>
      );
    case 'time': {
      const [from, to] = value.range.split('-');
      return (
        <>
          from <input aria-label="From" type="time" value={from} onChange={(e) => onChange({ ...value, range: `${e.target.value}-${to}` })} />
          to <input aria-label="To" type="time" value={to} onChange={(e) => onChange({ ...value, range: `${from}-${e.target.value}` })} />
          <span className="muted">(can wrap past midnight)</span>
        </>
      );
    }
    case 'weekday':
      return (
        <>
          {DAYS.map((day, i) => (
            <label key={day}>
              <input
                type="checkbox"
                checked={value.days.includes(i)}
                onChange={(e) => onChange({ ...value, days: e.target.checked ? [...value.days, i].sort() : value.days.filter((d) => d !== i) })}
              />
              {day}
            </label>
          ))}
        </>
      );
    case 'chance':
      return (
        <>
          <NumberField label="Percent" value={value.percent} min={0} max={100} onChange={(percent) => onChange({ ...value, percent: percent ?? 0 })} /> %
        </>
      );
    case 'happened':
      return (
        <>
          <SymbolInput label="Signal" list={[...KNOWN_SIGNALS]} value={value.signal} onChange={(signal) => onChange({ ...value, signal })} free />
          <input aria-label="Subject" placeholder="subject (optional)" value={value.subject ?? ''} onChange={(e) => onChange({ ...value, subject: e.target.value || undefined })} />
          <label className="muted">
            at least <NumberField label="Times" value={value.count ?? 1} min={1} onChange={(count) => onChange({ ...value, count })} /> times
          </label>
        </>
      );
    case 'script':
      return (
        <textarea aria-label="Ruby condition" rows={2} placeholder="Ruby expression, e.g. $game_variables[12] > 3" value={value.code} onChange={(e) => onChange({ ...value, code: e.target.value })} />
      );
  }
};
