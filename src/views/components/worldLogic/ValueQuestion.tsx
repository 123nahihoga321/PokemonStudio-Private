import React from 'react';
import { BAND_OPS, isBandOp, type StudioBandOp, type StudioStateOp } from '@modelEntities/worldLogic';
import type { StudioWorldStateEntry } from '@modelEntities/worldState';

// How a value of Memory is asked about: its comparison, and the band of a meter. Used by the question about a value and by the one about a Pokémon (P1.2).

export const OP_LABELS: Record<string, string> = { is: 'is', eq: '=', ne: '≠', gt: '>', ge: '≥', lt: '<', le: '≤', in: 'is one of', band_is: 'is', band_ge: 'is at least', band_le: 'is at most' };
type Op = StudioStateOp | StudioBandOp;
type Value = boolean | number | string | (boolean | number | string)[];

/** A question about a value with an answer that fits its type */
export const freshValueQuestion = (entry: StudioWorldStateEntry | undefined): { op: Op; value: boolean | number | string } => {
  if (entry?.meter?.bands.length) return { op: 'band_is', value: entry.meter.bands[0].key };
  switch (entry?.type) {
    case 'text':
      return { op: 'eq', value: '' };
    case 'choice':
      return { op: 'eq', value: entry.choices?.[0] ?? '' };
    case 'number':
    case 'reference':
      return { op: 'ge', value: 0 };
    default:
      return { op: 'is', value: true };
  }
};
const opsOf = (type: StudioWorldStateEntry['type'] | undefined): StudioStateOp[] => (type === 'flag' ? ['is'] : type === 'text' ? ['eq', 'ne'] : type === 'choice' ? ['eq', 'ne', 'in'] : ['eq', 'ne', 'gt', 'ge', 'lt', 'le']);
/** The first answer for another comparison */
const freshValue = (entry: StudioWorldStateEntry | undefined, op: Op): Value => (entry?.type === 'flag' ? true : op === 'in' ? [] : entry?.type === 'choice' ? entry.choices?.[0] ?? '' : entry?.type === 'text' ? '' : 0);

type Band = { key: string; name: string };
type Props<T extends Op> = {
  value: T;
  /** first: the answer to begin with when the old one does not fit */
  onChange: (op: T, first?: Value) => void;
  /** a plain comparison of numbers */
  ops?: readonly T[];
  entry?: StudioWorldStateEntry;
  bands?: Band[];
  /** the band that is picked */
  band?: Value;
  onBand?: (key: string) => void;
  only?: Op[];
};

export const OpSelect = <T extends Op>({ value, onChange, ops, entry, bands = [], band, onBand, only }: Props<T>) => {
  const all: Op[] = ops ? [...ops] : [...(bands.length || isBandOp(value) ? BAND_OPS : []), ...opsOf(entry?.type)];
  const shown = only ? all.filter((op) => only.includes(op)) : all;
  return (
    <>
      <select
        aria-label="Comparison"
        value={value}
        onChange={(e) => {
          const op = e.target.value as T;
          const same = !!ops || (isBandOp(op) && isBandOp(value));
          onChange(op, same ? undefined : isBandOp(op) ? bands[0]?.key ?? '' : freshValue(entry, op));
        }}
      >
        {shown.map((op) => (
          <option key={op} value={op}>
            {OP_LABELS[op]}
          </option>
        ))}
      </select>
      {isBandOp(value) && (
        <select aria-label="Band" value={String(band)} style={{ borderColor: bands.some(({ key }) => key === band) ? undefined : 'var(--warning)' }} onChange={(e) => onBand?.(e.target.value)}>
          {!bands.some(({ key }) => key === band) && <option value={String(band)}>(gone)</option>}
          {bands.map(({ key, name }) => (
            <option key={key} value={key}>
              {name}
            </option>
          ))}
        </select>
      )}
    </>
  );
};
