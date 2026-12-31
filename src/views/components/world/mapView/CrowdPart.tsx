import React, { useMemo } from 'react';
import { CROWD_MOST, CROWD_SHARES, newCrowd, withNumber, type StudioCrowd, type StudioCrowdNumber } from '@modelEntities/crowd';
import type { StudioMapArea } from '@modelEntities/eventPlacements';
import { OptionalCondition } from '@components/database/quest/design/designFields';
import { HourMarks } from '@components/world/day/DayStrip';
import { NumberField } from '@components/worldLogic/fields';
import { PickSelect } from '@components/worldLogic/PickSelect';
import { crowdDay, crowdMost } from '@utils/map/crowds';
import { DAY, hoursText, minutesOf } from '@utils/map/dayStrip';
import { Part } from './cardParts';
import type { MapView } from './useMapView';

// The crowd of an area (Habitat H3.4), on its card: who, what they do, how many and when.

const DOES: Record<StudioCrowd['does'], string> = { stroll: 'stroll', stand: 'stand about', both: 'stroll or stand about' };

/** The first kind to offer: one that has a picture and something to say */
export const firstType = ({ projectData }: Pick<MapView, 'projectData'>) => {
  const types = Object.values(projectData.characterTypes ?? {});
  const type = types.find(({ sprites, lines }) => sprites.some(Boolean) && lines.length) ?? types[0];
  return type && `@${type.dbSymbol}`;
};

const Share = ({ name, value, onChange }: { name: string; value: number; onChange: (share: number) => void }) => (
  <span role="group" aria-label={`How many of them are ${name}`} style={{ whiteSpace: 'nowrap' }}>
    {Array.from({ length: CROWD_SHARES }, (_, i) => (
      <button
        key={i}
        type="button"
        aria-label={`${name}: ${i + 1} of ${CROWD_SHARES}`}
        aria-pressed={i < value}
        style={{ background: 'transparent', padding: '2px 1px', color: i < value ? 'var(--primary)' : 'var(--muted)', fontSize: 15, lineHeight: 1 }}
        onClick={() => onChange(i + 1)}
      >
        {i < value ? '●' : '○'}
      </button>
    ))}
  </span>
);

export const CrowdPart = ({ view, area, onChange }: { view: MapView; area: StudioMapArea; onChange: (crowd: StudioCrowd | undefined) => void }) => {
  const { data, projectData } = view;
  const { crowd } = area;
  const options = useMemo(() => Object.values(projectData.characterTypes ?? {}).map(({ dbSymbol }) => ({ id: `@${dbSymbol}`, label: data.speakerName(`@${dbSymbol}`) })).sort((a, b) => a.label.localeCompare(b.label)), [projectData.characterTypes, data]);
  if (!crowd)
    return (
      <Part title="Crowd">
        <div className="muted" style={{ marginBottom: 6 }}>Background people who fill this area, without placing each of them.</div>
        <button type="button" disabled={!options.length} onClick={() => onChange(newCrowd(firstType(view)))}>
          ＋ A crowd
        </button>
        {!options.length && <div className="muted">First make a background person: Characters › ＋ Background.</div>}
      </Part>
    );
  const now = view.crowds.get(area.key);
  const set = (change: Partial<StudioCrowd>) => onChange({ ...crowd, ...change });
  const total = crowd.people.reduce((sum, { share }) => sum + share, 0);
  const most = crowdMost(crowd);
  const setPerson = (at: number, change: Partial<StudioCrowd['people'][number]>) => set({ people: crowd.people.map((one, i) => (i === at ? { ...one, ...change } : one)) });
  const others = options.filter(({ id }) => !crowd.people.some(({ type }) => type === id));
  return (
    <Part
      title="Crowd"
      extra={
        <button type="button" onClick={() => onChange(undefined)}>
          No crowd
        </button>
      }
    >
      {crowd.people.map(({ type, share }, i) => (
        <div key={type || i} data-crowd-type={type} style={{ display: 'flex', gap: 6, alignItems: 'center', margin: '3px 0' }}>
          <PickSelect label="Who" required options={options.filter(({ id }) => id === type || others.some((other) => other.id === id))} value={type} style={{ flex: 1, minWidth: 0 }} onChange={(next) => setPerson(i, { type: next })} />
          <Share name={data.speakerName(type)} value={share} onChange={(next) => setPerson(i, { share: next })} />
          <span className="muted" title={`Of ${most} people`} style={{ width: 28, textAlign: 'right' }}>
            {Math.round((most * share) / total)}
          </span>
          <button type="button" aria-label={`Remove ${data.speakerName(type)}`} onClick={() => set({ people: crowd.people.filter((_, j) => j !== i) })}>
            ✕
          </button>
        </div>
      ))}
      {!!others.length && <PickSelect label="Another kind" none="＋ Another kind…" options={others} value="" onChange={(type) => type && set({ people: [...crowd.people, { type, share: 1 }] })} />}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center', margin: '8px 0 4px' }}>
        <span className="muted">They</span>
        <select aria-label="What the crowd does" value={crowd.does} onChange={(e) => set({ does: e.target.value as StudioCrowd['does'] })}>
          {Object.entries(DOES).map(([does, label]) => (
            <option key={does} value={does}>
              {label}
            </option>
          ))}
        </select>
        {crowd.does !== 'stand' && (
          <select aria-label="How fast" value={crowd.pace} onChange={(e) => set({ pace: e.target.value as StudioCrowd['pace'] })}>
            <option value="slow">slowly</option>
            <option value="walk">at a walk</option>
          </select>
        )}
      </div>
      <Numbers view={view} crowd={crowd} onChange={(numbers) => set({ numbers })} />
      <div className="muted" style={{ marginTop: 6 }} data-crowd-now={now?.number}>
        Now, at {view.time}: <strong>{now?.number ?? 0}</strong> of them. The map shows an example: in the game others are there at each visit, on other tiles. They say what their kind says.
      </div>
    </Part>
  );
};

const Numbers = ({ view, crowd, onChange }: { view: MapView; crowd: StudioCrowd; onChange: (numbers: StudioCrowdNumber[]) => void }) => {
  const { numbers } = crowd;
  const last = numbers.length - 1;
  const set = (at: number, change: Partial<StudioCrowdNumber>) => onChange(numbers.map((one, i) => (i === at ? { ...one, ...change } : one)));
  const swap = (at: number, by: number) => onChange(numbers.map((one, i) => (i === at ? numbers[at + by] : i === at + by ? numbers[at] : one)));
  return (
    <>
      <div className="muted">How many{last ? ': the first whose “when” is true' : ''}</div>
      {numbers.map((one, i) => (
        <div key={i} data-crowd-number={i + 1} style={{ background: last ? 'var(--card)' : undefined, borderRadius: 8, padding: last ? '4px 6px' : 0, margin: '3px 0' }}>
          <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
            <NumberField label={i === last ? 'How many' : `How many, ${i + 1}`} value={one.count} min={0} max={CROWD_MOST} width={58} onChange={(count) => set(i, { count: count ?? 0 })} />
            {i === last ? (
              <span className="muted">{last ? 'otherwise' : 'at any time'}</span>
            ) : (
              <>
                <span style={{ flex: 1 }} />
                <button type="button" aria-label={`Number ${i + 1}: earlier`} disabled={!i} onClick={() => swap(i, -1)}>
                  ↑
                </button>
                <button type="button" aria-label={`Number ${i + 1}: later`} disabled={i === last - 1} onClick={() => swap(i, 1)}>
                  ↓
                </button>
                <button type="button" aria-label={`Remove number ${i + 1}`} onClick={() => onChange(numbers.filter((_, j) => j !== i))}>
                  ✕
                </button>
              </>
            )}
          </div>
          {i < last && <OptionalCondition label="When" none="Always, so the numbers below never count." value={one.when} onChange={(when) => set(i, { when })} data={view.data} />}
        </div>
      ))}
      <button type="button" onClick={() => onChange(withNumber(crowd, Math.round(numbers[last].count / 3), { kind: 'period', periods: ['night'] }).numbers)}>
        ＋ Another number, when…
      </button>
      {last > 0 && <Strip view={view} crowd={crowd} />}
    </>
  );
};

/** How many are there from midnight to midnight */
const Strip = ({ view, crowd }: { view: MapView; crowd: StudioCrowd }) => {
  const blocks = useMemo(() => crowdDay(crowd, view.day), [crowd, view.day]);
  const most = Math.max(1, crowdMost(crowd));
  const percent = (minutes: number) => `${(minutes / DAY) * 100}%`;
  return (
    <div aria-label="The crowd’s day" style={{ marginTop: 8 }}>
      <div style={{ position: 'relative', height: 30, background: 'var(--field)', borderRadius: 6, overflow: 'hidden' }}>
        {blocks.map(({ from, to, count }) => (
          <div key={from} data-crowd-block={`${from / 60}-${to / 60} ${count}`} title={`${hoursText(from, to)}: ${count}`} style={{ position: 'absolute', top: 0, bottom: 0, left: percent(from), width: percent(to - from), borderLeft: from ? '1px solid var(--card)' : undefined, boxSizing: 'border-box' }}>
            <span style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: `${(count / most) * 100}%`, background: '#35755f' }} />
            <span style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 12, color: '#fff' }}>{count}</span>
          </div>
        ))}
        <div aria-hidden style={{ position: 'absolute', top: 0, bottom: 0, left: percent(minutesOf(view.time)), width: 2, marginLeft: -1, background: '#ffc454' }} />
      </div>
      <HourMarks />
    </div>
  );
};
