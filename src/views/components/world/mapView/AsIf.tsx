import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FactControl } from '@components/lines/WhyPanel';
import { PickSelect } from '@components/worldLogic/PickSelect';
import { canBeSet, checkpointTitle } from '@utils/checkpoints/checkpointFacts';
import { timeFact, type Fact } from '@utils/lines/situation';
import type { MapView } from './useMapView';

const shown = (fact: Fact, value: unknown) => {
  if (fact.control.type === 'pick') return fact.control.options.find(([id]) => id === String(value))?.[1] ?? String(value);
  if (typeof value === 'boolean') return `${value ? '' : 'not '}${fact.label}`;
  return `${fact.label}: ${String(value)}`;
};

/** "As if": a made-up moment of the game. Only what this map, and the words of the picked person, depend on */
export const AsIf = ({ view, onStage }: { view: MapView; /** a scene is shown: a tile has no menu to play from */ onStage?: boolean }) => {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();
  const { facts, situation, base, checkpoints } = view;
  const { chosen } = checkpoints;
  const start = chosen ? checkpointTitle(chosen, view.data) : 'a new game';
  const value = (fact: Fact) => situation[fact.id] ?? fact.start;
  // the hour can be changed above the map also when nobody here asks for it
  const known = facts.all.some(({ id }) => id === 'time') ? facts.all : [...facts.all, timeFact(view.data.hours)];
  const changed = known.filter((fact) => fact.id !== 'map' && value(fact) !== (base[fact.id] ?? fact.start));
  /** the changes become part of the checkpoint they were made on, or of a new one */
  const keep = () => {
    if (chosen) checkpoints.write({ ...chosen, facts: { ...chosen.facts, ...view.changes() } });
    else {
      checkpoints.choose(checkpoints.create({ facts: view.changes() }).dbSymbol);
      navigate('/world/checkpoints');
    }
    view.resetSituation();
    setOpen(false);
  };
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
      <button type="button" aria-expanded={open} className={changed.length || chosen ? 'primary' : undefined} title={`See the map as if it were another moment of the game${onStage ? '' : ', and play from there (right-click a tile)'}. Nothing here changes the project.`} onClick={() => setOpen(!open)}>
        As if: {[...(chosen || !changed.length ? [start] : []), ...changed.slice(0, 3).map((fact) => shown(fact, value(fact)))].join(' · ') + (changed.length > 3 ? ' …' : '')} ▾
      </button>
      {open && (
        <div aria-label="As if" style={{ position: 'absolute', top: '110%', left: 0, zIndex: 20, width: 330, maxHeight: 460, overflowY: 'auto', background: 'var(--card)', border: '1px solid var(--line)', borderRadius: 10, padding: 10, boxShadow: '0 8px 20px rgba(0,0,0,.45)' }}>
          <label style={{ display: 'flex', gap: 6, alignItems: 'center', marginBottom: 8 }}>
            <strong>Start from</strong>
            <PickSelect label="Start from" none="a new game" options={checkpoints.list.map((entry) => ({ id: entry.dbSymbol, label: checkpointTitle(entry, view.data) }))} value={checkpoints.chosen?.dbSymbol ?? ''} onChange={checkpoints.choose} />
            <button type="button" title="Checkpoints: who is in the party, what is in the bag…" onClick={() => navigate('/world/checkpoints')}>
              Edit…
            </button>
          </label>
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
                      {!canBeSet(fact.id) && (
                        <span className="muted" title="Luck and scripts decide this in the game: it can be tried out here, but the game can't be started with it">
                          only here
                        </span>
                      )}
                    </label>
                  ))}
                </div>
              ),
          )}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            <button type="button" disabled={!view.changedFacts} onClick={view.resetSituation}>
              Back to {start}
            </button>
            <button type="button" disabled={!changed.length} title={chosen ? `“${start}” then always starts like this` : 'Keeps this moment under a name'} onClick={keep}>
              {chosen ? 'Keep in this checkpoint' : 'Keep as a checkpoint…'}
            </button>
          </div>
          <div className="muted" style={{ marginTop: 6 }}>
            {onStage ? '▶ Play at the side starts the game like this.' : 'Right-click a tile › Play from here starts the game there, like this.'}
          </div>
        </div>
      )}
    </div>
  );
};
