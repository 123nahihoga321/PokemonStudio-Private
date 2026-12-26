import React, { useEffect, useRef, useState } from 'react';
import { FactControl } from '@components/lines/WhyPanel';
import type { Fact } from '@utils/lines/situation';
import type { MapView } from './useMapView';

const shown = (fact: Fact, value: unknown) => {
  if (fact.control.type === 'pick') return fact.control.options.find(([id]) => id === String(value))?.[1] ?? String(value);
  if (typeof value === 'boolean') return `${value ? '' : 'not '}${fact.label}`;
  return `${fact.label}: ${String(value)}`;
};

/** "As if": a made-up moment of the game. Only what this map, and the words of the picked person, depend on */
export const AsIf = ({ view }: { view: MapView }) => {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const { facts, situation } = view;
  const value = (fact: Fact) => situation[fact.id] ?? fact.start;
  const changed = facts.all.filter((fact) => fact.id !== 'map' && situation[fact.id] !== undefined && situation[fact.id] !== fact.start);
  const present = new Set(facts.presence.map((fact) => fact.id));
  const lists: [string, Fact[]][] = [
    ['Who is here depends on', facts.presence.filter((fact) => fact.id !== 'map')],
    [`What ${view.current?.name ?? 'they'} says depends on`, facts.all.filter((fact) => !present.has(fact.id) && fact.id !== 'map')],
  ];
  useEffect(() => {
    if (!open) return undefined;
    const outside = (event: Event) => event.target instanceof Node && !ref.current?.contains(event.target) && setOpen(false);
    const onKeyDown = (event: KeyboardEvent) => event.key === 'Escape' && setOpen(false);
    window.addEventListener('mousedown', outside, true);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('mousedown', outside, true);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);
  return (
    <div ref={ref} style={{ position: 'relative' }}>
      <button type="button" aria-expanded={open} className={changed.length ? 'primary' : undefined} title="See the map as if it were another moment of the game. Nothing here changes the project." onClick={() => setOpen(!open)}>
        As if: {changed.length ? changed.slice(0, 3).map((fact) => shown(fact, value(fact))).join(' · ') + (changed.length > 3 ? ' …' : '') : 'a new game'} ▾
      </button>
      {open && (
        <div aria-label="As if" style={{ position: 'absolute', top: '110%', left: 0, zIndex: 20, width: 330, maxHeight: 460, overflowY: 'auto', background: 'var(--card)', border: '1px solid var(--line)', borderRadius: 10, padding: 10, boxShadow: '0 8px 20px rgba(0,0,0,.45)' }}>
          {lists.every(([, list]) => !list.length) && <div className="muted">Everyone here is always here. Give someone a “Here when” and it can be tried out here.</div>}
          {lists.map(
            ([title, list]) =>
              list.length > 0 && (
                <div key={title} style={{ marginBottom: 8 }}>
                  <strong>{title}</strong>
                  {list.map((fact) => (
                    <label key={fact.id} style={{ display: 'flex', gap: 6, alignItems: 'center', margin: '4px 0' }}>
                      <span className="muted" style={{ flex: 1, minWidth: 0 }}>
                        {fact.label}
                      </span>
                      <FactControl fact={fact} value={value(fact)} onChange={(next) => view.setFact(fact.id, next)} />
                      {fact.unit && <span className="muted">{fact.unit}</span>}
                    </label>
                  ))}
                </div>
              ),
          )}
          <button type="button" disabled={!view.changedFacts} onClick={view.resetSituation}>
            Back to a new game
          </button>
        </div>
      )}
    </div>
  );
};
