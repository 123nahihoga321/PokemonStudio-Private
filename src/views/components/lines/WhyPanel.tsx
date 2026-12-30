import React from 'react';
import { LINE_KINDS, type StudioLine, type StudioLineKind } from '@modelEntities/line';
import { CommitInput } from '@components/worldLogic/WorldShell';
import { NumberField } from '@components/worldLogic/fields';
import { middleOf, periodAt } from '@modelEntities/clock';
import { PERIODS } from '@modelEntities/worldLogic';
import { bandIndex } from '@modelEntities/worldState';
import type { LineApi } from '@hooks/useLineApi';
import type { Fact, FactValue } from '@utils/lines/situation';
import type { SituationApi } from './useSituation';

const HEADINGS: Record<StudioLineKind, string> = { greeting: 'Greeting', talk: 'Talk', bark: 'Walking by' };
const ORDER: StudioLineKind[] = ['greeting', 'talk', 'bark'];
/** More than this is a list nobody reads; the reasons are also on the lines themselves */
const REASONS_SHOWN = 12;

/** What would they say, and why not something else? Only the facts these lines ask about can be changed */
export const WhyPanel = ({ api, now, onOpen, onHide }: { api: LineApi; now: SituationApi; onOpen: (key: number) => void; onHide: () => void }) => {
  const { speaker } = api;
  const words = (line: StudioLine, text = line.text) => (text === null ? '' : api.text(text)).split('\n')[0].trim() || (line.scene ? '(scene)' : '(empty)');
  const kinds = ORDER.filter((kind) => LINE_KINDS.includes(kind) && speaker.lines.some((line) => line.kind === kind));
  const find = (key: number) => speaker.lines.find((line) => line.key === key);
  const link = (line: StudioLine) => (
    <span role="button" style={{ cursor: 'pointer', textDecoration: 'underline', textDecorationColor: 'var(--line)' }} onClick={() => onOpen(line.key)}>
      “{words(line)}”
    </span>
  );
  const said = now.said.flatMap(({ key, text }) => {
    const line = find(key);
    return line ? [{ line, text }] : [];
  });
  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'baseline' }}>
        <h3 style={{ flex: 1 }}>Why?</h3>
        <button type="button" onClick={onHide}>
          Hide
        </button>
      </div>
      <div className="muted">Change the situation and see what {api.name} would say. Nothing here touches the project.</div>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, margin: '8px 0' }}>
        <button type="button" className="primary" disabled={!speaker.lines.some((line) => line.kind !== 'bark')} onClick={now.talk}>
          Talk to them
        </button>
        {kinds.includes('greeting') && now.greeted && (
          <button type="button" title="The player leaves the map and returns: they greet again" onClick={now.comeBack}>
            Come back later
          </button>
        )}
        <button type="button" title="A new in-game day" disabled={!now.changed} onClick={now.nextDay}>
          Next day
        </button>
        <button type="button" title="Back to a new game" disabled={!now.changed} onClick={now.reset}>
          Start over
        </button>
      </div>
      {said.length > 0 && (
        <div style={{ background: 'var(--field)', borderRadius: 8, padding: 8, marginBottom: 8 }} aria-label="They said">
          {said.map(({ line, text }) => (
            <div key={line.key}>
              {api.name}: {words(line, text)}
              {line.scene && <span className="muted"> ▶ then a scene plays</span>}
              {line.then.length > 0 && <span className="muted"> (its Then is not applied here)</span>}
            </div>
          ))}
        </div>
      )}

      {!now.facts.length && <div className="muted">These lines ask about nothing, so they are always possible.</div>}
      {now.facts.map((fact, i) => {
        const heading = fact.group !== now.facts[i - 1]?.group ? fact.group : undefined;
        return (
          <React.Fragment key={fact.id}>
            {heading && <div style={{ fontWeight: 600, marginTop: 8 }}>{heading}</div>}
            <label style={{ display: 'flex', gap: 6, alignItems: 'center', margin: '4px 0' }}>
              <span className="muted" style={{ flex: 1, minWidth: 0 }}>
                {fact.label}
              </span>
              <FactControl fact={fact} value={now.value(fact.id)} onChange={(value) => now.set(fact.id, value)} />
              {fact.unit && <span className="muted">{fact.unit}</span>}
            </label>
          </React.Fragment>
        );
      })}

      {kinds.map((kind) => {
        const { best } = now.choices[kind];
        const others = speaker.lines.filter((line) => line.kind === kind && !best.includes(line));
        return (
          <div key={kind} style={{ borderTop: '1px solid var(--line)', marginTop: 10, paddingTop: 8 }} data-why={kind}>
            <div style={{ fontWeight: 600 }}>{HEADINGS[kind]}</div>
            {!best.length && <div className="muted">Nothing is said.</div>}
            {best.map((line) => (
              <div key={line.key}>● {link(line)}</div>
            ))}
            {best.length > 1 && <div className="muted">One of these {best.length}, at random.</div>}
            {others.slice(0, REASONS_SHOWN).map((line) => (
              <div key={line.key} className="muted" style={{ margin: '3px 0', fontSize: 12 }}>
                {link(line)} {now.reason(line)}
              </div>
            ))}
            {others.length > REASONS_SHOWN && <div className="muted">…and {others.length - REASONS_SHOWN} more: each line in the list shows its reason.</div>}
          </div>
        );
      })}
    </div>
  );
};

export const FactControl = ({ fact, value, onChange }: { fact: Fact; value: FactValue; onChange: (value: FactValue) => void }) => {
  const { control, label } = fact;
  switch (control.type) {
    case 'yes_no':
      return <input type="checkbox" aria-label={label} checked={!!value} onChange={(e) => onChange(typeof fact.start === 'number' ? Number(e.target.checked) : e.target.checked)} />;
    case 'number':
      if (control.bands)
        return (
          <span style={{ display: 'inline-flex', gap: 4 }}>
            <NumberField label={label} value={Number(value)} min={control.min} max={control.max} onChange={(next) => onChange(next ?? 0)} />
            <select aria-label={`${label}: band`} value={control.bands[bandIndex(control.bands, Number(value))].key} style={{ maxWidth: 110 }} onChange={(e) => onChange(control.bands?.find(({ key }) => key === e.target.value)?.from ?? 0)}>
              {control.bands.map((band) => (
                <option key={band.key} value={band.key}>
                  {band.name}
                </option>
              ))}
            </select>
          </span>
        );
      return <NumberField label={label} value={Number(value)} min={control.min} max={control.max} onChange={(next) => onChange(next ?? 0)} />;
    case 'clock':
      return (
        <span style={{ display: 'inline-flex', gap: 4 }}>
          <input type="time" aria-label={label} value={String(value)} onChange={(e) => onChange(e.target.value || '12:00')} />
          <select aria-label="time of day" value={periodAt(String(value), control.hours)} onChange={(e) => onChange(middleOf(e.target.value, control.hours))}>
            {PERIODS.map((period) => (
              <option key={period}>{period}</option>
            ))}
          </select>
        </span>
      );
    case 'text':
      return <CommitInput ariaLabel={label} value={String(value)} style={{ width: 130 }} onCommit={onChange} />;
    case 'pick':
      return (
        <select aria-label={label} value={String(value)} style={{ maxWidth: 170 }} onChange={(e) => onChange(e.target.value)}>
          {control.options.map(([id, name]) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
      );
  }
};
