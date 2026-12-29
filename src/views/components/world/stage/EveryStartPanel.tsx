import React from 'react';
import type { EveryStart } from '@hooks/useEveryStart';
import type { StepTrouble } from '@utils/dialogue/everyStart';

type Props = EveryStart & {
  /** what a step is called on its chip */
  stepName: (block: string) => string;
  /** the start the stage shows now */
  current: string | undefined;
  /** @param block a step to look at; else the start itself */
  onShow: (point: string, block?: string) => void;
  onCure: () => void;
  onClose: () => void;
};
const ROW: React.CSSProperties = { display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' };
const many = (count: number, one: string) => `${count} ${one}${count === 1 ? '' : 's'}`;

/** What came out of trying a scene from every tile it can begin on (Habitat H5.3c) */
export const EveryStartPanel = ({ groups, report, busy, stepName, current, onShow, onCure, onClose }: Props) => {
  const { of = 0, done = 0, steps = [], troubles, cure, finished = false } = report ?? {};
  const always = steps.filter(({ points }) => points.length === of);
  const some = steps.filter(({ points }) => points.length < of);
  const all = groups.flatMap(({ points }) => points);
  /** as one sees them on the map: a tile the player can come onto from two sides is one */
  const tiles = (points: typeof all) => new Set(points.map(({ start, tile }) => `${start.map.id} ${tile.x},${tile.y}`)).size;
  const count = tiles(all);
  const nothing = !all.length;
  /** the next start from which a step fails: pressed again, another one */
  const next = ({ points }: StepTrouble) => points[(points.indexOf(current ?? '') + 1) % points.length];
  const row = (step: StepTrouble, from: string) => (
    <div key={step.block} data-trouble={step.block} style={ROW}>
      <span className="warn">⚠</span>
      <strong>{stepName(step.block)}</strong>
      <span className="muted">
        {from}: {step.problem}
      </span>
      <button type="button" title="Shows it on the map, from a tile where it does not work" onClick={() => onShow(next(step), step.block)}>
        Show{step.points.length > 1 && step.points.includes(current ?? '') ? ' the next' : ''}
      </button>
    </div>
  );
  return (
    <div role="region" aria-label="Every start" aria-busy={busy} style={{ display: 'flex', flexDirection: 'column', gap: 5, maxHeight: 190, overflowY: 'auto', padding: '7px 10px', borderBottom: '1px solid var(--line)', background: 'var(--panel)' }}>
      <div style={ROW}>
        <strong role="status">
          {nothing
            ? 'There is no tile to try'
            : !finished
              ? `Trying… ${of ? Math.round((done / of) * 100) : 0} %`
              : !steps.length
                ? `✓ Works from everywhere: ${many(count, 'tile')} tried`
                : some.length
                  ? `⚠ Does not work from ${tiles(all.filter(({ id }) => troubles?.get(id)?.length))} of ${many(count, 'tile')}`
                  : `⚠ ${many(always.length, 'step')} not working, wherever it starts`}
        </strong>
        {busy && finished && <span className="muted">trying again…</span>}
        <span className="muted" title="Each dot on the map is a tile the scene can begin on. Click one to begin there, also with ▶ Play">
          {groups.map(({ id, name, points, note, apart }) => (
            <span key={id} data-start-group={id} title={apart ? `${many(apart, 'tile')} left out: nobody can walk there` : undefined} style={{ marginRight: 10 }}>
              {points.length ? (
                <button type="button" onClick={() => onShow(points[0].id)}>
                  {name}: {many(tiles(points), 'tile')}
                </button>
              ) : (
                `${name}: ${note}`
              )}
            </span>
          ))}
        </span>
        <button type="button" aria-label="Close every start" title="Close" style={{ marginLeft: 'auto' }} onClick={onClose}>
          ✕
        </button>
      </div>
      {some.map((step) => row(step, `not from ${tiles(all.filter(({ id }) => step.points.includes(id)))} of ${count}`))}
      {always.map((step) => row(step, 'from everywhere'))}
      {finished && some.length > 0 && (
        <div style={ROW}>
          {cure ? (
            <>
              <button type="button" className="primary" disabled={busy} onClick={onCure}>
                Put first: the player walks to {cure.tile.x}, {cure.tile.y}
              </button>
              <span className="muted">Tried too: then it works from everywhere. Ctrl+Z takes it back.</span>
            </>
          ) : (
            <span className="muted">No first step of the player repairs all of it. Another way or tile for these steps may: “to somebody” finds its way more often than one tile.</span>
          )}
        </div>
      )}
      {report?.partly && <span className="muted">Every answer was tried, but not every combination of them: there are too many.</span>}
    </div>
  );
};
