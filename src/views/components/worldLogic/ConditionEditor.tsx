import React from 'react';
import {
  COMPARE_OPS,
  CONDITION_LEAF_VALIDATOR,
  newConditionLeaf,
  NO_ENTRY,
  PERIODS,
  WEATHERS,
  WHEREABOUTS,
  QUEST_CONDITION_STATES,
  isBandOp,
  type StudioCondition,
  type StudioConditionLeaf,
  type StudioConditionLeafKind,
  type StudioWhereabouts,
} from '@modelEntities/worldLogic';
import type { StudioWorldStateEntry } from '@modelEntities/worldState';
import { firstTimeFits, memoryThing } from '@utils/memory/memoryThings';
import { CharacterSelect, FactQuestion } from './FactFields';
import { MemoryFields } from './MemoryFields';
import { PickSelect } from './PickSelect';
import { SaveAsSituation, SituationSelect } from './SituationFields';
import type { WorldLogicData } from './worldLogicData';
import { StatePicker } from './StatePicker';
import { StateValueInput, ObjectiveSelect, OwnerInput, QuestWordSelect, SymbolInput, NumberField, zodProblems } from './fields';

export const CONDITION_KIND_LABELS: Record<StudioConditionLeafKind, string> = {
  happened: 'What the player did',
  situation: 'A situation',
  state: 'Yes / no, number, meter…',
  fact: 'A fact: who knows it',
  quest: 'Quest is…',
  objective: 'Quest objective done',
  item: 'Has item',
  pokemon: 'Has Pokémon in party',
  badge: 'Has badge',
  money: 'Money',
  with_player: 'Somebody is with the player',
  period: 'Morning, day, evening, night',
  time: 'Between two hours',
  weekday: 'Day of the week',
  weather: 'Weather',
  inside: 'The player is in a spot or area',
  whereabouts: 'Where somebody is',
  map: 'The player is on the map',
  chance: 'Random chance',
  script: 'Ruby script',
};
const WHERE_LABELS: Record<StudioWhereabouts, string> = { place: 'is in the spot or area', map: 'is on the map', way: 'is on the way', nowhere: 'is nowhere' };
const OP_LABELS: Record<string, string> = { is: 'is', eq: '=', ne: '≠', gt: '>', ge: '≥', lt: '<', le: '≤', in: 'is one of' };
const BAND_LABELS: Record<string, string> = { band_is: 'is', band_ge: 'is at least', band_le: 'is at most' };

/** A question about a value with an answer that fits its type */
export const freshStateLeaf = (entry: StudioWorldStateEntry | undefined, uid = entry?.uid ?? 1): Extract<StudioConditionLeaf, { kind: 'state' }> => {
  if (entry?.meter?.bands.length) return { kind: 'state', uid, op: 'band_is', value: entry.meter.bands[0].key };
  switch (entry?.type) {
    case 'text':
      return { kind: 'state', uid, op: 'eq', value: '' };
    case 'choice':
      return { kind: 'state', uid, op: 'eq', value: entry.choices?.[0] ?? '' };
    case 'number':
    case 'reference':
      return { kind: 'state', uid, op: 'ge', value: 0 };
    default:
      return { kind: 'state', uid, op: 'is', value: true };
  }
};
const freshLeaf = (kind: StudioConditionLeafKind, data: WorldLogicData): StudioConditionLeaf => {
  if (kind === 'state') return freshStateLeaf(data.rows[0]?.entry);
  return newConditionLeaf(kind, NO_ENTRY);
};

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
export const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

type Props = { value: StudioCondition; onChange: (value: StudioCondition) => void; data: WorldLogicData; /** no "Save as a situation" */ unnamed?: boolean; /** situations that would lead back to themselves here */ without?: number[] };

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
  if (value.kind === 'fact' && value.uid === NO_ENTRY) problems.push(`${label}: pick a fact`);
  if (value.kind === 'situation' && value.uid === NO_ENTRY) problems.push(`${label}: pick a situation`);
  if (value.kind === 'item' && !value.item) problems.push(`${label}: pick an item`);
  if (value.kind === 'pokemon' && !value.pokemon) problems.push(`${label}: pick a Pokémon`);
  if (value.kind === 'happened' && value.op !== undefined && value.op !== 'never' && value.op !== 'ge' && value.window && 'days' in value.window && value.window.days > 0)
    problems.push(`${label}: over several days the game only knows "at least once" or "never"`);
  if (value.kind === 'happened' && value.op === 'first' && !firstTimeFits(value.signal))
    problems.push(`${label}: "this is the first time" only fits talks and visits; here it means "never". To say something once after it happened, ask "at least 1 times" and make the line "only once, ever".`);
  if (value.kind === 'happened' && value.detail && !value.subject) problems.push(`${label}: pick who or what it was about first`);
  if (value.kind === 'happened' && memoryThing(value.signal)?.subject === 'line' && value.subject && !/\.-?\d+$/.test(value.subject)) problems.push(`${label}: pick a line`);
  if (value.kind === 'period' && !value.periods.length) problems.push(`${label}: pick at least one`);
  if (value.kind === 'weather' && !value.weathers.length) problems.push(`${label}: pick at least one`);
  if (value.kind === 'inside' && !value.place) problems.push(`${label}: pick a spot or area`);
  if (value.kind === 'whereabouts' && value.at === 'place' && !value.place) problems.push(`${label}: pick a spot or area`);
  if (value.kind === 'whereabouts' && value.at === 'map' && value.map === undefined) problems.push(`${label}: pick a map`);
  if (value.kind === 'map' && !value.maps.length) problems.push(`${label}: pick a map`);
  return problems;
};

export const ConditionEditor = ({ value, onChange, data, unnamed, without }: Props) => {
  const problems = conditionProblems(value);
  const questions = 'all' in value ? value.all.length : 'any' in value ? value.any.length : 1;
  const only = 'all' in value && value.all.length === 1 ? value.all[0] : value;
  const isNamed = 'kind' in only && only.kind === 'situation';
  return (
    <div>
      <ConditionNode value={value} onChange={onChange} data={data} depth={0} without={without} />
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, margin: '4px 0 0 11px' }}>
        {!('all' in value || 'any' in value) && (
          <button type="button" title="Ask something else too" onClick={() => onChange({ all: [value] })}>
            ＋ And…
          </button>
        )}
        {!unnamed && questions > 0 && !isNamed && !problems.length && <SaveAsSituation condition={value} data={data} onSaved={(uid) => onChange({ all: [{ kind: 'situation', uid }] })} />}
      </div>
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

const ConditionNode = ({ value, onChange, data, depth, onRemove, without }: NodeProps) => {
  const remove = onRemove && (
    <button type="button" className="danger" title="Remove" onClick={onRemove}>
      ✕
    </button>
  );
  if ('not' in value) {
    return (
      <div style={{ borderLeft: '3px solid var(--warning)', paddingLeft: 8, margin: '4px 0' }}>
        <b>NOT</b> <button type="button" onClick={() => onChange(value.not)}>Remove NOT</button> {remove}
        <ConditionNode value={value.not} onChange={(inner) => onChange({ not: inner })} data={data} depth={depth + 1} without={without} />
      </div>
    );
  }
  if ('all' in value || 'any' in value) {
    const mode = 'all' in value ? 'all' : 'any';
    const children = 'all' in value ? value.all : value.any;
    const setChildren = (list: StudioCondition[]) => onChange(mode === 'all' ? { all: list } : { any: list });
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
            without={without}
            onChange={(next) => setChildren(children.map((c, j) => (j === i ? next : c)))}
            onRemove={() => setChildren(children.filter((_, j) => j !== i))}
          />
        ))}
        <div style={{ marginTop: 4 }}>
          <select
            aria-label="Add condition"
            value=""
            onChange={(e) => e.target.value && setChildren([...children, freshLeaf(e.target.value as StudioConditionLeafKind, data)])}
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
        onChange={(e) => onChange(freshLeaf(e.target.value as StudioConditionLeafKind, data))}
      >
        {Object.entries(CONDITION_KIND_LABELS).map(([kind, label]) => (
          <option key={kind} value={kind}>
            {label}
          </option>
        ))}
      </select>
      <LeafFields value={value} onChange={onChange} data={data} without={without} />
      {remove}
    </div>
  );
};

const LeafFields = ({ value, onChange, data, without }: { value: StudioConditionLeaf; onChange: (v: StudioConditionLeaf) => void; data: WorldLogicData; without?: number[] }) => {
  switch (value.kind) {
    case 'situation':
      return <SituationSelect value={value.uid} onChange={(uid) => onChange({ kind: 'situation', uid })} data={data} without={without} />;
    case 'fact':
      return <FactQuestion value={value} onChange={onChange} data={data} />;
    case 'state': {
      const row = data.row(value.uid);
      const bands = row ? data.bands(row.entry) : [];
      const type = row?.entry.type;
      const ops = type === 'flag' ? ['is'] : type === 'text' ? ['eq', 'ne'] : type === 'choice' ? ['eq', 'ne', 'in'] : ['eq', 'ne', 'gt', 'ge', 'lt', 'le'];
      const freshValue = (op: string) => (type === 'flag' ? true : op === 'in' ? [] : type === 'choice' ? row?.entry.choices?.[0] ?? '' : type === 'text' ? '' : 0);
      return (
        <>
          <StatePicker rows={data.rows} value={value.uid} onChange={(uid, entry) => onChange(freshStateLeaf(entry, uid))} />
          <select
            aria-label="Comparison"
            value={value.op}
            onChange={(e) => {
              const op = e.target.value as typeof value.op;
              const same = isBandOp(op) && isBandOp(value.op);
              onChange({ ...value, op, value: same ? value.value : isBandOp(op) ? bands[0]?.key ?? '' : freshValue(op) });
            }}
          >
            {(bands.length || isBandOp(value.op) ? Object.keys(BAND_LABELS) : []).map((op) => (
              <option key={op} value={op}>
                {BAND_LABELS[op]}
              </option>
            ))}
            {ops.map((op) => (
              <option key={op} value={op}>
                {OP_LABELS[op]}
              </option>
            ))}
          </select>
          {isBandOp(value.op) && (
            <select aria-label="Band" value={String(value.value)} style={{ borderColor: bands.some(({ key }) => key === value.value) ? undefined : 'var(--warning)' }} onChange={(e) => onChange({ ...value, value: e.target.value })}>
              {!bands.some(({ key }) => key === value.value) && <option value={String(value.value)}>(gone)</option>}
              {bands.map((band) => (
                <option key={band.key} value={band.key}>
                  {band.name}
                </option>
              ))}
            </select>
          )}
          {row && !isBandOp(value.op) && <StateValueInput entry={row.entry} value={value.value} multiple={value.op === 'in'} onChange={(v) => onChange({ ...value, value: v })} />}
          {row && row.entry.scope !== 'global' && <OwnerInput data={data} scope={row.entry.scope} value={value.owner} onChange={(owner) => onChange({ ...value, owner })} />}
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
      return <MemoryFields value={value} onChange={onChange} data={data} />;
    case 'with_player':
      return (
        <>
          <CharacterSelect value={value.who} onChange={(who) => onChange({ kind: 'with_player', who })} data={data} /> <span className="muted">comes along with the player now</span>
        </>
      );
    case 'inside':
      return (
        <>
          <PickSelect label="Spot or area" required options={data.places} value={value.place} onChange={(place) => onChange({ kind: 'inside', place })} />
          <span className="muted">{data.places.length ? 'now, only while they are there' : 'none yet: draw one in the map view'}</span>
        </>
      );
    case 'whereabouts':
      return (
        <>
          <CharacterSelect value={value.who} onChange={(who) => onChange({ ...value, who })} data={data} />
          <select aria-label="Where" value={value.at} onChange={(e) => onChange({ kind: 'whereabouts', at: e.target.value as StudioWhereabouts, ...(value.who && { who: value.who }), ...(e.target.value === 'place' && { place: '' }) })}>
            {WHEREABOUTS.map((at) => (
              <option key={at} value={at}>
                {WHERE_LABELS[at]}
              </option>
            ))}
          </select>
          {value.at === 'place' && <PickSelect label="Spot or area" required options={data.places} value={value.place ?? ''} onChange={(place) => onChange({ ...value, place })} />}
          {value.at === 'map' && (
            <PickSelect
              label="Map"
              required
              options={data.maps.map(({ id }) => ({ id: String(id), label: data.mapName(id) }))}
              value={value.map === undefined ? '' : String(value.map)}
              onChange={(id) => onChange({ ...value, map: id ? Number(id) : undefined })}
            />
          )}
          {value.at === 'place' && !data.places.length && <span className="muted">none yet: draw one in the map view</span>}
          {value.at === 'way' && <span className="muted">walks from one of their places to the next now</span>}
        </>
      );
    case 'period':
      return <WordChecks words={PERIODS} picked={value.periods} onChange={(periods) => onChange({ ...value, periods })} />;
    case 'weather':
      return <WordChecks words={WEATHERS} picked={value.weathers} onChange={(weathers) => onChange({ ...value, weathers })} />;
    case 'map':
      return (
        <>
          {value.maps.map((id) => (
            <button key={id} type="button" title="Remove this map" onClick={() => onChange({ ...value, maps: value.maps.filter((map) => map !== id) })}>
              {data.maps.find((map) => map.id === id)?.label ?? `${id} (missing)`} ✕
            </button>
          ))}
          <PickSelect
            label="Add a map"
            none={value.maps.length ? '＋ or…' : 'pick a map…'}
            required={!value.maps.length}
            options={data.maps.filter((map) => !value.maps.includes(map.id)).map((map) => ({ id: String(map.id), label: map.label }))}
            value=""
            onChange={(id) => id && onChange({ ...value, maps: [...value.maps, Number(id)] })}
          />
        </>
      );
    case 'script':
      return (
        <textarea aria-label="Ruby condition" rows={2} placeholder="Ruby expression, e.g. $game_variables[12] > 3" value={value.code} onChange={(e) => onChange({ ...value, code: e.target.value })} />
      );
  }
};

/** One or more words of a short list */
const WordChecks = <T extends string>({ words, picked, onChange }: { words: readonly T[]; picked: T[]; onChange: (picked: T[]) => void }) => (
  <>
    {words.map((word) => (
      <label key={word}>
        <input type="checkbox" aria-label={word} checked={picked.includes(word)} onChange={(e) => onChange(words.filter((w) => (w === word ? e.target.checked : picked.includes(w))))} />
        {word}
      </label>
    ))}
  </>
);
