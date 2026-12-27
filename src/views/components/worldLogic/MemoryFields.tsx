import React from 'react';
import { PERIODS, type StudioMemoryKey, type StudioMemoryOp, type StudioMemoryQuestion } from '@modelEntities/worldLogic';
import { firstTimeFits, MEMORY_THINGS, memoryThing, ON_ARRIVAL, periodWords, splitLineSubject, splitMeterSubject, type MemoryDetail } from '@utils/memory/memoryThings';
import { NumberField } from './fields';
import { PickSelect, type PickOption } from './PickSelect';
import type { WorldLogicData } from './worldLogicData';

const CUSTOM = '(custom)';
const HOW_OFTEN: [StudioMemoryOp, string][] = [
  ['ge', 'at least'],
  ['eq', 'exactly'],
  ['lt', 'fewer than'],
  ['never', 'never'],
  ['first', 'this is the first time'],
];
const words = (list: string[]): PickOption[] => list.map((id) => ({ id, label: id }));

/** A question about the past, as a sentence: [Talked to] [Tomas] [at night] [at least] [3] times [today] */
export const MemoryFields = ({ value, onChange, data }: { value: StudioMemoryQuestion; onChange: (value: StudioMemoryQuestion) => void; data: WorldLogicData }) => {
  const { window } = value;
  const when = !window ? 'ever' : 'since' in window ? 'since' : window.days <= 0 ? 'today' : 'days';
  const severalDays = when === 'days';
  const op = value.op ?? 'ge';
  const setWhen = (next: string) => {
    if (next === 'ever') return onChange({ ...value, window: undefined });
    if (next === 'today') return onChange({ ...value, window: { days: 0 } });
    if (next === 'since') return onChange({ ...value, window: { since: { signal: 'quest.finished' } } });
    // a summary cannot count inside several days: at least once, or never
    return onChange({ ...value, op: op === 'never' || op === 'first' ? 'never' : undefined, count: undefined, window: { days: 7 } });
  };
  return (
    <>
      <MemoryKeyFields
        value={value}
        onChange={(key) => onChange({ kind: 'happened', op: op === 'first' && !firstTimeFits(key.signal) ? undefined : value.op, count: value.count, window, ...key })}
        data={data}
      />
      <select
        aria-label="How often"
        value={op}
        title={ON_ARRIVAL.includes(value.signal) ? 'A visit counts from the moment the player arrives.' : 'It counts once it is over: a talk is not counted while it lasts.'}
        onChange={(e) => {
          const next = e.target.value as StudioMemoryOp;
          onChange({ ...value, op: next === 'ge' ? undefined : next, count: next === 'never' || next === 'first' || severalDays ? undefined : value.count ?? 1 });
        }}
      >
        {(severalDays ? ([['ge', 'at least once'], ['never', 'never']] as const) : HOW_OFTEN.filter(([id]) => id !== 'first' || op === 'first' || firstTimeFits(value.signal))).map(([id, label]) => (
          <option key={id} value={id}>
            {label}
          </option>
        ))}
      </select>
      {!severalDays && op !== 'never' && op !== 'first' && (
        <span>
          <NumberField label="Times" value={value.count ?? 1} min={1} onChange={(count) => onChange({ ...value, count })} /> <span className="muted">times</span>
        </span>
      )}
      <select aria-label="When" value={when} onChange={(e) => setWhen(e.target.value)}>
        <option value="ever">ever</option>
        <option value="today">today</option>
        <option value="days">in the last… days</option>
        <option value="since">since the player…</option>
      </select>
      {window && 'days' in window && severalDays && <NumberField label="Days" value={window.days} min={1} onChange={(days) => onChange({ ...value, window: { days: days ?? 1 } })} />}
      {window && 'since' in window && <MemoryKeyFields value={window.since} prefix="Since: " onChange={(since) => onChange({ ...value, window: { since } })} data={data} />}
    </>
  );
};

/** What happened, to whom, and the detail; used for the question and for its "since" */
const MemoryKeyFields = ({ value, onChange, data, prefix = '' }: { value: StudioMemoryKey; onChange: (key: StudioMemoryKey) => void; data: WorldLogicData; prefix?: string }) => {
  const known = memoryThing(value.signal);
  const { signal, subject = '', detail } = value;
  const setSubject = (next: string) => onChange({ signal, subject: next || undefined });
  return (
    <>
      <select
        aria-label={`${prefix}What happened`}
        value={known ? signal : CUSTOM}
        onChange={(e) => {
          const next = memoryThing(e.target.value);
          // the same person or place is kept when the new thing can be about it
          onChange({ signal: e.target.value === CUSTOM ? 'custom.' : e.target.value, subject: next && next.subject === known?.subject && subject ? subject : undefined });
        }}
      >
        {MEMORY_THINGS.map((thing) => (
          <option key={thing.signal} value={thing.signal}>
            {thing.label}
          </option>
        ))}
        <option value={CUSTOM}>Your own signal…</option>
      </select>
      {!known && (
        <>
          <input aria-label={`${prefix}Signal`} placeholder="custom.bell_rang" value={signal} onChange={(e) => onChange({ ...value, signal: e.target.value.trim() })} />
          <input aria-label={`${prefix}Subject`} placeholder="about (optional)" value={subject} style={{ width: 110 }} onChange={(e) => setSubject(e.target.value.trim())} />
        </>
      )}
      {known?.subject === 'line' && <LineSubject prefix={prefix} value={subject} onChange={setSubject} data={data} />}
      {known && known.subject !== 'none' && known.subject !== 'line' && (
        <PickSelect label={`${prefix}Who or what`} none="any" options={subjectOptions(known.subject, data)} value={subject} onChange={setSubject} />
      )}
      {known?.detail && subject && (
        <PickSelect
          label={`${prefix}Detail`}
          none={DETAIL_NONE[known.detail]}
          options={detailOptions(known.detail, subject, data)}
          value={detail ?? ''}
          onChange={(next) => onChange({ signal, subject, detail: next || undefined })}
        />
      )}
    </>
  );
};

const LineSubject = ({ prefix, value, onChange, data }: { prefix: string; value: string; onChange: (subject: string) => void; data: WorldLogicData }) => {
  const [speaker, key] = value ? splitLineSubject(value) : ['', ''];
  return (
    <>
      <PickSelect label={`${prefix}Who said it`} none="any" options={speakerOptions(data)} value={speaker} onChange={onChange} />
      {speaker && (
        <PickSelect
          label={`${prefix}Line`}
          required
          options={data.lines(speaker).map((line) => ({ id: String(line.key), label: line.text.split('\n')[0].slice(0, 40) || `line ${line.key}` }))}
          value={key}
          onChange={(next) => onChange(next ? `${speaker}.${next}` : speaker)}
        />
      )}
    </>
  );
};

const speakerOptions = (data: WorldLogicData): PickOption[] => data.speakers.map(({ key, name }) => ({ id: key, label: key.startsWith('@') ? `${name} (background)` : name }));

const subjectOptions = (kind: string, data: WorldLogicData): PickOption[] => {
  switch (kind) {
    case 'character':
      return speakerOptions(data).filter(({ id }) => !id.startsWith('@'));
    case 'type':
      return data.speakers.filter(({ key }) => key.startsWith('@')).map(({ key, name }) => ({ id: key.slice(1), label: name }));
    case 'speaker':
      return speakerOptions(data);
    case 'scene':
      return data.choiceScenes();
    case 'map':
      return data.maps.map(({ id, label }) => ({ id: String(id), label }));
    case 'place':
      return data.places;
    case 'trainer':
      return words(data.trainers);
    case 'item':
      return words(data.items);
    case 'creature':
      return words(data.creatures);
    case 'meter':
      return data.rows
        .filter((row) => row.entry.meter?.bands.length)
        .flatMap((row) =>
          row.entry.scope === 'character'
            ? data.speakers.filter(({ key }) => !key.startsWith('@')).map(({ key, name }) => ({ id: `${row.entry.uid}.${key}`, label: `${row.name} — ${name}` }))
            : row.entry.scope === 'map'
              ? data.maps.map(({ id, label }) => ({ id: `${row.entry.uid}.${id}`, label: `${row.name} — ${label}` }))
              : row.entry.scope === 'quest'
                ? data.quests.map((quest) => ({ id: `${row.entry.uid}.${quest}`, label: `${row.name} — ${data.questName(quest)}` }))
                : row.entry.scope === 'global'
                  ? [{ id: String(row.entry.uid), label: row.name }]
                  : [],
        );
    case 'fact':
      return data.facts.map(({ entry, name }) => ({ id: String(entry.uid), label: name }));
    case 'quest':
      return data.quests.map((id) => ({ id, label: data.questName(id) === id ? id : `${data.questName(id)} (${id})` }));
    default:
      return [];
  }
};

const DETAIL_NONE: Record<MemoryDetail, string> = {
  period: 'at any time',
  item: 'any item',
  giver: 'from anyone',
  option: 'any option',
  stage: 'any stage',
  ending: 'any ending',
  objective: 'any objective',
  band: 'any band',
  listener: 'anyone',
};
const detailOptions = (kind: MemoryDetail, subject: string, data: WorldLogicData): PickOption[] => {
  const quest = data.questInfo[subject];
  switch (kind) {
    case 'band': {
      const row = data.row(splitMeterSubject(subject)[0]);
      return row ? data.bands(row.entry).map(({ key, name }) => ({ id: key, label: name })) : [];
    }
    case 'period':
      return PERIODS.map((id) => ({ id, label: periodWords(id) }));
    case 'item':
      return words(data.items);
    case 'giver':
    case 'listener':
      return speakerOptions(data);
    case 'option':
      return data.options(subject).map(({ id, text }) => ({ id, label: text || `option ${id}` }));
    case 'stage':
      return words(quest?.stages ?? []);
    case 'ending':
      return words(quest?.endings ?? []);
    case 'objective':
      return words(quest?.objectives.flatMap((objective) => (objective.key ? [objective.key] : [])) ?? []);
  }
};
